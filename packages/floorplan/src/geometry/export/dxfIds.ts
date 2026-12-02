/**
 * CMD-62: how a DXF names Grid's parts. Two things live here, both pure:
 *
 * - The handles. A handle is worked out from what the thing is (its key: the floor, the part's
 *   kind and ids, the entity type and its number among those with the same key), never from how
 *   many things were written before it, so an unchanged part keeps its handle after an edit and
 *   two exports can be compared or merged by handle.
 * - The extended data (XDATA) under the application name `GRID`: `1001 GRID`, `1000` the part's
 *   kind, then one `1000` per id. A joined wall outline names every wall with a face along it.
 */
import type { Vec2 } from '../vec2'
import { TOLERANCES } from '../tolerances'

/** The application name Grid's extended data is written under. */
export const DXF_APP = 'GRID'

/** What the extended data says a thing is. */
export type DxfPartKind = 'wall' | 'room' | 'door' | 'window' | 'opening' | 'item' | 'column' | 'grid' | 'site' | 'sketch' | 'note' | 'floor' | 'stair' | 'bay' | 'ramp'

/** The part, or the parts, a thing in the file draws. */
export interface DxfPartRef {
  readonly kind: DxfPartKind
  readonly ids: readonly string[]
}

/**
 * The most bytes of extended data an entity is given: the format holds 16 KB an entity. Past it,
 * the ids left are counted (`1070`), not listed.
 */
export const DXF_XDATA_BYTES = 15_000

/** FNV-1a over the text's UTF-16 units, its bits mixed again at the end. */
function hash32(text: string, seed: number): number {
  let h = seed
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

/** The lowest number a handle takes: clear of the small ones another program gives out first. */
const FIRST_HANDLE = 0x10000

/** A key's number in 48 bits: well inside the format's 64, and exact as a JavaScript number. */
const numberOfKey = (key: string): number => (hash32(key, 0x811c9dc5) % 0x10000) * 0x100000000 + hash32(key, 0x01000193)

/**
 * Numbers given out by key, each once. The same key asked again is its next one; two keys that
 * come to one number (rare) give the later one the next free.
 */
export class KeyedNumbers {
  private readonly asked = new Map<string, number>()
  private readonly taken = new Set<number>()
  private highest = 0

  constructor(
    private readonly first: number,
    private readonly span: number = Number.MAX_SAFE_INTEGER
  ) {}

  take(key: readonly string[]): number {
    const base = JSON.stringify(key)
    const n = this.asked.get(base) ?? 0
    this.asked.set(base, n + 1)
    let value = this.first + (numberOfKey(`${base}#${n}`) % this.span)
    while (this.taken.has(value)) value++
    this.taken.add(value)
    this.highest = Math.max(this.highest, value)
    return value
  }

  /** One past the highest given out. */
  get next(): number {
    return this.highest + 1
  }
}

/** Handles, in hexadecimal, each worked out from its key. */
export class Handles {
  private readonly numbers = new KeyedNumbers(FIRST_HANDLE)

  take(...key: readonly string[]): string {
    return this.numbers.take(key).toString(16).toUpperCase()
  }

  /** A number past every handle given out: `$HANDSEED`. */
  get seed(): string {
    return this.numbers.next.toString(16).toUpperCase()
  }
}

interface Edge {
  readonly a: Vec2
  readonly b: Vec2
  readonly at: number
}

const edgesOf = (ring: readonly Vec2[], at: number): Edge[] => ring.map((a, i) => ({ a, b: ring[(i + 1) % ring.length]!, at }))

/** How far apart two edges may lie and still be one: twice the coarsest grid a join of walls rounds to. */
const joinReach = (): number => Math.max(...TOLERANCES.joinGrids.values) * 2

/** Whether two edges lie on one line and share a length of it. */
function along(edge: Edge, other: Edge): boolean {
  const near = joinReach()
  const dx = edge.b.x - edge.a.x
  const dy = edge.b.y - edge.a.y
  const length = Math.hypot(dx, dy)
  if (!(length > near)) return false
  const off = (p: Vec2): number => Math.abs((p.x - edge.a.x) * dy - (p.y - edge.a.y) * dx) / length
  if (off(other.a) > near || off(other.b) > near) return false
  const reach = (p: Vec2): number => ((p.x - edge.a.x) * dx + (p.y - edge.a.y) * dy) / length
  const [from, to] = [reach(other.a), reach(other.b)].sort((p, q) => p - q) as [number, number]
  return Math.min(to, length) - Math.max(from, 0) > near
}

/**
 * For each ring of walls joined into outlines, the walls with a face along it: those whose own
 * solid piece (`slices`) shares a length of an edge with it. A wall with a face on no ring (one
 * wholly inside others) goes with the first, so every wall is named. In id order, each once.
 */
export function wallsOfRings(rings: readonly (readonly Vec2[])[], slices: readonly { readonly id: string; readonly ring: readonly Vec2[] }[]): string[][] {
  const found = rings.map(() => new Set<string>())
  const low = (e: Edge): number => Math.min(e.a.x, e.b.x)
  const high = (e: Edge): number => Math.max(e.a.x, e.b.x)
  // Swept along X, so each edge meets only those that overlap it there.
  const all = [
    ...rings.flatMap((ring, i) => edgesOf(ring, i).map((edge) => ({ edge, ring: true }))),
    ...slices.flatMap((slice, i) => edgesOf(slice.ring, i).map((edge) => ({ edge, ring: false })))
  ].sort((p, q) => low(p.edge) - low(q.edge))
  const open: { ring: Edge[]; slice: Edge[] } = { ring: [], slice: [] }
  const reach = joinReach()
  for (const { edge, ring } of all) {
    const others = ring ? open.slice : open.ring
    let kept = 0
    for (const other of others) {
      if (high(other) + reach < low(edge)) continue
      others[kept++] = other
      const [outline, piece] = ring ? [edge, other] : [other, edge]
      if (along(outline, piece)) found[outline.at]!.add(slices[piece.at]!.id)
    }
    others.length = kept
    ;(ring ? open.ring : open.slice).push(edge)
  }
  const named = new Set(found.flatMap((ids) => [...ids]))
  for (const slice of slices) if (!named.has(slice.id)) found[0]?.add(slice.id)
  return found.map((ids) => [...ids].sort())
}

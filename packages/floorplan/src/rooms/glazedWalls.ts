/**
 * WRT-104: a wall that is all glass along its length, written in rooms text:
 *
 *   wall <room> <side> ... glazed                       that outside side a glass wall (a curtain wall)
 *   wall between <room> and <room> ... glazed           a glazed partition between the two
 *   wall <room> <side> curve radius <r> ... glazed      a curved glass facade: one curved wall
 *   room ... edge glazed [<h>]                          every side of the room no room faces
 *
 * `glass` and `curtain-wall` are read as `glazed`. A wall is glass when its type says so (C24,
 * `wallGlazed`), so a glazed wall names the wall type Grid keeps for it (`GLAZED_WALL_TYPE`), and
 * the plan holds that type in `types.walls` when a wall names it. The drawing, the 3D view, the
 * section and every export already read a wall of a glazed type as glass; nothing new is in the
 * plan file. The type fills nothing else, so a glazed wall keeps the thickness, height and kind
 * its line and its rooms give it.
 *
 * Pure: words and plans in, plans out. The compiler, the read-back and `grid write` call it.
 */
import type { FloorPlan, Wall } from '../types/floorplan'
import { curveOfPiece, type CurveCircle } from './curves'

/** The wall type a glazed wall in rooms text names. */
export const GLAZED_WALL_TYPE = { id: 'glazed', name: 'Glazed wall', glazed: true } as const

/** The words a wall line or an `edge` takes for a glass wall. */
const GLAZED_WORDS: ReadonlySet<string> = new Set(['glazed', 'glass', 'curtain-wall'])

/** Whether a word on a wall line, or after `edge`, says the wall is glass. */
export function isGlazedWord(word: string | undefined): boolean {
  return word !== undefined && GLAZED_WORDS.has(word)
}

type WallTypes = NonNullable<NonNullable<FloorPlan['types']>['walls']>

/** The compass sides a wall line names, as the way out of the room. */
const SIDES: Readonly<Record<string, readonly [number, number]>> = { north: [0, 1], south: [0, -1], east: [1, 0], west: [-1, 0] }
/** How nearly a stretch faces a side to be on it: the share the compiler matches a wall line's side by. */
const FACING = 0.9

/**
 * Whether a curved stretch of a room's outside is glass by a `wall <room> <side> glazed` line,
 * which by itself reaches only straight sides: the curve's pieces of this room, taken together,
 * face that side (a round end `arc ... east of nave` faces east), or the curve was written on that
 * side (`bay ... curved`). Null `onCurve`: a straight stretch, which its own line decides.
 */
export function glazedSide(
  extover: readonly { readonly room: string; readonly side: string; readonly say: { readonly glazed?: boolean }; readonly curve?: unknown; readonly facet?: unknown }[],
  room: { readonly id: string; readonly poly: readonly (readonly [number, number])[]; readonly curves?: readonly CurveCircle[] },
  onCurve: CurveCircle | null,
): boolean {
  if (onCurve === null) return false
  const lines = extover.filter((x) => x.room === room.id && x.say.glazed === true && x.curve === undefined && x.facet === undefined)
  if (lines.length === 0) return false
  // The outward normals of the curve's pieces, added: the way the curve as a whole faces.
  let fx = 0
  let fy = 0
  const n = room.poly.length
  for (let i = 0; i < n; i++) {
    const p = room.poly[i]!
    const q = room.poly[(i + 1) % n]!
    if (curveOfPiece(room.curves, p as [number, number], q as [number, number]) !== onCurve) continue
    fx += q[1] - p[1]
    fy += -(q[0] - p[0])
  }
  const size = Math.hypot(fx, fy)
  return lines.some((x) => {
    if (extover.some((y) => y.room === room.id && y.curve === onCurve && y.side === x.side)) return true
    const way = SIDES[x.side]
    return way !== undefined && size > 0 && (fx * way[0] + fy * way[1]) / size > FACING
  })
}

/** The plan's types with Grid's glazed wall type in them, in the place of any of its id. */
export function typesWithGlazed(types: FloorPlan['types'] | undefined): NonNullable<FloorPlan['types']> {
  const walls: WallTypes = [...(types?.walls ?? []).filter((t) => t.id !== GLAZED_WALL_TYPE.id), { ...GLAZED_WALL_TYPE }]
  return { ...(types ?? {}), walls }
}

/** The compiled plan with the glazed type in its types when a wall names it; as it is otherwise. */
export function withGlazedType<T extends { walls: readonly { readonly wallType?: string | undefined }[]; types?: FloorPlan['types'] }>(plan: T): void {
  if (plan.walls.some((w) => w.wallType === GLAZED_WALL_TYPE.id)) plan.types = typesWithGlazed(plan.types)
}

/**
 * `grid write`: the types the file keeps when the text is written over it: its own, with Grid's
 * glazed type put in when the text names it. Unknown when the file holds no types and the text
 * names none.
 */
export function keptTypes(file: unknown, written: FloorPlan['types'] | undefined): unknown {
  const glazed = written?.walls?.some((t) => t.id === GLAZED_WALL_TYPE.id) === true
  if (!glazed) return file
  const own = typeof file === 'object' && file !== null && !Array.isArray(file) ? (file as FloorPlan['types']) : undefined
  return typesWithGlazed(own)
}

/** Whether a wall is glass as rooms text writes it: it names the glazed type, and the plan's type of that id is Grid's. */
export function writtenGlazed(plan: Pick<FloorPlan, 'types'>, wall: Pick<Wall, 'wallType'>): boolean {
  if (wall.wallType !== GLAZED_WALL_TYPE.id) return false
  const type = plan.types?.walls?.find((t) => t.id === GLAZED_WALL_TYPE.id)
  return type !== undefined && isGridGlazed(type)
}

/** Whether a wall type is Grid's glazed type as rooms text writes it, nothing added. */
function isGridGlazed(type: unknown): boolean {
  if (typeof type !== 'object' || type === null) return false
  const keys = Object.keys(type).filter((k) => (type as Record<string, unknown>)[k] !== undefined)
  return keys.length === 3 && keys.every((k) => (type as Record<string, unknown>)[k] === (GLAZED_WALL_TYPE as Record<string, unknown>)[k])
}

/**
 * The read-back: the plan's types less Grid's glazed type, when the text writes that type back
 * (it names it on a wall line); null when nothing else is left.
 */
export function typesLeft(types: FloorPlan['types'] | undefined): FloorPlan['types'] | null {
  if (types === undefined) return null
  const walls = (types.walls ?? []).filter((t) => !(t.id === GLAZED_WALL_TYPE.id && isGridGlazed(t)))
  const rest: Record<string, unknown> = { ...types }
  if (walls.length > 0) rest['walls'] = walls
  else delete rest['walls']
  return Object.values(rest).some((v) => v !== undefined) ? (rest as FloorPlan['types']) : null
}

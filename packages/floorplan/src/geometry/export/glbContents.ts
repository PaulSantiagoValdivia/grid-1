/**
 * VEW-102: what a GLB holds, said in the file and in the answer that wrote it.
 *
 * An agent that is handed a GLB has no cheap way to ask how big it is, which way is up, how far it
 * reaches or what is in it, and reads the binary to find out. So `asset.extras.gridContents` carries
 * it: the file's size, its unit and up axis, the plan's north, the origin offset, the bounds, the
 * parts by kind, the materials and what the file leaves out. It is worked out from the document
 * about to be written, never from the plan, so it cannot disagree with the file. Pure.
 */

/** One point in the file's axes: x east, y up, z the plan's -y, metres. */
export type GlbPoint = readonly [number, number, number]

/** What a GLB says it holds. */
export interface GlbContents {
  /** The file's length in bytes. */
  readonly bytes: number
  readonly units: 'metres'
  readonly upAxis: 'Y'
  /** The plan's north as `asset.extras.gridNorth` has it, or null when the plan states none. */
  readonly north: unknown
  /** The offset the plan was moved by to write it (`gridOrigin`), in plan metres; zero for none. */
  readonly origin: { readonly x: number; readonly y: number }
  /** The lowest and highest point of every mesh, with the size in each axis; null for a file with no mesh. */
  readonly bounds: { readonly min: GlbPoint; readonly max: GlbPoint; readonly size: GlbPoint } | null
  /** The parts (a node with a mesh, or a door marker) by `gridKind`; `other` for a part with none. */
  readonly nodes: { readonly total: number; readonly byKind: Readonly<Record<string, number>> }
  readonly materials: readonly string[]
  /** What the file leaves out of the plan: how many parts, of which kinds. */
  readonly leftOut: { readonly count: number; readonly byKind: Readonly<Record<string, number>> }
}

interface Node {
  name?: string
  mesh?: number
  children?: number[]
  translation?: number[]
  rotation?: number[]
  scale?: number[]
  extras?: Record<string, unknown>
}

interface Doc {
  asset?: { extras?: Record<string, unknown> }
  scenes?: { nodes?: number[] }[]
  scene?: number
  nodes?: Node[]
  meshes?: { primitives?: { attributes?: { POSITION?: number } }[] }[]
  materials?: { name?: string }[]
  accessors?: { min?: number[]; max?: number[] }[]
}

type Matrix = readonly number[] // column-major 4x4, as glTF writes it

const IDENTITY: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

function multiply(a: Matrix, b: Matrix): Matrix {
  const out = new Array<number>(16).fill(0)
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row]! * b[col * 4 + k]!
      out[col * 4 + row] = sum
    }
  }
  return out
}

/** A node's own matrix from its translation, rotation (a quaternion) and scale. */
function local(node: Node): Matrix {
  const [tx, ty, tz] = node.translation ?? [0, 0, 0]
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1]
  const [sx, sy, sz] = node.scale ?? [1, 1, 1]
  return [
    (1 - 2 * (y! * y! + z! * z!)) * sx!, 2 * (x! * y! + z! * w!) * sx!, 2 * (x! * z! - y! * w!) * sx!, 0,
    2 * (x! * y! - z! * w!) * sy!, (1 - 2 * (x! * x! + z! * z!)) * sy!, 2 * (y! * z! + x! * w!) * sy!, 0,
    2 * (x! * z! + y! * w!) * sz!, 2 * (y! * z! - x! * w!) * sz!, (1 - 2 * (x! * x! + y! * y!)) * sz!, 0,
    tx!, ty!, tz!, 1
  ]
}

function through(matrix: Matrix, p: readonly number[]): GlbPoint {
  const [x, y, z] = p as [number, number, number]
  return [
    matrix[0]! * x + matrix[4]! * y + matrix[8]! * z + matrix[12]!,
    matrix[1]! * x + matrix[5]! * y + matrix[9]! * z + matrix[13]!,
    matrix[2]! * x + matrix[6]! * y + matrix[10]! * z + matrix[14]!
  ]
}

/** Rounded to the millimetre, so the figures read as figures and the same file gives the same text. */
const mm = (value: number): number => Math.round(value * 1000) / 1000

function tally(kinds: readonly string[]): Record<string, number> {
  const counts = new Map<string, number>()
  for (const kind of kinds) counts.set(kind, (counts.get(kind) ?? 0) + 1)
  return Object.fromEntries([...counts].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

/** What the document holds, with `bytes` as the file's length (written once it is known). */
export function glbContents(document: object, bytes = 0): GlbContents {
  const doc = document as Doc
  const nodes = doc.nodes ?? []
  const extras = doc.asset?.extras ?? {}
  const roots = doc.scenes?.[doc.scene ?? 0]?.nodes ?? []
  const kinds: string[] = []
  const lo: [number, number, number] = [Infinity, Infinity, Infinity]
  const hi: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  const seen = new Set<number>()
  const visit = (index: number, above: Matrix): void => {
    const node = nodes[index]
    if (node === undefined || seen.has(index)) return
    seen.add(index)
    const matrix = multiply(above, local(node))
    const kind = node.extras?.['gridKind']
    const isPart = node.mesh !== undefined || (typeof kind === 'string' && node.children === undefined)
    if (isPart) kinds.push(typeof kind === 'string' ? kind : 'other')
    if (node.mesh !== undefined) {
      for (const primitive of doc.meshes?.[node.mesh]?.primitives ?? []) {
        const box = doc.accessors?.[primitive.attributes?.POSITION ?? -1]
        if (box?.min === undefined || box.max === undefined) continue
        for (const corner of [0, 1, 2, 3, 4, 5, 6, 7]) {
          const p = through(matrix, [corner & 1 ? box.max[0]! : box.min[0]!, corner & 2 ? box.max[1]! : box.min[1]!, corner & 4 ? box.max[2]! : box.min[2]!])
          for (const axis of [0, 1, 2] as const) {
            lo[axis] = Math.min(lo[axis], p[axis])
            hi[axis] = Math.max(hi[axis], p[axis])
          }
        }
      }
    }
    for (const child of node.children ?? []) visit(child, matrix)
  }
  for (const root of roots) visit(root, IDENTITY)

  const origin = extras['gridOrigin'] as { x?: number; y?: number } | undefined
  const left = extras['gridLeftOut'] as { count?: number; parts?: { kind?: string }[] } | undefined
  const bounded = Number.isFinite(lo[0])
  return {
    bytes,
    units: 'metres',
    upAxis: 'Y',
    north: extras['gridNorth'] ?? null,
    origin: { x: origin?.x ?? 0, y: origin?.y ?? 0 },
    bounds: bounded
      ? { min: lo.map(mm) as unknown as GlbPoint, max: hi.map(mm) as unknown as GlbPoint, size: [0, 1, 2].map((a) => mm(hi[a]! - lo[a]!)) as unknown as GlbPoint }
      : null,
    nodes: { total: kinds.length, byKind: tally(kinds) },
    materials: (doc.materials ?? []).map((material) => material.name ?? ''),
    leftOut: { count: left?.count ?? 0, byKind: tally((left?.parts ?? []).map((part) => part.kind ?? 'other')) }
  }
}

/**
 * The document with its contents in `asset.extras.gridContents`. The record holds the file's own
 * length, so `lengthOf` writes the file with a length and the answer is run until it stops moving
 * (a number's digits are all that change, so it settles in a pass or two).
 */
export function withContents(document: object, lengthOf: (document: object) => number): object {
  const doc = document as Doc & Record<string, unknown>
  const held = glbContents(document)
  const make = (bytes: number): object => ({ ...doc, asset: { ...doc.asset, extras: { ...doc.asset?.extras, gridContents: { ...held, bytes } } } })
  let bytes = 0
  for (let pass = 0; pass < 6; pass++) {
    const next = lengthOf(make(bytes))
    if (next === bytes) break
    bytes = next
  }
  return make(bytes)
}

/** The contents a written GLB carries, or null for a file that has none (an earlier file, or not a GLB). */
export function readGlbContents(file: Uint8Array): GlbContents | null {
  if (file.byteLength < 20) return null
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength)
  if (view.getUint32(0, true) !== 0x46546c67) return null
  const size = view.getUint32(12, true)
  if (view.getUint32(16, true) !== 0x4e4f534a || 20 + size > file.byteLength) return null
  try {
    const json = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + size))) as Doc
    return (json.asset?.extras?.['gridContents'] as GlbContents | undefined) ?? null
  } catch {
    return null
  }
}

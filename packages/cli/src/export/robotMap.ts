/**
 * VEW-103: a robot map, an occupancy grid of the plan, as a robot's navigation stack reads one
 * (the `map_server` pair: a greyscale image and a YAML file naming it, its resolution and its
 * origin). `grid_map`, `grid_export format=map` and `grid export --format map` write it
 * (`mcp/mapTool.ts`).
 *
 * It is drawn from the plan's geometry as data (VEW-80, `export/planData.ts`), so the map and the
 * GeoJSON agree to the cell: the rooms' floors are free, the walls' solid runs, the windows, the
 * columns and the rooms the person keeps out are occupied, the fixtures and furniture too unless
 * the call leaves them out, and a door is free or occupied by the call's `doors`. A cell outside
 * every room is unknown. Every floor is drawn over one frame (the same origin, size and resolution),
 * the plan's own x and y in metres, so a robot keeps its coordinates from floor to floor.
 *
 * A room is filled by its cells' centres. An obstacle is filled the same way and its edges are
 * traced cell by cell, every cell an edge passes through occupied, so a wall thinner than a cell
 * never leaves a gap a planner would take for a way through.
 *
 * When the floor clear of walls and fixtures (`geometry/walkable.ts`) lands, its polygons should
 * be the free cells here and its obstacles the occupied ones, in place of this file's own reading
 * of the walls and items; the frame, the encoders and the YAML stay as they are.
 *
 * Pure: the data in, bytes and text out.
 */
import { deflateSync } from 'zlib'
import { limit } from '@ongrid/floorplan/geometry'
import { crc32 } from '../distribution/zip'
import { rounded, type Point, type Ring } from '../quantities/geometry'
import type { PlanData } from './planData'

/** The image formats a map is written in: PGM, as `map_server`'s own examples, or a greyscale PNG. */
export const MAP_IMAGES = ['pgm', 'png'] as const
export type MapImage = (typeof MAP_IMAGES)[number]

/** What blocks the robot: the walls alone (with windows, columns and kept-out rooms), or the fixtures and furniture too. */
export const MAP_OBSTACLES = ['walls', 'fixtures'] as const
export type MapObstacles = (typeof MAP_OBSTACLES)[number]

/** A door's hole: always free, always occupied, or by the door's `door state` fact (closed occupied). */
export const MAP_DOORS = ['open', 'closed', 'stated'] as const
export type MapDoors = (typeof MAP_DOORS)[number]

/** The grey a cell is written in, `trinary` mode: occupied black, free white, unknown grey. */
export const MAP_OCCUPIED = 0
export const MAP_FREE = 254
export const MAP_UNKNOWN = 205

export interface MapOptions {
  /** Metres per cell. */
  readonly resolution: number
  /** The plan point of the image's lower-left corner; the building's less a margin when left out. */
  readonly origin?: Point
  readonly obstacles: MapObstacles
  readonly doors: MapDoors
}

/** A column's footprint on a floor: columns are not in the plan data, so they come in apart. */
export interface MapColumn {
  readonly floor: string
  readonly ring: Ring
}

export interface MapFrame {
  readonly resolution: number
  /** The lower-left corner of the lower-left cell, in the plan's metres. */
  readonly origin: Point
  /** Cells across (x) and up (y). */
  readonly width: number
  readonly height: number
}

export interface FloorMap {
  readonly floor: string
  readonly elevation: number
  /** One byte a cell, the image's rows top first (the highest y first), as the image is written. */
  readonly cells: Uint8Array
  readonly occupied: number
  readonly free: number
}

export interface RobotMap extends MapFrame {
  readonly floors: readonly FloorMap[]
}

/** Why a map can't be made as asked. One line, naming the argument by its tool name. */
export class MapRefused extends Error {
  override readonly name = 'MapRefused'
}

/** Every point the map must hold, on the floors held. */
function pointsOf(data: PlanData, columns: readonly MapColumn[]): Point[] {
  return [
    ...data.rooms.flatMap((room) => room.polygon),
    ...data.walls.filter((wall) => !wall.virtual).flatMap((wall) => wall.polygons.flat()),
    ...data.openings.flatMap((opening) => opening.hole),
    ...data.items.flatMap((item) => item.polygon),
    ...columns.flatMap((column) => column.ring),
  ]
}

/** The cell index that holds `value` along an axis whose cells start at `start`, by whole cells down. */
function cellBelow(value: number, resolution: number): number {
  const k = Math.round(value / resolution)
  return k * resolution > value ? k - 1 : k
}

/**
 * The one frame every floor is drawn over: the building's extent with a margin, its corner on the
 * resolution's grid, or from the origin the call states. Null when the data holds nothing to map.
 */
export function mapFrame(data: PlanData, columns: readonly MapColumn[], options: Pick<MapOptions, 'resolution' | 'origin'>): MapFrame | null {
  const points = pointsOf(data, columns)
  if (points.length === 0) return null
  const r = options.resolution
  const margin = limit('mapMargin')
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const low: Point = [Math.min(...xs), Math.min(...ys)]
  const high: Point = [Math.max(...xs), Math.max(...ys)]
  let origin: Point
  if (options.origin === undefined) {
    origin = [rounded(cellBelow(low[0] - margin, r) * r), rounded(cellBelow(low[1] - margin, r) * r)]
  } else {
    origin = options.origin
    if (origin[0] > low[0] || origin[1] > low[1]) {
      throw new MapRefused(`origin ${origin[0]},${origin[1]} would cut the building off: its lower-left corner is at ${rounded(low[0])},${rounded(low[1])}. Give an origin at or below and left of it, or leave origin out.`)
    }
  }
  const width = Math.max(1, Math.ceil((high[0] + margin - origin[0]) / r))
  const height = Math.max(1, Math.ceil((high[1] + margin - origin[1]) / r))
  const most = limit('mapCellsMost')
  if (width * height > most) {
    const fits = Math.ceil(Math.sqrt((width * height) / most) * r * 100) / 100
    throw new MapRefused(`A map of ${width} by ${height} cells at ${r} m is more than the ${most} cells a floor may hold: give resolution ${fits} or coarser.`)
  }
  return { resolution: r, origin, width, height }
}

/** One floor's cells, drawn on in the plan's metres. */
class Raster {
  readonly cells: Uint8Array
  constructor(private readonly frame: MapFrame) {
    this.cells = new Uint8Array(frame.width * frame.height).fill(MAP_UNKNOWN)
  }

  /** Column `i` (from the left) and row `j` (from the bottom), when in the map. */
  private set(i: number, j: number, value: number): void {
    const { width, height } = this.frame
    if (i < 0 || j < 0 || i >= width || j >= height) return
    this.cells[(height - 1 - j) * width + i] = value
  }

  /** Every cell whose centre lies inside the rings, read even-odd so a room's holes stay out. */
  fill(rings: readonly Ring[], value: number): void {
    const { resolution: r, origin, width, height } = this.frame
    const edges = rings.flatMap((ring) => ring.map((a, k) => [a, ring[(k + 1) % ring.length]!] as const))
    if (edges.length === 0) return
    const ys = rings.flat().map((p) => p[1])
    const j0 = Math.max(0, Math.floor((Math.min(...ys) - origin[1]) / r - 0.5))
    const j1 = Math.min(height - 1, Math.ceil((Math.max(...ys) - origin[1]) / r - 0.5))
    for (let j = j0; j <= j1; j++) {
      const y = origin[1] + (j + 0.5) * r
      const crossings: number[] = []
      for (const [a, b] of edges) {
        if ((a[1] > y) === (b[1] > y)) continue
        crossings.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]))
      }
      crossings.sort((p, q) => p - q)
      for (let k = 0; k + 1 < crossings.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((crossings[k]! - origin[0]) / r - 0.5))
        const i1 = Math.min(width - 1, Math.floor((crossings[k + 1]! - origin[0]) / r - 0.5))
        for (let i = i0; i <= i1; i++) this.set(i, j, value)
      }
    }
  }

  /** Every cell each edge of the rings passes through, so a thin shape is never broken. */
  trace(rings: readonly Ring[], value: number): void {
    for (const ring of rings) {
      for (let k = 0; k < ring.length; k++) this.line(ring[k]!, ring[(k + 1) % ring.length]!, value)
    }
  }

  private line(a: Point, b: Point, value: number): void {
    const { resolution: r, origin } = this.frame
    const ax = (a[0] - origin[0]) / r
    const ay = (a[1] - origin[1]) / r
    const dx = (b[0] - origin[0]) / r - ax
    const dy = (b[1] - origin[1]) / r - ay
    let i = Math.floor(ax)
    let j = Math.floor(ay)
    const iEnd = Math.floor(ax + dx)
    const jEnd = Math.floor(ay + dy)
    const stepI = Math.sign(dx)
    const stepJ = Math.sign(dy)
    const deltaX = dx === 0 ? Infinity : Math.abs(1 / dx)
    const deltaY = dy === 0 ? Infinity : Math.abs(1 / dy)
    let maxX = dx > 0 ? (i + 1 - ax) / dx : dx < 0 ? (ax - i) / -dx : Infinity
    let maxY = dy > 0 ? (j + 1 - ay) / dy : dy < 0 ? (ay - j) / -dy : Infinity
    this.set(i, j, value)
    for (let n = Math.abs(iEnd - i) + Math.abs(jEnd - j); n > 0; n--) {
      if (maxX < maxY) {
        maxX += deltaX
        i += stepI
      } else {
        maxY += deltaY
        j += stepJ
      }
      this.set(i, j, value)
    }
  }

  /** A shape that blocks the robot: filled, and its outline traced. */
  block(rings: readonly Ring[]): void {
    this.fill(rings, MAP_OCCUPIED)
    this.trace(rings, MAP_OCCUPIED)
  }
}

/** Whether a door's hole is shut on the map. */
function doorShut(doors: MapDoors, state: string | null): boolean {
  if (doors === 'open') return false
  if (doors === 'closed') return true
  return state === 'closed'
}

/**
 * The map of the floors the data holds, over one frame. Refused (`MapRefused`) when the frame
 * would hold more cells than a floor may, or the origin stated cuts the building off; null when
 * the data holds nothing to map.
 */
export function robotMap(data: PlanData, columns: readonly MapColumn[], options: MapOptions): RobotMap | null {
  const frame = mapFrame(data, columns, options)
  if (frame === null) return null
  const floors = data.grid.floors.map((floor): FloorMap => {
    const on = <T extends { readonly floor: string }>(parts: readonly T[]): T[] => parts.filter((part) => part.floor === floor.id)
    const raster = new Raster(frame)
    const rooms = on(data.rooms)
    // The floors first, then what is passable through the walls, then everything that blocks.
    for (const room of rooms) if (!room.keepOut) raster.fill([room.polygon, ...room.holes], MAP_FREE)
    const openings = on(data.openings)
    const shut = openings.filter((opening) => {
      if (opening.part === 'window') return true
      if (opening.part === 'door') return doorShut(options.doors, opening.state)
      return opening.sill > 0
    })
    for (const opening of openings) if (!shut.includes(opening)) raster.fill([opening.hole], MAP_FREE)
    for (const wall of on(data.walls)) if (!wall.virtual) for (const run of wall.polygons) raster.block([run])
    for (const opening of shut) raster.block([opening.hole])
    for (const column of on(columns)) raster.block([column.ring])
    for (const room of rooms) if (room.keepOut) raster.block([room.polygon, ...room.holes])
    if (options.obstacles === 'fixtures') for (const item of on(data.items)) if (item.part !== 'point') raster.block([item.polygon])
    let occupied = 0
    let free = 0
    for (const cell of raster.cells) {
      if (cell === MAP_OCCUPIED) occupied++
      else if (cell === MAP_FREE) free++
    }
    return { floor: floor.id, elevation: floor.elevation, cells: raster.cells, occupied, free }
  })
  return { ...frame, floors }
}

/** A binary PGM (P5) of one floor's cells. */
export function mapPgm(frame: Pick<MapFrame, 'width' | 'height'>, cells: Uint8Array): Uint8Array {
  const header = Buffer.from(`P5\n${frame.width} ${frame.height}\n255\n`, 'latin1')
  return Buffer.concat([header, Buffer.from(cells.buffer, cells.byteOffset, cells.byteLength)])
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(type, 4, 'latin1')
  const body = Buffer.concat([head.subarray(4), data])
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([head.subarray(0, 4), body, tail])
}

/** An 8-bit greyscale PNG of one floor's cells. */
export function mapPng(frame: Pick<MapFrame, 'width' | 'height'>, cells: Uint8Array): Uint8Array {
  const { width, height } = frame
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 0
  const rows = Buffer.alloc((width + 1) * height)
  for (let y = 0; y < height; y++) rows.set(cells.subarray(y * width, (y + 1) * width), y * (width + 1) + 1)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(rows)),
    pngChunk('IEND', new Uint8Array(0)),
  ])
}

/** The image of one floor's cells in the format asked for. */
export function mapImage(image: MapImage, frame: Pick<MapFrame, 'width' | 'height'>, cells: Uint8Array): Uint8Array {
  return image === 'png' ? mapPng(frame, cells) : mapPgm(frame, cells)
}

/**
 * The YAML a navigation stack reads beside the image: the image's file name (beside it), the
 * resolution, the origin (x, y and no turn) and the thresholds, `trinary` mode. The floor and its
 * elevation go in comments, which a reader passes over.
 */
export function mapYaml(imageName: string, frame: MapFrame, floor: Pick<FloorMap, 'floor' | 'elevation'>): string {
  return [
    `# Grid robot map (occupancy grid) of floor ${JSON.stringify(floor.floor)}, its floor level ${rounded(floor.elevation)} m above the lowest floor's.`,
    "# The plan's own x and y in metres, the same frame on every floor. Black occupied, white free, grey unknown.",
    `image: ${JSON.stringify(imageName)}`,
    'mode: trinary',
    `resolution: ${rounded(frame.resolution)}`,
    `origin: [${rounded(frame.origin[0])}, ${rounded(frame.origin[1])}, 0.0]`,
    'negate: 0',
    `occupied_thresh: ${limit('mapOccupiedShare')}`,
    `free_thresh: ${limit('mapFreeShare')}`,
    '',
  ].join('\n')
}

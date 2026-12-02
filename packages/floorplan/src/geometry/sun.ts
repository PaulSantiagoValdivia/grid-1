/**
 * BRF-5: which rooms get the sun, as a table of the drawing's geometry. For each room: the way
 * each of its window walls looks, the area of the windows in it against the room's floor area,
 * and how deep the room runs from that wall.
 *
 * It is geometry and nothing more. It works out no sun path, shade, sky, glass or reflection,
 * and it checks no rule: it says which way the windows look and how big and deep the rooms are
 * behind them, so a person can read the plan for the sun.
 *
 * - A window wall is a stretch of outside wall with a window in it, as `planFacing` (CNT-3)
 *   finds them: it faces the way of its outside face, turned by the plan's north, or by the top
 *   of the drawing when the plan states none (`facing.northStated` says which).
 * - A window's area is its hole in the wall, its width by its height, as the plan holds it, with
 *   no frame taken off. VEW-78: a door whose type is glazed (`openingGlazed`) counts with the
 *   windows, marked `door`, and so does no other door; a doorless opening is not glazing.
 * - The floor area is the room's net area, as `roomFloorArea` gives it (ARE-6, ARE-5).
 * - The depth from a window wall is the distance, square to the wall, from its inside face to the
 *   farthest point of the room's floor. The farthest point of an outline from a line is one of
 *   its corners, so it is the greatest of the corners' distances.
 *
 * - CMD-103: a roof light (`rooflights` of a floor's roof, LVL-6) belongs to the room on its floor
 *   whose floor holds its middle on the plan. Its area is its hole in the roof, width by length
 *   along the slope as stated, and it is set against the same net floor area, beside the windows
 *   and never added to them. It faces the way its slope falls; a flat roof's faces none. One
 *   that lies wholly on no plane of the roof, or over no room, is left out (the check names it).
 *
 * Pure: no DOM, no network.
 */
import { openingFaceArea } from './roofOpenings'
import type { FloorPlan, Opening, PlanIndex } from './plan'
import { indexPlan } from './plan'
import { floorOf } from './floors'
import { bearingOf, compassPoint, planFacing, type CompassPoint, type PlanFacing, type WallFacing } from './orientation'
import { roomFloorArea, tryRoomShape } from './room'
import { add, dot, scale, sub, type Vec2 } from './vec2'
import { wallAxis, wallPointAt } from './wall'
import { openingGlazed } from './partTypes'
import { planEnvelope } from './envelope'
import { pointInPolygon } from './innerPoint'
import { tolerance } from './tolerances'

/** One window in a window wall. */
export interface SunWindow {
  readonly id: string
  /** The hole in the wall, in metres. */
  readonly width: number
  readonly height: number
  /** Width by height, in square metres. */
  readonly area: number
  /** VEW-78: a glazed door, counted with the windows. Absent for a window. */
  readonly door?: true
}

/** CMD-103: one roof light over a room. */
export interface SunRooflight {
  readonly id: string
  /** Its size on the slope, in metres, as stated. */
  readonly width: number
  readonly length: number
  /** Width by length, in square metres. */
  readonly area: number
  /** The way its slope falls, by the plan's north; null on a flat roof. */
  readonly bearing: number | null
  readonly faces: CompassPoint | null
}

/** One stretch of outside wall with windows in it, behind one room. */
export interface SunWall {
  readonly wall: string
  /** Where the stretch runs, in metres along the wall from its start. */
  readonly from: number
  readonly to: number
  /** The way its outside face looks: degrees clockwise from north, and the nearest of the eight points. */
  readonly bearing: number
  readonly faces: CompassPoint
  readonly windows: readonly SunWindow[]
  /** The windows' areas added up, in square metres. */
  readonly windowArea: number
  /** The room's depth from the wall's inside face, square to it, in metres. */
  readonly depth: number
}

/** One room's row: its floor, its windows to the outside and its window walls. */
export interface SunRoom {
  readonly room: string
  readonly floor: string
  /** Net floor area, in square metres. */
  readonly floorArea: number
  /** Every window in its window walls, added up, in square metres. */
  readonly windowArea: number
  /** `windowArea` over `floorArea`; null for a room with no floor area. */
  readonly windowToFloor: number | null
  /** Its window walls, clockwise from north. Empty for a room with no window to the outside. */
  readonly walls: readonly SunWall[]
  /** CMD-103: the roof lights over it, in the order the roof states them. Empty for none. */
  readonly rooflights: readonly SunRooflight[]
  /** Their areas added up, in square metres. */
  readonly rooflightArea: number
  /** `rooflightArea` over `floorArea`; null for a room with no floor area. */
  readonly rooflightToFloor: number | null
}

export interface SunTable {
  /** Whose north the bearings are from, and the facing they were read from. */
  readonly facing: PlanFacing
  /** Every room with an outline, in plan order. A room whose outline does not close is left out. */
  readonly rooms: readonly SunRoom[]
}

/** The stretch of outside wall an opening's middle is in, behind `room`, or null. */
function stretchOf(walls: readonly WallFacing[], opening: Opening, room: string): WallFacing | null {
  const middle = opening.offset + opening.width / 2
  return walls.find((w) => w.wall === opening.wall && w.rooms.includes(room) && w.from <= middle && middle <= w.to) ?? null
}

/** The room's depth from a stretch's inside face: the farthest corner of the outline, square to it. */
function depthFrom(stretch: WallFacing, thickness: number, start: Vec2, outline: readonly Vec2[]): number {
  const inward = { x: -stretch.outward.x, y: -stretch.outward.y }
  const face = add(start, scale(inward, thickness / 2))
  return outline.reduce((deepest, corner) => Math.max(deepest, dot(sub(corner, face), inward)), 0)
}

/** CMD-103: every roof light that lies on its roof, with its floor and its middle on the plan. */
function rooflightsOf(plan: FloorPlan, facing: PlanFacing): { floor: string; at: Vec2; light: SunRooflight }[] {
  if (!plan.floors?.some((f) => f.roof?.rooflights?.length)) return []
  return planEnvelope(plan).floors.flatMap((env) =>
    (env.roof?.rooflights ?? []).map((place) => {
      const { rooflight, plane } = place
      const falls = Math.hypot(plane.gx, plane.gy) < tolerance('noSlope') ? null : bearingOf({ x: -plane.gx, y: -plane.gy }, facing.orientation, facing.northUsed)
      const light: SunRooflight = {
        id: rooflight.id,
        width: rooflight.width,
        length: rooflight.length,
        area: rooflight.width * rooflight.length,
        bearing: falls,
        faces: falls === null ? null : compassPoint(falls)
      }
      return { floor: env.floor, at: { x: rooflight.at[0], y: rooflight.at[1] }, light }
    })
  )
}

/** The table of every room with an outline. */
export function planSunTable(plan: FloorPlan, index: PlanIndex = indexPlan(plan)): SunTable {
  const facing = planFacing(plan, index)
  const rooms: SunRoom[] = []
  const lights = rooflightsOf(plan, facing)
  for (const room of plan.rooms) {
    const shape = tryRoomShape(room, index)
    if (shape === null || shape.polygon.length < 3) continue
    const floorArea = roomFloorArea(room, index, shape.polygon)
    const byStretch = new Map<WallFacing, SunWindow[]>()
    for (const opening of plan.openings) {
      if (!openingGlazed(plan, opening) || !Number.isFinite(opening.offset) || !Number.isFinite(opening.width) || !Number.isFinite(opening.height)) continue
      const stretch = stretchOf(facing.walls, opening, room.id)
      if (stretch === null) continue
      // WRT-109: a window whose top follows the roof counts its shape's area.
      const window: SunWindow = { id: opening.id, width: opening.width, height: opening.height, area: openingFaceArea(plan, opening, index.wallsById.get(opening.wall)), ...(opening.type === 'door' && { door: true as const }) }
      byStretch.set(stretch, [...(byStretch.get(stretch) ?? []), window])
    }
    const walls: SunWall[] = []
    for (const [stretch, windows] of byStretch) {
      const wall = index.wallsById.get(stretch.wall)
      if (wall === undefined) continue
      walls.push({
        wall: stretch.wall,
        from: stretch.from,
        to: stretch.to,
        bearing: stretch.bearing,
        faces: stretch.faces,
        windows,
        windowArea: windows.reduce((sum, w) => sum + w.area, 0),
        // A curved wall's depth is taken from the middle of the part that faces this way (CNT-18).
        depth: depthFrom(stretch, wall.thickness, wall.arc === undefined ? wallAxis(wall).start : wallPointAt(wall, (stretch.from + stretch.to) / 2), shape.polygon)
      })
    }
    walls.sort((a, b) => a.bearing - b.bearing || (a.wall < b.wall ? -1 : a.wall > b.wall ? 1 : a.from - b.from))
    const windowArea = walls.reduce((sum, w) => sum + w.windowArea, 0)
    const over = lights.filter((l) => l.floor === floorOf(room) && pointInPolygon(l.at, shape.polygon, shape.holes)).map((l) => l.light)
    const rooflightArea = over.reduce((sum, l) => sum + l.area, 0)
    rooms.push({ room: room.id, floor: floorOf(room), floorArea, windowArea, windowToFloor: floorArea > 0 ? windowArea / floorArea : null, walls, rooflights: over, rooflightArea, rooflightToFloor: floorArea > 0 ? rooflightArea / floorArea : null })
  }
  return { facing, rooms }
}

/**
 * VEW-109: a floor as a map for a program to read, in one of two looks.
 *
 * - `minimap`: a game's or an app's minimap: each room filled by its use, the walls solid, the
 *   doorways open in the floor colour, on a transparent background, with no text of any kind.
 * - `bare`: a map a program thresholds (a robot's occupancy map): every wall filled solid black
 *   on white paper, rooms and doorways left white, no text and no symbols.
 *
 * Both draw at a set number of pixels per metre, exactly, with no caption band (`Picture.plain`),
 * and windows as wall. Rooms left out (`leaveOut`) are drawn as solid wall, and every door,
 * doorless opening and window into one is drawn as wall too, so nothing gives the room away.
 *
 * It draws what the core works out (`buildFloorPlan`, `openingRooms`, `openingStrip`'s strip
 * across a wall) and measures nothing of its own. Kept apart from `planScene`, which it does not
 * use: a map for a program draws none of a drawing's marks. Pure: no DOM.
 */
import type { FloorPlan, RoomUse } from '@ongrid/floorplan/types/floorplan'
import type { Bounds, PlanDrawing } from '@ongrid/floorplan/geometry'
import { buildFloorPlan, limit, openingRooms, planForFloor, planInState, resolveFloor, withPatterns } from '@ongrid/floorplan/geometry'
import { say } from '@ongrid/floorplan/messages'
import { openingStrip } from '../canvas2d/strip'
import { pathOf, roomPathOf, type Viewport } from '../canvas2d/viewport'
import type { Look } from './look'
import { LIGHT_LOOK, WORKING_LOOK } from './look'
import type { Picture } from './planSvg'
import { el, type SvgNode } from './svgNode'

/** The looks a map for a program is drawn in. */
export const MINIMAP_LOOK_NAMES = ['minimap', 'bare'] as const
export type MinimapLookName = (typeof MINIMAP_LOOK_NAMES)[number]

/** Whether a look's name is one of the maps for a program. */
export function isMinimapLook(name: unknown): name is MinimapLookName {
  return typeof name === 'string' && (MINIMAP_LOOK_NAMES as readonly string[]).includes(name)
}

/** The minimap: the working look's room tints by use and its darkest wall colour for every wall. */
const MINIMAP_LOOK: Look = { ...WORKING_LOOK, name: 'minimap', colors: { ...LIGHT_LOOK, wall: LIGHT_LOOK.wallExterior, wallInside: LIGHT_LOOK.wallExterior, wallPartition: LIGHT_LOOK.wallExterior } }

/** Black walls on white, and nothing else, for a threshold to read. */
const BARE_COLOURS = { ...LIGHT_LOOK, paper: '#ffffff', room: '#ffffff', outdoorRoom: '#ffffff', wall: '#000000', wallExterior: '#000000', wallInside: '#000000', wallPartition: '#000000' }
const BARE_LOOK: Look = { ...WORKING_LOOK, name: 'bare', colors: BARE_COLOURS, ink: '#000000' }

export const MINIMAP_LOOKS: Readonly<Record<MinimapLookName, Look>> = { minimap: MINIMAP_LOOK, bare: BARE_LOOK }

export interface MinimapOptions {
  /** The floor to draw: its ground floor when left out or not on the plan. */
  readonly floor?: string | null
  readonly look: MinimapLookName
  /** Pixels per metre of the plan, exactly. `minimapPxPerMetre` when left out. */
  readonly pxPerMetre?: number
  /** Rooms to draw as solid wall, by id, with every opening into them. Ids not on the floor drawn change nothing. */
  readonly leaveOut?: readonly string[]
}

/** A map for a program: the picture, and what it left out on the floor drawn. */
export interface MinimapPicture extends Picture {
  /** The floor drawn. */
  readonly floor: string
  readonly pxPerMetre: number
  /** The rooms drawn as solid wall, by id, in the plan's order. */
  readonly leftOut: readonly string[]
  /** The doors, doorless openings and windows into them drawn as wall, by id. */
  readonly hiddenOpenings: readonly string[]
}

/** The plan as it stands after any work, its patterns expanded: the one a map is drawn from. */
function standing(plan: FloorPlan): FloorPlan {
  return planInState(withPatterns(plan), 'after')
}

/** The pixels per metre asked, checked. */
function pxPerMetreOf(asked: number | undefined): number {
  const px = asked ?? limit('minimapPxPerMetre')
  if (!Number.isFinite(px) || px <= 0) throw new RangeError(say('en', 'view.minimap.pixels', { value: String(px) }))
  return px
}

/**
 * The part of the plan a map frames, in plan metres with y up: the floor's drawing and
 * `minimapMargin` round it. A program sizes its picture from it (`minimapFrame`).
 */
function frameOf(drawing: PlanDrawing): Bounds {
  const margin = limit('minimapMargin')
  const { min, max } = drawing.bounds
  const empty = !Number.isFinite(min.x) || !Number.isFinite(max.x)
  const from = empty ? { x: 0, y: 0 } : min
  const to = empty ? { x: 0, y: 0 } : max
  return {
    min: { x: from.x - margin, y: from.y - margin },
    max: { x: to.x + margin, y: to.y + margin },
    width: to.x - from.x + 2 * margin,
    height: to.y - from.y + 2 * margin
  }
}

/** The size a map of this floor is drawn at, in pixels, and the part of the plan it frames, without drawing it. */
export function minimapFrame(plan: FloorPlan, options: Omit<MinimapOptions, 'look' | 'leaveOut'> = {}): { readonly width: number; readonly height: number; readonly frame: Bounds } {
  const px = pxPerMetreOf(options.pxPerMetre)
  const plain = standing(plan)
  const frame = frameOf(buildFloorPlan(planForFloor(plain, resolveFloor(plain, options.floor))))
  return { width: Math.max(1, Math.ceil(frame.width * px - 1e-9)), height: Math.max(1, Math.ceil(frame.height * px - 1e-9)), frame }
}

/** One floor of a plan as a map for a program, in the look asked. */
export function minimapPicture(plan: FloorPlan, options: MinimapOptions): MinimapPicture {
  const look = MINIMAP_LOOKS[options.look]
  const px = pxPerMetreOf(options.pxPerMetre)
  const plain = standing(plan)
  const floor = resolveFloor(plain, options.floor)
  const asked = new Set(options.leaveOut ?? [])
  const leftOut = planForFloor(plain, floor).rooms.filter((room) => asked.has(room.id)).map((room) => room.id)
  const secret = new Set(leftOut)
  // A window is wall to a map; so is every opening into a room left out, from either side.
  const onFloor = new Set(planForFloor(plain, floor).walls.map((wall) => wall.id))
  const hidden = secret.size === 0 ? [] : plain.openings.filter((opening) => onFloor.has(opening.wall) && openingRooms(plain, opening).some((room) => room !== null && secret.has(room)))
  const walled = new Set([...hidden.map((opening) => opening.id), ...plain.openings.filter((opening) => opening.type === 'window').map((opening) => opening.id)])
  const slice = planForFloor({ ...plain, openings: plain.openings.filter((opening) => !walled.has(opening.id)) }, floor)
  const drawn = buildFloorPlan(slice)
  const uses = new Map(slice.rooms.flatMap((room) => (room.use === undefined ? [] : [[room.id, room.use] as const])))
  const frame = frameOf(drawn)
  const width = Math.max(1, Math.ceil(frame.width * px - 1e-9))
  const height = Math.max(1, Math.ceil(frame.height * px - 1e-9))
  // The view is exactly the pixels times their metres, from the frame's top-left corner, y down.
  const view: Viewport = { x: frame.min.x, y: -frame.max.y, width: width / px, height: height / px }
  const nodes = mapNodes(drawn, uses, look, secret, options.look)
  return {
    width,
    height,
    view,
    look,
    rooms: drawn.rooms.length - secret.size,
    undecidedDoors: [],
    nodes,
    key: null,
    plain: { transparent: options.look === 'minimap' },
    floor,
    pxPerMetre: px,
    leftOut,
    hiddenOpenings: hidden.map((opening) => opening.id)
  }
}

/** The map's shapes, in plan metres: rooms, doorways, the rooms left out, then the walls over them. */
function mapNodes(drawing: PlanDrawing, uses: ReadonlyMap<string, RoomUse>, look: Look, secret: ReadonlySet<string>, name: MinimapLookName): SvgNode[] {
  const { colors } = look
  const wall = colors.wall
  const bare = name === 'bare'
  const fillOf = (room: PlanDrawing['rooms'][number]): string => {
    if (bare) return colors.room
    if (room.outdoor) return colors.outdoorRoom ?? colors.room
    const use = uses.get(room.id)
    return use === undefined ? colors.room : look.tints.uses[use]
  }
  const shown = drawing.rooms.filter((room) => !secret.has(room.id))
  const rooms = bare ? [] : shown.map((room) => el('path', { 'data-part': 'room', 'data-use': uses.get(room.id) ?? 'none', d: roomPathOf(room), fill: fillOf(room) }))
  // A doorway in the floor colour, so a transparent map has no hole where a door is.
  const doorways = bare ? [] : drawing.openings.map((opening) => el('path', { 'data-part': 'doorway', d: pathOf(openingStrip(opening)), fill: colors.room }))
  const secrets = drawing.rooms.filter((room) => secret.has(room.id)).map((room) => el('path', { 'data-part': 'left-out', d: pathOf(room.polygon), fill: wall }))
  const walls = drawing.walls.flatMap((w) => (w.virtual ? [] : w.slices.map((slice) => el('path', { 'data-part': 'wall', d: pathOf(slice), fill: wall }))))
  // A threshold reads crisp edges better than soft ones.
  return [el('g', { 'data-part': name, ...(bare ? { 'shape-rendering': 'crispEdges' } : {}) }, [...rooms, ...doorways, ...secrets, ...walls])]
}

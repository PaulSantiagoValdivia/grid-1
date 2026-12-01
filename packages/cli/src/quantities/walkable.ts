/**
 * ARE-117: `grid_measure what=walkable`, the walkable floor of each floor worded: its area, its
 * connected pieces with the rooms each reaches, the doors and openings it is joined through and
 * what stands on it, with every piece's outline and holes in the data as plan metres.
 *
 * Nothing is worked out here: the polygons are the core's `walkableFloor`.
 */
import { planFloors, walkableFloor, type FloorPlan, type Vec2, type WalkableFloor } from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type Said } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { areaText } from './units'

export const WALKABLE_RULE = english(said('walkable.rule'))

/** Coordinates and areas to the millimetre and the square millimetre, as the data gives them. */
const mm = (v: number): number => Math.round(v * 1000) / 1000 + 0
const point = (p: Vec2): [number, number] => [mm(p.x), mm(p.y)]

function floorLines(found: WalkableFloor, floorName: string, A: (v: number) => string): Said[] {
  const floor = name(floorName)
  if (found.failed) return [said('walkable.failed', { floor })]
  if (found.pieces.length === 0) return [said('walkable.none', { floor })]
  const pieces = found.pieces.length === 1 ? said('walkable.pieces.one') : said('walkable.pieces.many', { count: found.pieces.length })
  const lines: Said[] = [said('walkable.floor', { floor, area: A(found.area), pieces })]
  for (const piece of found.pieces) {
    const rooms = joined(piece.rooms.map((id) => name(id)), 'join.comma', 'join.and')
    if (piece.rooms.length === 0) lines.push(said('walkable.piece.doorway', { area: A(piece.area) }))
    else if (piece.holes.length === 0) lines.push(said('walkable.piece', { area: A(piece.area), rooms }))
    else lines.push(said('walkable.piece.holes', { area: A(piece.area), rooms, holes: piece.holes.length }))
  }
  const parts = [...found.takenOff.items, ...found.takenOff.columns]
  if (parts.length > 0) lines.push(said('walkable.taken', { area: A(found.takenOff.area), parts: joined(parts.map((id) => name(id)), 'join.comma', 'join.and') }))
  lines.push(found.joins.length === 0 ? said('walkable.joined.none') : said('walkable.joined', { joins: joined(found.joins.map((id) => name(id)), 'join.comma', 'join.and') }))
  if (found.roomsLeftOut.length > 0) lines.push(said('walkable.leftOut', { rooms: joined(found.roomsLeftOut.map((id) => name(id)), 'join.comma', 'join.and') }))
  return lines
}

/** The walkable floor's lines and data: every floor, or the one `floor` names (an id). */
export function walkableAnswer(plan: FloorPlan, display: Display, floor?: string): { lines: string[]; data: Record<string, unknown> } {
  const A = (v: number): string => areaText(v, display)
  const floors = planFloors(plan).filter((f) => floor === undefined || f.id === floor)
  const found = floors.map((f) => ({ floor: f, walkable: walkableFloor(plan, f.id) }))
  const lines: Said[] = [said('walkable.heading')]
  for (const { floor: f, walkable } of found) lines.push(...floorLines(walkable, f.name || f.id, A))
  if (found.some(({ walkable }) => walkable.pieces.length > 0)) lines.push(said('walkable.polygons'))
  return {
    lines: lines.map((line) => english(line)),
    data: {
      floors: found.map(({ floor: f, walkable }) => ({
        floor: f.id,
        area: mm(walkable.area),
        pieces: walkable.pieces.map((piece) => ({
          area: mm(piece.area),
          rooms: piece.rooms,
          outline: piece.outline.map(point),
          holes: piece.holes.map((hole) => hole.map(point)),
        })),
        joins: walkable.joins,
        takenOff: { items: walkable.takenOff.items, columns: walkable.takenOff.columns, area: mm(walkable.takenOff.area) },
        roomsLeftOut: walkable.roomsLeftOut,
        failed: walkable.failed,
      })),
      units: 'm',
    },
  }
}

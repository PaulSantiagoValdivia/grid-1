/**
 * ARE-114: `grid_measure what=volume`, the air inside each room and each floor worded: each room's
 * floor, its clear height and its volume, the solid under a raised floor and a lowered ceiling's
 * share said beside it, each floor's sum and the building's, and the rooms in no figure.
 *
 * Nothing is worked out here: the figures are the core's `planVolumes`. The rule is stated in the
 * four parts an area measure states (`MeasureRule`): its name, what it measures, what it does not
 * take off and what the plan cannot say; `docs/areas.md` holds the same row.
 */
import { planVolumes, tolerance, type FloorPlan, type FloorVolume, type RoomVolume, type VolumeLeftOut } from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type Said } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { areaText, lengthText } from './units'
import { volumeText } from './work'

/** The volume's rule, in the four parts an area measure's rule has. */
export const VOLUME_MEASURE = {
  measure: 'volume',
  name: english(said('volume.rule.name')),
  measures: english(said('volume.rule.measures')),
  notTakenOff: english(said('volume.rule.notTakenOff')),
  cannotSay: english(said('volume.rule.cannotSay')),
} as const

export const VOLUME_RULE = `${VOLUME_MEASURE.name}: ${VOLUME_MEASURE.measures} ${VOLUME_MEASURE.notTakenOff} ${VOLUME_MEASURE.cannotSay}`

/** A room asked for that is in no volume figure: outdoor space, a void, a zone or a room that cannot be drawn. */
export class RoomWithoutVolume extends Error {
  constructor(left: VolumeLeftOut) {
    super(english(said('volume.notMeasured', { room: name(left.name), why: said(`volume.why.${left.why}`) })))
  }
}

/** What `what=volume` is asked: one room, or one floor, by id. */
export interface VolumeAsk {
  readonly room?: string
  readonly floor?: string
}

const settle = (value: number): number => Number(value.toPrecision(12))
const round = (value: number): number => Math.round(settle(value * 1000)) / 1000 + 0

function roomLines(room: RoomVolume, display: Display, nameOf: (id: string) => string): string {
  const L = (v: number): string => lengthText(v, display)
  const A = (v: number): string => areaText(v, display)
  const V = (v: number): string => volumeText(v, display)
  const flat = Math.abs(room.highest - room.lowest) <= tolerance('lengthEqual')
  const first: Said = flat
    ? said('volume.room', { room: name(room.name), area: A(room.area), height: L(room.highest), volume: V(room.volume) })
    : said(room.underRoof ? 'volume.room.sloped' : 'volume.room.varied', { room: name(room.name), area: A(room.area), low: L(room.lowest), high: L(room.highest), volume: V(room.volume) })
  const more: Said[] = []
  if (room.raised > 0) more.push(said('volume.room.raised', { raised: L(room.raised), solid: V(room.solid) }))
  if (room.lowered > 0) more.push(said('volume.room.lowered', { lowered: V(room.lowered) }))
  if (room.inside !== null) more.push(said('volume.room.inside', { host: name(nameOf(room.inside)) }))
  return [english(first), ...more.map((s) => english(s))].join(' ')
}

const roomData = (room: RoomVolume): Record<string, unknown> => ({
  room: room.room,
  name: room.name,
  floor: room.floor,
  area: round(room.area),
  lowest: round(room.lowest),
  highest: round(room.highest),
  volume: round(room.volume),
  raised: round(room.raised),
  solid: round(room.solid),
  loweredOff: round(room.lowered),
  underRoof: room.underRoof,
  inside: room.inside,
})

const floorData = (floor: FloorVolume, rooms: readonly RoomVolume[]): Record<string, unknown> => ({
  floor: floor.floor,
  name: floor.name,
  area: round(floor.area),
  volume: round(floor.volume),
  solids: round(floor.solids),
  rooms: rooms.map(roomData),
})

/** The volumes' lines and data. Throws `RoomWithoutVolume` for a room asked for that is in no figure. */
export function volumeAnswer(plan: FloorPlan, display: Display, ask: VolumeAsk = {}): { lines: string[]; data: Record<string, unknown> } {
  const A = (v: number): string => areaText(v, display)
  const V = (v: number): string => volumeText(v, display)
  const measured = planVolumes(plan)
  const names = new Map(plan.rooms.map((r) => [r.id, r.name.trim() === '' ? r.id : r.name] as const))
  const nameOf = (id: string): string => names.get(id) ?? id
  if (ask.room !== undefined) {
    const left = measured.left.find((l) => l.room === ask.room)
    if (left !== undefined) throw new RoomWithoutVolume(left)
  }
  const floors = measured.floors
    .filter((f) => ask.floor === undefined || f.floor === ask.floor)
    .map((f) => ({ floor: f, rooms: f.rooms.filter((r) => ask.room === undefined || r.room === ask.room) }))
    .filter((f) => f.rooms.length > 0)
  const lines: string[] = []
  if (floors.length === 0) lines.push(english(said('volume.none')))
  else {
    lines.push(english(said('volume.heading')))
    for (const { floor, rooms } of floors) {
      if (ask.room === undefined) {
        const words = floor.solids > 0
          ? said('volume.floor.solids', { floor: name(floor.name), volume: V(floor.volume), area: A(floor.area), solids: V(floor.solids) })
          : said('volume.floor', { floor: name(floor.name), volume: V(floor.volume), area: A(floor.area) })
        lines.push(english(words))
      }
      for (const room of rooms) lines.push(roomLines(room, display, nameOf))
    }
    if (ask.room === undefined && ask.floor === undefined && measured.floors.length > 1) {
      lines.push(english(measured.solids > 0
        ? said('volume.total.solids', { volume: V(measured.volume), area: A(measured.area), solids: V(measured.solids) })
        : said('volume.total', { volume: V(measured.volume), area: A(measured.area) })))
    }
  }
  const left = ask.room !== undefined ? [] : measured.left.filter((l) => ask.floor === undefined || l.floor === ask.floor)
  if (left.length > 0) {
    lines.push(english(said('volume.left', { rooms: joined(left.map((l) => said('volume.left.room', { room: name(l.name), why: said(`volume.why.${l.why}`) })), 'join.semicolon') })))
  }
  return {
    lines,
    data: {
      measure: VOLUME_MEASURE,
      floors: floors.map(({ floor, rooms }) => floorData(floor, rooms)),
      ...(ask.room === undefined && ask.floor === undefined ? { area: round(measured.area), volume: round(measured.volume), solids: round(measured.solids) } : {}),
      left: left.map((l) => ({ room: l.room, name: l.name, floor: l.floor, why: l.why })),
    },
  }
}

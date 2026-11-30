/**
 * ARE-89: `grid_measure what=lanes`, the site's vehicle lanes worded: each lane's length along its
 * centre line, its width and area, its direction, and how many vehicles of a length it holds nose
 * to tail with a gap between them; the lanes in all; the markings' lengths; and, with `from` and
 * `to`, the way driven from one lane to another along the lanes.
 *
 * Nothing is worked out here: the figures are the core's `laneMeasures` and `laneRoute`. A vehicle
 * length or gap that is Grid's own is said so wherever it is used.
 */
import { laneMeasures, laneRoute, type FloorPlan, type LaneAsk, type LaneFigure, type LaneRoute } from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type Said } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { areaText, lengthText } from './units'

export const LANES_RULE = english(said('lanes.rule'))

/** What `what=lanes` is asked: the vehicle and gap, and a way from one lane to another. */
export interface LanesAsk extends LaneAsk {
  readonly from?: string
  readonly to?: string
}

/** A lane named in `from` or `to` that is not one of the site's lanes. */
export class LaneNotFound extends Error {
  constructor(
    readonly id: string,
    readonly lanes: readonly string[],
  ) {
    super(english(lanes.length === 0 ? said('lanes.unknown.none', { id: name(id) }) : said('lanes.unknown', { id: name(id), lanes: joined(lanes.map((l) => name(l)), 'join.comma') })))
  }
}

const roundData = (v: number): number => Math.round(v * 1000) / 1000

function laneLine(lane: LaneFigure, L: (v: number) => string, A: (v: number) => string): Said {
  const direction = lane.direction === 'one-way' ? said('lanes.direction.oneWay') : lane.directionStated ? said('lanes.direction.twoWay') : said('lanes.direction.unstated')
  const vehicle = said(`lanes.from.${lane.vehicleFrom}`, { length: L(lane.vehicle) })
  const gap = said(`lanes.from.${lane.gapFrom}`, { length: L(lane.gap) })
  return lane.holds === 0
    ? said('lanes.lane.none', { lane: name(lane.label === lane.id ? lane.id : `${lane.label} (${lane.id})`), length: L(lane.length), width: L(lane.width), area: A(lane.area), direction, vehicle })
    : said('lanes.lane', { lane: name(lane.label === lane.id ? lane.id : `${lane.label} (${lane.id})`), length: L(lane.length), width: L(lane.width), area: A(lane.area), direction, holds: lane.holds, vehicle, gap, queue: L(lane.queue), spare: L(lane.spare) })
}

function routeLine(route: LaneRoute, L: (v: number) => string): Said {
  if (!route.found) return said('lanes.route.none', { from: name(route.from), to: name(route.to) })
  return said('lanes.route', { from: name(route.from), to: name(route.to), length: L(route.length!), lanes: joined(route.lanes.map((l) => name(l)), 'join.comma') })
}

/** The lanes' lines and data. Throws `LaneNotFound` for a `from` or `to` that is no lane. */
export function lanesAnswer(plan: Pick<FloorPlan, 'site'>, display: Display, ask: LanesAsk = {}): { lines: string[]; data: Record<string, unknown> } {
  const L = (v: number): string => lengthText(v, display)
  const A = (v: number): string => areaText(v, display)
  const measured = laneMeasures(plan, ask)
  const ids = measured.lanes.map((l) => l.id)
  for (const id of [ask.from, ask.to]) if (id !== undefined && !ids.includes(id)) throw new LaneNotFound(id, ids)
  const route = ask.from !== undefined && ask.to !== undefined ? laneRoute(plan, ask.from, ask.to) : null
  const lines: Said[] = []
  if (measured.lanes.length === 0) lines.push(said('lanes.none'))
  else {
    lines.push(said('lanes.heading'))
    for (const lane of measured.lanes) lines.push(laneLine(lane, L, A))
    lines.push(said('lanes.total', { count: measured.lanes.length, length: L(measured.length), holds: measured.holds }))
  }
  if (measured.markings.length > 0) lines.push(said('lanes.markings', { markings: joined(measured.markings.map((m) => said('lanes.marking', { marking: name(m.label === m.id ? m.id : `${m.label} (${m.id})`), length: L(m.length) })), 'join.comma') }))
  if (route !== null) lines.push(routeLine(route, L))
  return {
    lines: lines.map((line) => english(line)),
    data: {
      lanes: measured.lanes.map((lane) => ({
        id: lane.id,
        label: lane.label,
        direction: lane.direction,
        directionStated: lane.directionStated,
        length: roundData(lane.length),
        width: roundData(lane.width),
        area: roundData(lane.area),
        vehicle: lane.vehicle,
        vehicleFrom: lane.vehicleFrom,
        gap: lane.gap,
        gapFrom: lane.gapFrom,
        holds: lane.holds,
        queue: roundData(lane.queue),
        spare: roundData(lane.spare),
      })),
      length: roundData(measured.length),
      holds: measured.holds,
      markings: measured.markings.map((m) => ({ ...m, length: roundData(m.length) })),
      ...(route === null ? {} : { route: { ...route, length: route.length === null ? null : roundData(route.length) } }),
    },
  }
}

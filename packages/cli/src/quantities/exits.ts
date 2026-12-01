/**
 * ARE-113: `grid_measure what=exits`, the ways out of an assembly building or a large hall and the
 * walk to them, as measured facts.
 *
 * A subject is a floor of a building the plan states as an assembly building, or a hall: a room
 * used as assembly that reaches Grid's own area or seat figure (`largeHallArea`, `largeHallSeats`,
 * in the tolerances table). A room the call names is measured whatever its use or size. For each
 * subject it counts the distinct doors out reached from it (`everyWay`: over the floor and down any
 * stairs) and walks from its farthest point (`farthestPoint`, `farthestOnFloor`) by each way.
 * A subject with one way out says so and asks for a check; Grid names no number of ways out a
 * building needs and applies no rule.
 *
 * Pure: a survey in, lines and data out.
 */
import { floorBuilding, limit, outdoorIds } from '@ongrid/floorplan/geometry'
import { english, joined, name, num, said, type Said } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { farthestOnFloor, farthestPoint, type Farthest } from './farthest'
import { everyWay, type Route } from './measure'
import { planSeating } from './seats'
import { roomCalled, type Survey, type SurveyRoom } from './survey'
import { areaText, lengthText } from './units'

export const EXITS_RULE = english(said('exits.rule', { area: num(String(limit('largeHallArea'))), seats: num(String(limit('largeHallSeats'))) }))

/** What a subject is: a large hall, a floor of an assembly building, or a room the call named. */
export type ExitsKind = 'hall' | 'floor' | 'named'

interface Way {
  readonly via: string
  readonly type: string
}

interface Subject {
  readonly kind: ExitsKind
  readonly id: string
  readonly label: string
  readonly floor: string
  readonly area: number | null
  readonly seats: number | null
  readonly ways: readonly Way[]
  readonly farthest: Farthest | null
  readonly unmeasured: number
}

const roundData = (v: number): number => Math.round(v * 1000) / 1000
const lastStep = (route: Route): Way => ({ via: route.steps.at(-1)!.via, type: route.steps.at(-1)!.type })

/** The doors out reached from a room, nearest first. */
function waysFrom(survey: Survey, room: string): Way[] {
  return everyWay(survey, room, 'outside').map(lastStep)
}

/** The walk from a farthest point by each way: the nearest, then the others. */
function walksOf(route: Route): { via: string; type: string; length: number | null }[] {
  const first = { ...lastStep(route), length: route.length }
  return [first, ...(route.otherExits ?? []).map((e) => ({ via: e.via, type: e.type, length: e.length }))]
}

function hallSubject(survey: Survey, room: SurveyRoom, kind: ExitsKind, area: number, seats: number): Subject {
  const farthest = farthestPoint(survey, room.facts.id, 'outside')
  return { kind, id: room.facts.id, label: roomCalled(room.facts), floor: room.facts.floor, area, seats, ways: waysFrom(survey, room.facts.id), farthest, unmeasured: 0 }
}

function floorSubject(survey: Survey, floor: string): Subject | null {
  const outdoor = outdoorIds(survey.plan)
  const rooms = survey.rooms.filter((r) => r.facts.floor === floor && r.polygon.length >= 3 && r.facts.zoneOf === undefined && !outdoor.has(r.facts.id))
  if (rooms.length === 0) return null
  const ways = new Map<string, Way>()
  for (const room of rooms) for (const way of waysFrom(survey, room.facts.id)) if (!ways.has(way.via)) ways.set(way.via, way)
  const found = farthestOnFloor(survey, floor, 'outside')
  const named = survey.facts.floors.find((f) => f.id === floor)?.name
  return { kind: 'floor', id: floor, label: named ?? floor, floor, area: null, seats: null, ways: [...ways.values()], farthest: found.rooms[0] ?? null, unmeasured: found.unreached.length }
}

/** The subjects: the named room alone, else every assembly floor and every large hall. */
function subjectsOf(survey: Survey, only: string | undefined): Subject[] {
  const seating = planSeating(survey)
  const seatsOf = (id: string): number => seating.rooms.get(id)?.seats ?? 0
  const measurable = (room: SurveyRoom): boolean => room.polygon.length >= 3 && room.facts.zoneOf === undefined
  if (only !== undefined) {
    const room = survey.byId.get(only)
    if (room === undefined || !measurable(room)) return []
    return [hallSubject(survey, room, 'named', room.facts.shape?.area ?? 0, seatsOf(only))]
  }
  const found: Subject[] = []
  for (const floor of survey.facts.floors) {
    if (floorBuilding(survey.plan, floor.id) !== 'assembly') continue
    const subject = floorSubject(survey, floor.id)
    if (subject !== null) found.push(subject)
  }
  for (const room of survey.rooms) {
    if (room.facts.use !== 'assembly' || !measurable(room)) continue
    const area = room.facts.shape?.area ?? 0
    const seats = seatsOf(room.facts.id)
    if (area >= limit('largeHallArea') || seats >= limit('largeHallSeats')) found.push(hallSubject(survey, room, 'hall', area, seats))
  }
  return found
}

function subjectLine(subject: Subject, display: Display): Said {
  const ways = joined(subject.ways.map((w) => said('exits.way', { type: w.type, via: name(w.via) })), 'join.comma')
  const count = subject.ways.length
  const key = (kind: ExitsKind): 'exits.hall' | 'exits.floor' | 'exits.named' => `exits.${kind}`
  const values = { label: name(subject.label), floor: name(subject.floor), area: areaText(subject.area ?? 0, display), seats: subject.seats ?? 0, count }
  return count === 0 ? said(`${key(subject.kind)}.none`, values) : said(key(subject.kind), { ...values, ways })
}

/** The measure's lines and data: one block per subject. */
export function exitsAnswer(survey: Survey, display: Display, only?: string): { lines: string[]; data: Record<string, unknown> } {
  const L = (v: number): string => lengthText(v, display)
  const subjects = subjectsOf(survey, only)
  const lines: Said[] = []
  const figures = { largeHallArea: limit('largeHallArea'), largeHallSeats: limit('largeHallSeats') }
  if (subjects.length === 0) lines.push(said('exits.none', { area: num(String(figures.largeHallArea)), seats: num(String(figures.largeHallSeats)) }))
  for (const subject of subjects) {
    lines.push(subjectLine(subject, display))
    if (subject.farthest !== null) {
      const walks = walksOf(subject.farthest.route)
      lines.push(said('exits.walk', {
        length: L(subject.farthest.route.length!),
        room: name(roomCalled(survey.byId.get(subject.farthest.room)!.facts)),
        x: num(String(roundData(subject.farthest.point.x))),
        y: num(String(roundData(subject.farthest.point.y))),
        walks: joined(walks.map((w) => said(w.length === null ? 'exits.walk.way.unmeasured' : 'exits.walk.way', { via: name(w.via), ...(w.length === null ? {} : { length: L(w.length) }) })), 'join.comma'),
      }))
    } else if (subject.ways.length > 0) lines.push(said('exits.walk.none'))
    if (subject.unmeasured > 0) lines.push(said('exits.unmeasured', { count: subject.unmeasured }))
    if (subject.ways.length === 1) lines.push(said('exits.one'))
  }
  return {
    lines: lines.map((line) => english(line)),
    data: {
      figures,
      subjects: subjects.map((s) => ({
        kind: s.kind,
        id: s.id,
        name: s.label,
        floor: s.floor,
        ...(s.area === null ? {} : { area: roundData(s.area) }),
        ...(s.seats === null ? {} : { seats: s.seats }),
        waysOut: s.ways.length,
        ways: s.ways,
        oneWayOut: s.ways.length === 1,
        farthest: s.farthest === null ? null : { room: s.farthest.room, point: { x: roundData(s.farthest.point.x), y: roundData(s.farthest.point.y) }, length: roundData(s.farthest.route.length!), walks: walksOf(s.farthest.route).map((w) => ({ ...w, length: w.length === null ? null : roundData(w.length) })) },
        unmeasured: s.unmeasured,
      })),
    },
  }
}

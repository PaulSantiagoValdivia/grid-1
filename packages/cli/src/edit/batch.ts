/**
 * One change over many parts (CMD-91): the rooms or openings picked by id or as `grid_find` picks
 * them, each given the same change in turn, so "make the twelve booths 3 x 4 and number them 101
 * on" or "every gate door is 1.2 m" is one call, written once, checked once and undone once.
 *
 * Each room's or opening's change is the edit that changes one (`mergeRooms`, `splitRoom`,
 * `moveRoomSide`, `renameRoom`, `changeOpening`), worked out on the plan as the step before left
 * it (`planAfter`), and the steps are made one patch by `thenPatch` (CMD-69). The rooms change in
 * this order: their walls first (one of merge, split or a side moved), then their use and name,
 * then their numbers. A step refused refuses the whole call, naming the room, with nothing written.
 *
 * Pure: a survey in, a patch out.
 */
import { compareIds, dot, planFloors, roomNumbers, shownRoomNumber, tolerance, type Vec2 } from '@ongrid/floorplan/geometry'
import { english, joined, name as sayName, said, type MessageKey, type Values } from '@ongrid/floorplan/messages'
import { textProblem } from '@ongrid/floorplan/types/floorplan'
import { likelyId } from '@ongrid/floorplan/types/nearest'
import { askPlan, QueryRefused, select, type Part, type PartKind } from '../quantities/query'
import { surveyPlan, type Survey } from '../quantities/survey'
import { planAfter } from './after'
import { changeOpening, emptyPatch, moveRoomSide, type Direction, type OpeningChangeRequest, type Patch, type RoomChange } from './edits'
import { freshId, mergeRooms, usedIds } from './merge'
import { EditRefused } from './refused'
import { renameRoom, type UseOrNone } from './rename'
import { thenPatch } from './sequence'
import { roomSide } from './sideNames'
import { splitRoom } from './split'

/** The orders rooms are taken in: as found (the plan's order), or across the plan by their middles. */
export const BATCH_ORDERS = ['found', 'west-east', 'east-west', 'south-north', 'north-south'] as const
export type BatchOrder = (typeof BATCH_ORDERS)[number]

/** The parts picked as `grid_find` picks them: by id, on a floor, meeting every condition. */
export interface Picked {
  readonly ids?: readonly string[]
  readonly floor?: string
  readonly where?: readonly string[]
}

export interface RoomsBatchRequest extends Picked {
  readonly order?: BatchOrder
  /** Knock every room picked into the first, in order. */
  readonly merge?: boolean
  /** Split each room picked: the new room takes `side`, `size` metres inside from it. */
  readonly split?: { readonly side: Direction; readonly size: number; readonly name?: string; readonly use?: string }
  /** Move one side of each room picked by `by` metres, out (more) or in (less). */
  readonly side?: string
  readonly by?: number
  /** Each room's new use and name; `#` in the name is the room's place in the order, from 1. */
  readonly use?: UseOrNone
  readonly name?: string
  /** The first room's number; the next rooms' count up in its last digits by `numberStep`. */
  readonly numberFrom?: string
  readonly numberStep?: number
}

const refuse = (key: MessageKey, values?: Values): never => {
  throw new EditRefused(english(said(key, values)))
}

/** The ids named, checked against the parts of the kinds asked, with the nearest id when one is not there. */
function picked(survey: Survey, kinds: readonly PartKind[], request: Picked, noneKey: MessageKey, unknownKey: MessageKey): Part[] {
  const asked = askPlan(survey)
  const ids = request.ids ?? []
  const of = asked.parts.filter((part) => kinds.includes(part.kind))
  for (const id of ids) {
    if (of.some((part) => part.id === id)) continue
    const meant = likelyId(id, of.map((part) => part.id))
    refuse(unknownKey, { part: sayName(id), meant: meant === null ? '' : said('edit.facts.meant', { part: sayName(meant) }) })
  }
  let found: Part[]
  try {
    found = select(asked, { kinds, ...(request.floor === undefined ? {} : { floor: request.floor }), ...(request.where === undefined ? {} : { where: request.where }) })
  } catch (error) {
    if (error instanceof QueryRefused) throw new EditRefused(error.message)
    throw error
  }
  // Named by id, they keep the order they were named in; picked, the plan's.
  const parts = ids.length === 0 ? found : ids.map((id) => found.find((part) => part.id === id)).filter((part): part is Part => part !== undefined)
  if (parts.length === 0) refuse(noneKey)
  return parts
}

/** The middle of a room's inside outline, to order rooms across the plan by. */
function middleOf(survey: Survey, id: string): Vec2 {
  const polygon = survey.byId.get(id)?.polygon ?? []
  if (polygon.length === 0) return { x: 0, y: 0 }
  return { x: polygon.reduce((s, p) => s + p.x, 0) / polygon.length, y: polygon.reduce((s, p) => s + p.y, 0) / polygon.length }
}

/** The rooms in the order asked: floor by floor, then across each floor (a row first, then the next). */
function inOrder(survey: Survey, parts: readonly Part[], order: BatchOrder): Part[] {
  if (order === 'found') return [...parts]
  const floors = new Map(planFloors(survey.plan).map((floor, i) => [floor.id, i] as const))
  const along: Record<Exclude<BatchOrder, 'found'>, (v: Vec2) => [number, number]> = {
    'west-east': (v) => [v.x, -v.y],
    'east-west': (v) => [-v.x, -v.y],
    'south-north': (v) => [v.y, v.x],
    'north-south': (v) => [-v.y, v.x],
  }
  const key = new Map(parts.map((part) => [part.id, along[order](middleOf(survey, part.id))] as const))
  const ROUND = 1000 // to the millimetre, so rooms in one row sort by the second key
  return [...parts].sort((a, b) => {
    const floor = (floors.get(a.floor) ?? 0) - (floors.get(b.floor) ?? 0)
    if (floor !== 0) return floor
    const [a1, a2] = key.get(a.id)!.map((n) => Math.round(n * ROUND))
    const [b1, b2] = key.get(b.id)!.map((n) => Math.round(n * ROUND))
    return a1! - b1! || a2! - b2! || compareIds(a.id, b.id)
  })
}

/** The number `k` steps after `from`: its last run of digits counted up, kept as wide as it was. */
export function numberAfter(from: string, k: number, step: number): string | null {
  const digits = /^(.*?)(\d+)(\D*)$/.exec(from)
  if (digits === null) return null
  const n = Number(digits[2]) + k * step
  if (!Number.isSafeInteger(n) || n < 0) return null
  return `${digits[1]}${String(n).padStart(digits[2]!.length, '0')}${digits[3]}`
}

/** A batch's steps, each worked out on the plan as the steps before leave it. */
class Steps {
  patch: Patch = emptyPatch([])
  now: Survey
  constructor(private readonly survey: Survey) {
    this.now = survey
  }

  /** One step, on one part: a refusal names the part and refuses the whole call. */
  run(part: string, make: (on: Survey) => Patch): void {
    let next: Patch
    try {
      next = make(this.now)
    } catch (error) {
      if (error instanceof EditRefused) refuse('edit.batch.step', { part: sayName(part), problem: error.message })
      throw error
    }
    try {
      this.patch = thenPatch(this.patch, next)
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('thenPatch')) refuse('edit.batch.oneAtATime', { part: sayName(part) })
      throw error
    }
    this.now = surveyPlan(planAfter(this.survey.plan, this.patch))
  }
}

/** Where a room's side lies, across its way out, on a survey. */
function sideAt(survey: Survey, room: string, side: string): number {
  const found = roomSide(survey, room, side)
  const edge = found.edges[0]!
  return dot(edge.from, found.out)
}

/** The rooms picked, each changed as asked, in one patch. */
export function changeRooms(survey: Survey, request: RoomsBatchRequest): Patch {
  const shapes = [request.merge === true, request.split !== undefined, request.side !== undefined].filter(Boolean).length
  if (shapes > 1) refuse('edit.batch.oneShape')
  if (shapes === 0 && request.use === undefined && request.name === undefined && request.numberFrom === undefined) refuse('edit.batch.nothing')
  if ((request.side === undefined) !== (request.by === undefined)) refuse('edit.batch.sideBy')
  if (request.ids === undefined && request.floor === undefined && request.where === undefined) refuse('edit.batch.noRooms')
  const parts = inOrder(survey, picked(survey, ['room'], request, 'edit.batch.noneMet', 'edit.batch.unknownRoom'), request.order ?? 'found')
  const zone = parts.find((part) => part.zoneOf !== undefined)
  if (zone !== undefined && (shapes > 0 || request.numberFrom !== undefined)) refuse('edit.batch.zone', { room: sayName(zone.id), of: sayName(zone.zoneOf!) })
  const steps = new Steps(survey)
  let rooms = parts.map((part) => part.id)

  // The walls: the rooms knocked into the first, split, or a side of each moved.
  if (request.merge === true) {
    if (rooms.length < 2) refuse('edit.batch.mergeOne', { count: rooms.length })
    const [into, ...rest] = rooms as [string, ...string[]]
    let left = [...rest]
    let problem = ''
    while (left.length > 0) {
      const next = left.find((other) => {
        try {
          const kept = steps.now.plan.rooms.find((r) => r.id === into)!
          const use = request.use === undefined || request.use === 'none' ? kept.use : request.use
          steps.run(other, (on) => mergeRooms(on, into, other, { name: kept.name, ...(use === undefined ? {} : { use }) }))
          return true
        } catch (error) {
          if (!(error instanceof EditRefused)) throw error
          problem = error.message
          return false
        }
      })
      if (next === undefined) refuse('edit.batch.mergeApart', { rooms: joined(left.map((id) => sayName(id)), 'join.comma', 'join.and'), room: sayName(into), problem })
      left = left.filter((id) => id !== next)
    }
    rooms = [into]
  } else if (request.split !== undefined) {
    const split = request.split
    rooms.forEach((id, i) => {
      steps.run(id, (on) => {
        const room = on.plan.rooms.find((r) => r.id === id)!
        const newId = freshId(usedIds(on), `${id}-2`)
        const newName = (split.name ?? `${room.name} 2`).replaceAll('#', String(i + 1))
        return splitRoom(on, id, { side: split.side, size: split.size, newRoom: { id: newId, name: newName, ...(split.use === undefined ? {} : { use: split.use }) } })
      })
    })
  } else if (request.side !== undefined) {
    const side = request.side
    const by = request.by!
    for (const id of rooms) {
      // A wall a row of rooms shares moves once: a room whose side an earlier room's move took along moves only what is left.
      const was = sideAt(survey, id, side)
      const moved = sideAt(steps.now, id, side) - was
      const left = by - moved
      if (Math.abs(left) < tolerance('noLength')) continue
      steps.run(id, (on) => moveRoomSide(on, id, side, left))
    }
  }

  // Their use and name.
  if (request.use !== undefined || request.name !== undefined) {
    rooms.forEach((id, i) => {
      const room = steps.now.plan.rooms.find((r) => r.id === id)!
      const name = request.name?.replaceAll('#', String(i + 1))
      const use = request.merge === true ? undefined : request.use
      if ((name === undefined || name === room.name) && (use === undefined || use === (room.use ?? 'none'))) return
      steps.run(id, (on) => renameRoom(on, id, { ...(name === undefined ? {} : { name }), ...(use === undefined ? {} : { use }) }))
    })
  }

  // Their numbers, in turn.
  const numbers: { room: string; number: string }[] = []
  if (request.numberFrom !== undefined) {
    const from = request.numberFrom.trim()
    const step = request.numberStep ?? 1
    const problem = textProblem(from, 'id')
    if (problem !== null) refuse('edit.facts.numberText', { problem })
    rooms.forEach((room, k) => {
      const number = numberAfter(from, k, step)
      if (number === null) refuse('edit.batch.numberDigits', { number: sayName(from) })
      numbers.push({ room, number: number! })
    })
    const ours = new Set(rooms)
    const shown = roomNumbers(steps.now.plan).filter((n) => !ours.has(n.id))
    for (const { number } of numbers) {
      const taken = shown.find((n) => shownRoomNumber(n) === number)
      if (taken !== undefined) refuse('edit.facts.numberTaken', { number: sayName(number), room: sayName(taken.id) })
    }
    const change = new Map<string, RoomChange>(numbers.map(({ room, number }) => [room, { number }] as const))
    const first = numbers[0]!
    const last = numbers[numbers.length - 1]!
    steps.run(first.room, () => ({ ...emptyPatch([english(said('edit.batch.numbered', { count: numbers.length, first: sayName(first.number), last: sayName(last.number) }))]), rooms: change }))
  }

  const changed = steps.patch
  const lead = english(said('edit.batch.rooms', { count: parts.length, rooms: joined(parts.slice(0, 12).map((part) => sayName(part.id)), 'join.comma', 'join.and'), more: parts.length > 12 ? said('edit.batch.more', { count: parts.length - 12 }) : '' }))
  return { ...changed, said: [lead, ...changed.said], extra: { ...(changed.extra ?? {}), rooms: parts.map((part) => part.id), numbers } }
}

/** The openings picked, in the order named or the plan's: one, a list, or as `grid_find` picks them. */
export function pickOpenings(survey: Survey, request: Picked): string[] {
  const ids = picked(survey, ['door', 'window', 'opening'], request, 'edit.batch.noOpening', 'edit.batch.unknownOpening').map((part) => part.id)
  // An opening of a pattern is drawn, not written: it is changed by its pattern (grid_set).
  const written = new Set(survey.plan.openings.map((o) => o.id))
  const drawn = ids.find((id) => !written.has(id))
  if (drawn !== undefined) refuse('edit.batch.patternOpening', { opening: sayName(drawn) })
  return ids
}

/** The same change to each opening, in turn, in one patch. */
export function changeOpenings(survey: Survey, ids: readonly string[], request: OpeningChangeRequest): Patch {
  if (ids.length > 1 && (request.room !== undefined || request.side !== undefined)) refuse('edit.batch.moveOne', { count: ids.length })
  const steps = new Steps(survey)
  for (const id of ids) steps.run(id, (on) => changeOpening(on, id, request))
  const lead = english(said('edit.batch.openings', { count: ids.length, openings: joined(ids.slice(0, 12).map((id) => sayName(id)), 'join.comma', 'join.and'), more: ids.length > 12 ? said('edit.batch.more', { count: ids.length - 12 }) : '' }))
  return { ...steps.patch, said: [lead, ...steps.patch.said], extra: { ...(steps.patch.extra ?? {}), openings: [...ids] } }
}

/**
 * CMD-101: each figure of a pack set against the parts it is about, by the measures Grid already
 * has, so a pack's figure and every other answer read the same number: a doorway's clear width
 * (CNT-13's, as CNT-17's access numbers read it, `doorClearanceOf`), the entrance and the doors out
 * (`entranceOf`, `entryWays`), a door's sill and height as the plan states them, a corridor's
 * narrowest point from end to end (`corridorNarrowestOf`), a room's turning space (`turningSpace`,
 * clear of its fixtures) and its height (`roomHeight`). A number is short of a least when it is
 * under it, and of a most when over it, by more than the joint tolerance, as the access numbers are.
 *
 * Pure: a survey and the packs in, numbers out.
 */
import { tolerance, turningSpace } from '@ongrid/floorplan/geometry'
import { corridorNarrowestOf, entranceOf } from '../quantities/access'
import { doorClearanceOf } from '../quantities/doorWidth'
import { entryWays, roomHeight, wayGraph } from '../quantities/measure'
import type { Survey, SurveyRoom } from '../quantities/survey'
import { fixturesOf } from '../quantities/use'
import { isChecked, packRuns, PACK_MEASURES, type FigurePack, type PackFigure, type PackPlace } from './pack'

/** One part a figure was set against. */
export interface FigurePart {
  readonly kind: 'opening' | 'room'
  readonly id: string
  readonly floor: string
  /** In metres. */
  readonly measured: number
  /** Under a least, or over a most. */
  readonly short: boolean
}

export interface FigureSet {
  readonly figure: PackFigure
  /** Whether a named person has checked it against its document. */
  readonly checked: boolean
  /** False for a disputed figure, which is never set against the plan. */
  readonly applied: boolean
  readonly parts: readonly FigurePart[]
  /** The parts it is about that Grid could not measure: a room with no height it can tell. */
  readonly unmeasured: readonly string[]
}

export interface PackSet {
  readonly pack: FigurePack
  readonly runs: boolean
  /** Why it did not run, when it did not. */
  readonly why: string | null
  /** The area that adopted it, as the plan's address names it, for a pack that holds only where adopted. */
  readonly area: string | null
  readonly figures: readonly FigureSet[]
}

/** The place a plan states, as a pack reads it. */
export function placeOf(survey: Survey): PackPlace {
  const site = survey.plan.site
  return { country: site?.country, address: site?.address, building: survey.plan.building }
}

const near = (): number => tolerance('joint')

function doorsOf(survey: Survey): string[] {
  const out: string[] = []
  for (const floor of survey.facts.floors) for (const opening of floor.openings) if (opening.type !== 'window') out.push(opening.id)
  return out
}

/** The doors out of the building on every floor: to outside, or into an outdoor space that leads there. */
function exitDoorsOf(survey: Survey): string[] {
  const out = new Set<string>()
  for (const floor of survey.facts.floors) for (const way of entryWays(survey, wayGraph(survey, floor.id).next)) out.add(way.via)
  return [...out]
}

/** The rooms a figure about rooms is for: its uses, else every room (for a corridor width, the corridors). Zones are part of a room; an outdoor space and a void are no room inside. */
function roomsFor(survey: Survey, figure: PackFigure): SurveyRoom[] {
  const uses: readonly string[] | null = figure.uses.length > 0 ? figure.uses : figure.measure === 'corridor_width' ? ['corridor'] : null
  return survey.rooms.filter((room) => room.polygon.length >= 3 && room.facts.zoneOf === undefined && room.facts.outdoor === undefined && room.facts.void === undefined && (uses === null || (room.facts.use !== undefined && uses.includes(room.facts.use))))
}

function setFigure(survey: Survey, figure: PackFigure): Pick<FigureSet, 'parts' | 'unmeasured'> {
  const { bound } = PACK_MEASURES[figure.measure]
  const short = (measured: number): boolean => (bound === 'least' ? measured + near() < figure.value : measured > figure.value + near())
  const parts: FigurePart[] = []
  const unmeasured: string[] = []
  const opening = (id: string, measured: number | null): void => {
    const facts = survey.facts.openings.get(id)
    if (facts === undefined || measured === null) return
    parts.push({ kind: 'opening', id, floor: facts.floor, measured, short: short(measured) })
  }
  const room = (r: SurveyRoom, measured: number | null): void => {
    if (measured === null) {
      unmeasured.push(r.facts.id)
      return
    }
    parts.push({ kind: 'room', id: r.facts.id, floor: r.facts.floor, measured, short: short(measured) })
  }
  const clear = (id: string): number | null => doorClearanceOf(survey, id)?.clear ?? null
  const stated = (id: string) => survey.plan.openings.find((o) => o.id === id)
  switch (figure.measure) {
    case 'door_clear_width':
      for (const id of doorsOf(survey)) opening(id, clear(id))
      break
    case 'entrance_door_clear_width':
      for (const id of entranceOf(survey)?.doors ?? []) opening(id, clear(id))
      break
    case 'exit_door_clear_width':
      for (const id of exitDoorsOf(survey)) opening(id, clear(id))
      break
    case 'exit_door_height':
      for (const id of exitDoorsOf(survey)) opening(id, stated(id)?.height ?? null)
      break
    case 'door_step':
      for (const id of doorsOf(survey)) opening(id, stated(id)?.sill ?? null)
      break
    case 'corridor_width':
      for (const r of roomsFor(survey, figure)) {
        const found = corridorNarrowestOf(survey, r)
        room(r, found.narrowest ?? found.widest)
      }
      break
    case 'turning_circle': {
      const { obstacles } = fixturesOf(survey)
      for (const r of roomsFor(survey, figure)) room(r, turningSpace(r.polygon, r.holes, obstacles(r.facts.floor)).diameter)
      break
    }
    case 'ceiling_height':
      for (const r of roomsFor(survey, figure)) room(r, roomHeight(survey.plan, r.facts.id).value)
      break
  }
  return { parts, unmeasured }
}

/** Every pack set against the plan: whether it runs there, and each figure against its parts. */
export function setPacks(survey: Survey, packs: readonly FigurePack[]): PackSet[] {
  const where = placeOf(survey)
  return packs.map((pack) => {
    const runs = packRuns(pack, where)
    if (!runs.runs) return { pack, runs: false, why: runs.why, area: null, figures: [] }
    const figures = pack.figures.map((figure): FigureSet => {
      const checked = !pack.sample && isChecked(figure)
      if (figure.status === 'disputed') return { figure, checked, applied: false, parts: [], unmeasured: [] }
      return { figure, checked, applied: true, ...setFigure(survey, figure) }
    })
    return { pack, runs: true, why: null, area: runs.area, figures }
  })
}

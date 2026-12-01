/**
 * ARE-100: the person's height limit (`building_height` in the brief's figures) set against every
 * building of the plan, each met or missed with its margin, measured from the datum the limit
 * states, kept apart from the site's ground:
 *
 * - `ground` (or none stated): each building's own ground, as `buildingHeight` measures it;
 * - `level`: a level the person states, m from the plan's 0 (the ground floor's floor level);
 * - `road`: the road crown, a level the person states the same way;
 * - `grade`: the average of the finished ground round each building: the ground the plan states
 *   (its level, slope, spot levels or the building's pad, `groundLevel(...).groundAt`) read along
 *   every outside face of the building's footprint (`siteMeasures`) every `gradeStep`, each length
 *   weighed alike.
 *
 * The top of a building is the core's: its ground plus its height, the top of its highest roof.
 * A datum never moves the ground, so which floor is the ground floor stays as the plan says.
 *
 * Named site datums (`site.datums`) are not on this branch's main. Once they land, a datum given
 * by name should read its level there; this module is the one place that reads a limit's datum.
 *
 * Pure: a plan and the person's figure in, rows out. The figure is the person's own, never Grid's.
 */
import {
  buildingHeight,
  buildingHeights,
  groundLevel,
  levelText,
  planBuildings,
  planFloors,
  planStoreys,
  siteMeasures,
  tolerance,
  type BuildingHeight,
  type FloorPlan,
  type Footprint,
  type PlanStoreys,
} from '@ongrid/floorplan/geometry'
import type { Display } from '@ongrid/floorplan/types/units'
import type { FigureWish, HeightDatum, HeightDatumFrom } from '../brief/brief'
import { lengthText } from './units'

/** How a building stands against the limit. */
export type HeightLimitState = 'met' | 'missed' | 'not-measured'

/** The datum one building is measured from. */
export interface HeightLimitDatum {
  readonly from: HeightDatumFrom
  /** Its level, m from the plan's 0; null when it could not be worked out (`why`). */
  readonly level: number | null
  /** What it is, in a few words, with its level. */
  readonly words: string
}

/** One building against the limit. */
export interface HeightLimitRow {
  /** The building's id; null on a plan that names none, '' for the floors in no building. */
  readonly building: string | null
  /** Its name; null on a plan that names none and for the floors in no building. */
  readonly name: string | null
  /** The floors it is, by id. */
  readonly floors: readonly string[]
  /** The level of the top of its highest roof, m from the plan's 0; null when nothing of it is drawn. */
  readonly top: number | null
  /** The floor whose roof is highest; null with `top`. */
  readonly roof: string | null
  readonly datum: HeightLimitDatum
  /** From the datum to the top, m; null when not measured. */
  readonly used: number | null
  /** The person's figure, m. */
  readonly allowed: number
  /** The limit less the height, m: room left when positive, over when negative; null when not measured. */
  readonly margin: number | null
  readonly state: HeightLimitState
  /** Why it was not measured; null when it was. */
  readonly why: string | null
}

const settle = (value: number): number => Number(value.toPrecision(12))
const round = (value: number): number => Math.round(settle(value * 1e4)) / 1e4 + 0

/** The building's own ground, in words, as the height is measured from it with no datum stated. */
function groundWords(height: BuildingHeight, L: (v: number) => string): string {
  if (height.from === 'pad') return `its own ground (pad) at ${L(height.ground)}`
  if (height.from === 'under') return `the ground under it at ${L(height.ground)}`
  if (height.from === 'site') return `the ground as site.ground states it, ${L(height.ground)}`
  return "the ground floor's floor level, since the plan states no ground level (a 'ground <m>' line in rooms text, or grid_set_site ground, states it)"
}

/**
 * The average of `at` round the footprint's outlines (every ring, a courtyard's too), each side
 * read every `gradeStep` at the middle of its piece, each length weighed alike; null with none.
 */
function averageRound(footprint: Footprint, at: (p: { x: number; y: number }) => number): number | null {
  const step = tolerance('gradeStep')
  let sum = 0
  let length = 0
  for (const ring of footprint.pieces.flat()) {
    for (let k = 0; k + 1 < ring.length; k++) {
      const [x0, y0] = ring[k]!
      const [x1, y1] = ring[k + 1]!
      const side = Math.hypot(x1 - x0, y1 - y0)
      if (!(side > 0)) continue
      const pieces = Math.max(1, Math.ceil(side / step))
      for (let i = 0; i < pieces; i++) {
        const t = (i + 0.5) / pieces
        sum += at({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t }) * (side / pieces)
      }
      length += side
    }
  }
  return length > 0 ? sum / length : null
}

interface Group {
  readonly building: string | null
  readonly name: string | null
  readonly floors: readonly string[]
  readonly height: BuildingHeight | null
}

/** The buildings measured: each the plan names and the floors in none, or the whole plan as one. */
function groupsOf(plan: FloorPlan, storeys: PlanStoreys): Group[] {
  const named = planBuildings(plan)
  const floors = planFloors(plan).map((f) => f.id)
  if (named.length === 0) return [{ building: null, name: null, floors, height: buildingHeight(plan, storeys) }]
  const groups: Group[] = buildingHeights(plan, storeys).map((b) => ({ building: b.id, name: b.name, floors: named.find((n) => n.id === b.id)?.floors ?? [], height: b.height }))
  const held = new Set(named.flatMap((b) => b.floors))
  const rest = floors.filter((id) => !held.has(id))
  const restHeight = rest.length === 0 ? null : buildingHeight(plan, storeys, new Set(rest))
  if (restHeight !== null) groups.push({ building: '', name: null, floors: rest, height: restHeight })
  return groups
}

/**
 * Each building of the plan against the person's height limit, from the datum the limit states,
 * in plan order (the floors in no building last); one row on a plan that names no building.
 */
export function heightLimitRows(plan: FloorPlan, wish: Pick<FigureWish, 'value' | 'datum'>, display: Display, storeys: PlanStoreys = planStoreys(plan)): HeightLimitRow[] {
  const L = (v: number): string => lengthText(v, display)
  const stated: HeightDatum = wish.datum ?? { from: 'ground', level: null }
  let site: ReturnType<typeof siteMeasures> | null = null
  let ground: ReturnType<typeof groundLevel> | null = null
  const grade = (group: Group): number | null => {
    site ??= siteMeasures(plan)
    ground ??= groundLevel(plan)
    const own = group.building === null ? site.footprint : (site.buildings?.find((s) => (group.building === '' ? s.rest === true : s.id === group.building && s.rest !== true))?.footprint ?? null)
    const floor = own?.floors[0] ?? group.floors[0]
    if (own === null || floor === undefined) return null
    const g = ground
    return averageRound(own, (p) => g.groundAt(floor, p))
  }
  return groupsOf(plan, storeys).map((group): HeightLimitRow => {
    const top = group.height === null ? null : group.height.ground + group.height.height
    const datum: HeightLimitDatum = (() => {
      if (stated.from === 'level') return { from: 'level', level: stated.level, words: `the level you state, ${L(stated.level ?? 0)} from the plan's 0` }
      if (stated.from === 'road') return { from: 'road', level: stated.level, words: `the road crown you state, at ${L(stated.level ?? 0)} from the plan's 0` }
      if (stated.from === 'grade') {
        const level = group.height === null ? null : grade(group)
        return { from: 'grade', level, words: level === null ? 'the average finished ground round it' : `the average finished ground round it, ${L(level)} from the plan's 0, read along its outside faces` }
      }
      return { from: 'ground', level: group.height?.ground ?? null, words: group.height === null ? 'its own ground' : groundWords(group.height, L) }
    })()
    const base = { building: group.building, name: group.name, floors: group.floors, top: top === null ? null : round(top), roof: group.height?.floor ?? null, datum: { ...datum, level: datum.level === null ? null : round(datum.level) }, allowed: wish.value }
    if (top === null) return { ...base, used: null, margin: null, state: 'not-measured', why: 'none of its floors at or above its ground floor holds an outline or walls that close one' }
    if (datum.level === null) return { ...base, used: null, margin: null, state: 'not-measured', why: 'it has no outline seen from above to read the ground round' }
    const used = round(top - datum.level)
    return { ...base, used, margin: round(wish.value - used), state: used <= wish.value ? 'met' : 'missed', why: null }
  })
}

/** Who a row is, in words: the building by name, the floors in no building, or the building. */
export function rowWho(row: Pick<HeightLimitRow, 'building' | 'name'>): string {
  if (row.building === null) return 'the building'
  if (row.building === '') return 'the floors in no building'
  return JSON.stringify(row.name ?? row.building)
}

/** The margin in words: how much room is left, or how far over. */
export function marginWords(margin: number, display: Display): string {
  if (margin === 0) return 'exactly at the limit'
  return margin > 0 ? `${lengthText(margin, display)} to spare` : `${lengthText(-margin, display)} over`
}

/** ARE-100: a limit line to draw on an elevation or a section: its level, its words and the floors it is over. */
export interface HeightLimitLine {
  /** The level the limit reaches, the datum's level plus the limit, m from the plan's 0. */
  readonly level: number
  readonly words: string
  /** The floors of the buildings it is for, by id. */
  readonly floors: readonly string[]
}

/** The datum, short, for a line's words. */
function datumShort(datum: HeightLimitDatum, display: Display): string {
  if (datum.from === 'level') return `level ${lengthText(datum.level ?? 0, display)}`
  if (datum.from === 'road') return `the road crown at ${lengthText(datum.level ?? 0, display)}`
  if (datum.from === 'grade') return `the average grade at ${lengthText(datum.level ?? 0, display)}`
  return `the ground at ${lengthText(datum.level ?? 0, display)}`
}

/**
 * The limit's lines: for each building measured, the level its limit reaches, one line for the
 * buildings whose limit reaches the same level, named with the limit and the datum.
 */
export function heightLimitLines(rows: readonly HeightLimitRow[], display: Display): HeightLimitLine[] {
  const same = tolerance('sameFloorLevel')
  const out: { level: number; datum: string; who: string[]; floors: string[] }[] = []
  for (const row of rows) {
    if (row.datum.level === null || row.top === null) continue
    const level = round(row.datum.level + row.allowed)
    const datum = datumShort(row.datum, display)
    const at = out.find((l) => Math.abs(l.level - level) <= same && l.datum === datum)
    const who = row.building === null ? [] : [row.building === '' ? 'floors in no building' : (row.name ?? row.building)]
    if (at === undefined) out.push({ level, datum, who, floors: [...row.floors] })
    else {
      at.who.push(...who)
      at.floors.push(...row.floors)
    }
  }
  return out.map((l) => ({ level: l.level, floors: l.floors, words: `Height limit ${lengthText(rows[0]!.allowed, display)} from ${l.datum}${l.who.length === 0 ? '' : `: ${l.who.join(', ')}`}` }))
}

/** ARE-100: what a drawing with the limit's lines says of them, one line; none with no line. */
export function limitDrawnText(lines: readonly HeightLimitLine[], display: Display): string[] {
  if (lines.length === 0) return []
  return [`Your height limit from the brief is drawn dashed over the buildings it is for: ${lines.map((l) => `${l.words}, at ${levelText(l.level, display)}`).join('; ')}. The figure is yours, not from any code or standard.`]
}

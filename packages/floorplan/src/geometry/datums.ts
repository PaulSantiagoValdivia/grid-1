/**
 * Named site datums (ARE-91, C7): the levels a site is designed against, in the person's own
 * figures: the street's crown, the design flood level, the finished grade, any other level they
 * work to. Each is in metres from the ground floor's finished floor, the datum every site level
 * uses; a stated reference (`site.datumReference`, "NAVD88") only says a level in the person's own
 * terms as well.
 *
 * Every floor's finished floor (`floorElevations`, so a building's pad counts) is set against
 * each datum, and a floor below the highest flood datum the person named is found. Grid supplies
 * no figure for a datum and checks nothing against a code: the levels are the person's.
 *
 * Kept apart from the ground's own levels (`ground.ts`, `groundSurface.ts`): a datum is no level
 * of the ground and shapes nothing.
 *
 * Pure: a plan in, figures out.
 */
import type { DatumKind, FloorPlan } from '../types/floorplan'
import { floorElevations } from './elevations'
import { buildingOfFloor, planBuildings } from './buildings'
import { planFloors, wholePlan } from './floors'
import { tolerance } from './tolerances'

/** A datum as Grid reads it. */
export interface PlanDatum {
  readonly id: string
  readonly kind: DatumKind
  /** Its name as the person gives it; its id when they give none. */
  readonly name: string
  /** Metres from the ground floor's finished floor (the plan's 0). */
  readonly level: number
  /** Its level in the person's own reference, when the plan states one; else null. */
  readonly inReference: number | null
}

/** The person's own reference, and the ground floor's finished floor in it. */
export interface DatumReference {
  readonly name: string
  readonly zero: number
}

/** A floor's finished floor set against one datum: `above` is negative when it is below. */
export interface FloorAgainstDatum {
  readonly datum: string
  readonly above: number
}

/** One floor's finished floor, and how far it stands from each datum. */
export interface FloorAgainstDatums {
  readonly floor: string
  readonly name: string
  readonly building: string | null
  /** Its finished floor, from the plan's 0. */
  readonly level: number
  /** In the person's reference, when the plan states one; else null. */
  readonly inReference: number | null
  readonly against: readonly FloorAgainstDatum[]
}

/** A floor below the person's flood level. */
export interface FloorBelowFlood {
  readonly floor: string
  readonly name: string
  readonly level: number
  readonly datum: PlanDatum
  /** How far below the datum its finished floor stands, in metres, more than 0. */
  readonly below: number
}

const settle = (value: number): number => Number(value.toPrecision(12)) + 0

/** The plan's own reference, or null. */
export function datumReference(plan: FloorPlan): DatumReference | null {
  const ref = wholePlan(plan).whole.site?.datumReference
  return ref === undefined || !Number.isFinite(ref.zero) ? null : { name: ref.name, zero: ref.zero }
}

/** The plan's named datums, lowest first, the first with an id winning. */
export function planDatums(plan: FloorPlan): PlanDatum[] {
  const ref = datumReference(plan)
  const seen = new Set<string>()
  const out: PlanDatum[] = []
  for (const d of wholePlan(plan).whole.site?.datums ?? []) {
    if (seen.has(d.id) || !Number.isFinite(d.level)) continue
    seen.add(d.id)
    out.push({ id: d.id, kind: d.kind, name: d.name ?? d.id, level: d.level, inReference: ref === null ? null : settle(ref.zero + d.level) })
  }
  return out.sort((a, b) => a.level - b.level)
}

/** Every floor's finished floor, lowest first, against each datum; empty when the plan names none. */
export function floorsAgainstDatums(plan: FloorPlan): FloorAgainstDatums[] {
  const datums = planDatums(plan)
  if (datums.length === 0) return []
  const { whole } = wholePlan(plan)
  const ref = datumReference(whole)
  const elevations = floorElevations(whole)
  let held: ReadonlyMap<string, string>
  try {
    held = planBuildings(whole).length === 0 ? new Map() : buildingOfFloor(whole)
  } catch {
    held = new Map()
  }
  const out: FloorAgainstDatums[] = []
  for (const floor of planFloors(whole)) {
    const level = elevations.floors.get(floor.id)?.floorLevel
    if (level === undefined || !Number.isFinite(level)) continue
    out.push({
      floor: floor.id,
      name: floor.name || floor.id,
      building: held.get(floor.id) ?? null,
      level: settle(level),
      inReference: ref === null ? null : settle(ref.zero + level),
      against: datums.map((d) => ({ datum: d.id, above: settle(level - d.level) })),
    })
  }
  return out.sort((a, b) => a.level - b.level)
}

/** The highest flood datum the person named, or null. */
export function floodDatum(plan: FloorPlan): PlanDatum | null {
  const floods = planDatums(plan).filter((d) => d.kind === 'flood')
  return floods.length === 0 ? null : floods[floods.length - 1]!
}

/** The floors whose finished floor stands below the highest flood datum by more than `datumLevel`. */
export function floorsBelowFlood(plan: FloorPlan): FloorBelowFlood[] {
  const flood = floodDatum(plan)
  if (flood === null) return []
  const near = tolerance('datumLevel')
  return floorsAgainstDatums(plan)
    .filter((f) => flood.level - f.level > near)
    .map((f) => ({ floor: f.floor, name: f.name, level: f.level, datum: flood, below: settle(flood.level - f.level) }))
}

/** The datums a facade or a section draws: none when the plan names none. */
export function facadeDatums(plan: FloorPlan): { readonly datums?: readonly PlanDatum[]; readonly datumReference?: DatumReference } {
  const datums = planDatums(plan)
  if (datums.length === 0) return {}
  const ref = datumReference(plan)
  return { datums, ...(ref === null ? {} : { datumReference: ref }) }
}

/**
 * Volumetric modules (LVL-33, C23): boxes made in a factory, each placed whole, stacked by
 * floor and counted by type. Worked out once here for every check, schedule and export.
 *
 * A module is a part of its own: never a wall, a room or a fixture. Its walls, floor and ceiling
 * are its own, so two modules side by side keep two walls, each its own, and the joint between
 * them is a gap: never one thick wall and never floor area. Its gross area is its outside
 * footprint and its net area the floor inside its own walls. It stands on its floor (C5), its
 * underside at that floor's level; a module on the floor above stands on it.
 *
 * Pure: a plan in, shapes, figures and issues out. Never throws on a plan the schema reads.
 */

import type { ModuleType, VolumetricModule } from '../types/floorplan'
import type { FloorPlan } from './plan'
import { floorOf, planFloors } from './floors'
import { intersectionArea, ringOf } from './polygons'
import { tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { distance, dot, fromTuple, sub } from './vec2'
import { areaText, metresText } from './rounding'
import { english, name, num, said, type Said } from '../messages/say'
import { withSaid } from './issueWords'
import { likelyId } from '../types/nearest'
import type { Issue } from './validate'

export type { ModuleType, VolumetricModule } from '../types/floorplan'

// ── One module ───────────────────────────────────────────────────────────────────────────────

/** A rectangle of `width` across its own x and `length` along its own y about a module's middle, turned with it, counter-clockwise. */
function box(module: Pick<VolumetricModule, 'at' | 'turn'>, u0: number, v0: number, u1: number, v1: number): Vec2[] {
  const [x, y] = module.at
  const turn = ((module.turn ?? 0) * Math.PI) / 180
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const corner = (u: number, v: number): Vec2 => ({ x: x + c * u - s * v, y: y + s * u + c * v })
  return [corner(u0, v0), corner(u1, v0), corner(u1, v1), corner(u0, v1)]
}

/** The floor a module covers, its outside faces, counter-clockwise. */
export function moduleFootprint(module: Pick<VolumetricModule, 'at' | 'turn'>, type: Pick<ModuleType, 'width' | 'length'>): Vec2[] {
  const w = type.width / 2
  const l = type.length / 2
  return box(module, -w, -l, w, l)
}

/** The floor inside a module's own walls, counter-clockwise. */
export function moduleInside(module: Pick<VolumetricModule, 'at' | 'turn'>, type: Pick<ModuleType, 'width' | 'length' | 'wallThickness'>): Vec2[] {
  const w = type.width / 2 - type.wallThickness
  const l = type.length / 2 - type.wallThickness
  return box(module, -w, -l, w, l)
}

/** One of a module's own parts: a wall, its floor or its ceiling, its outline on plan and the levels it runs between, from the module's underside. */
export interface ModulePart {
  readonly part: 'wall' | 'floor' | 'ceiling'
  /** For a wall, the side of the module it stands on, in its own frame: its `left` and `right` run along its length, its `front` and `back` across it. */
  readonly side: 'left' | 'right' | 'front' | 'back' | null
  readonly outline: readonly Vec2[]
  /** Metres above the module's underside. */
  readonly bottom: number
  readonly top: number
}

/** One of a module's parts in the module's own frame: x across its width, y along its length, from its middle. */
export interface ModuleLocalPart {
  readonly part: ModulePart['part']
  readonly side: ModulePart['side']
  /** Its corners in the module's own frame: from (`u0`, `v0`) to (`u1`, `v1`). */
  readonly u0: number
  readonly v0: number
  readonly u1: number
  readonly v1: number
  readonly bottom: number
  readonly top: number
}

/**
 * A module's six parts in its own frame: its floor, its ceiling and its four walls between them.
 * The two walls along its length run its whole length; the two across it stand between them, so
 * no two parts share any volume and their sum is the box less the room inside it.
 */
export function moduleLocalParts(type: ModuleType): ModuleLocalPart[] {
  const w = type.width / 2
  const l = type.length / 2
  const t = type.wallThickness
  const wallsFrom = type.floorThickness
  const wallsTo = type.height - type.ceilingThickness
  return [
    { part: 'floor', side: null, u0: -w, v0: -l, u1: w, v1: l, bottom: 0, top: type.floorThickness },
    { part: 'wall', side: 'left', u0: -w, v0: -l, u1: -w + t, v1: l, bottom: wallsFrom, top: wallsTo },
    { part: 'wall', side: 'right', u0: w - t, v0: -l, u1: w, v1: l, bottom: wallsFrom, top: wallsTo },
    { part: 'wall', side: 'front', u0: -w + t, v0: -l, u1: w - t, v1: -l + t, bottom: wallsFrom, top: wallsTo },
    { part: 'wall', side: 'back', u0: -w + t, v0: l - t, u1: w - t, v1: l, bottom: wallsFrom, top: wallsTo },
    { part: 'ceiling', side: null, u0: -w, v0: -l, u1: w, v1: l, bottom: wallsTo, top: type.height },
  ]
}

/** A module's six parts on the plan (`moduleLocalParts`, placed and turned with it). */
export function moduleParts(module: Pick<VolumetricModule, 'at' | 'turn'>, type: ModuleType): ModulePart[] {
  return moduleLocalParts(type).map((p) => ({ part: p.part, side: p.side, outline: box(module, p.u0, p.v0, p.u1, p.v1), bottom: p.bottom, top: p.top }))
}

/** A module type's gross area: its outside footprint, in m². */
export const moduleGrossArea = (type: Pick<ModuleType, 'width' | 'length'>): number => type.width * type.length

/** A module type's net area: the floor inside its own walls, in m². */
export const moduleNetArea = (type: Pick<ModuleType, 'width' | 'length' | 'wallThickness'>): number =>
  Math.max(0, type.width - 2 * type.wallThickness) * Math.max(0, type.length - 2 * type.wallThickness)

/** A module named in a sentence: by its label when it states one, else by its id. */
export function moduleSaid(module: Pick<VolumetricModule, 'id' | 'label'>): Said {
  return module.label === undefined || module.label.trim() === ''
    ? said('issue.part.module', { id: name(module.id) })
    : said('issue.part.module.labelled', { id: name(module.id), label: name(module.label) })
}

// ── The plan's modules ───────────────────────────────────────────────────────────────────────

/** The plan's module types by id; the first of two with one id is the one read. */
export function moduleTypes(plan: Pick<FloorPlan, 'moduleTypes'>): ReadonlyMap<string, ModuleType> {
  const out = new Map<string, ModuleType>()
  for (const type of plan.moduleTypes ?? []) if (!out.has(type.id)) out.set(type.id, type)
  return out
}

type ModuleFault = 'too-large' | 'duplicate-id' | 'unknown-floor' | 'unknown-type' | 'no-inside'

function soundNumbers(module: VolumetricModule, type: ModuleType | undefined): boolean {
  const numbers = [module.at[0], module.at[1], module.turn ?? 0, ...(type === undefined ? [] : [type.width, type.length, type.height, type.joint ?? 0])]
  return numbers.every((value) => Number.isFinite(value) && Math.abs(value) <= tolerance('largest'))
}

/** Whether a type's walls leave floor inside it, and its floor and ceiling leave height between them. */
const hasInside = (type: ModuleType): boolean =>
  type.width - 2 * type.wallThickness > tolerance('noLength') &&
  type.length - 2 * type.wallThickness > tolerance('noLength') &&
  type.height - type.floorThickness - type.ceilingThickness > tolerance('noLength')

function otherIds(plan: FloorPlan): Set<string> {
  return new Set<string>([
    ...plan.walls.map((w) => w.id),
    ...plan.rooms.map((r) => r.id),
    ...plan.openings.map((o) => o.id),
    ...(plan.items ?? []).map((i) => i.id),
    ...(plan.columns ?? []).map((c) => c.id),
    ...(plan.stairs ?? []).map((s) => s.id),
    ...(plan.bays ?? []).map((b) => b.id),
    ...(plan.ramps ?? []).map((r) => r.id),
  ])
}

function moduleFaults(plan: FloorPlan): Map<VolumetricModule, ModuleFault> {
  const modules = plan.modules ?? []
  const faults = new Map<VolumetricModule, ModuleFault>()
  if (modules.length === 0) return faults
  const types = moduleTypes(plan)
  const others = otherIds(plan)
  const counts = new Map<string, number>()
  for (const module of modules) counts.set(module.id, (counts.get(module.id) ?? 0) + 1)
  const floorIds = new Set(planFloors(plan).map((floor) => floor.id))
  for (const module of modules) {
    const type = types.get(module.type)
    if (!soundNumbers(module, type)) faults.set(module, 'too-large')
    else if ((counts.get(module.id) ?? 0) > 1 || others.has(module.id)) faults.set(module, 'duplicate-id')
    else if (!floorIds.has(floorOf(module))) faults.set(module, 'unknown-floor')
    else if (type === undefined) faults.set(module, 'unknown-type')
    else if (!hasInside(type)) faults.set(module, 'no-inside')
  }
  return faults
}

/** A module the plan can build, with its type. */
export interface PlacedModule {
  readonly module: VolumetricModule
  readonly type: ModuleType
  readonly floor: string
  readonly footprint: readonly Vec2[]
}

/** The modules that are drawn, counted and exported, each with its type: every one the checks do not leave out, in the plan's order. */
export function soundModules(plan: FloorPlan): PlacedModule[] {
  const modules = plan.modules ?? []
  if (modules.length === 0) return []
  const faults = moduleFaults(plan)
  const types = moduleTypes(plan)
  return modules
    .filter((module) => !faults.has(module))
    .map((module) => {
      const type = types.get(module.type)!
      return { module, type, floor: floorOf(module), footprint: moduleFootprint(module, type) }
    })
}

/** The ids of the modules the checks leave out of every view, count and export. */
export function leftOutModules(plan: FloorPlan): ReadonlySet<string> {
  return new Set([...moduleFaults(plan).keys()].map((module) => module.id))
}

// ── Between two modules ──────────────────────────────────────────────────────────────────────

function pointToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const ab = sub(b, a)
  const along = dot(ab, ab)
  const t = along <= tolerance('noArea') ? 0 : Math.min(1, Math.max(0, dot(sub(p, a), ab) / along))
  return distance(p, { x: a.x + ab.x * t, y: a.y + ab.y * t })
}

/** The clear gap between two outlines that do not overlap: the shortest distance from a corner of one to a side of the other. */
export function outlineGap(a: readonly Vec2[], b: readonly Vec2[]): number {
  let gap = Infinity
  for (const [from, to] of [[a, b], [b, a]] as const) {
    for (const p of from) {
      for (let i = 0; i < to.length; i++) gap = Math.min(gap, pointToSegment(p, to[i]!, to[(i + 1) % to.length]!))
    }
  }
  return gap
}

/** The joint two modules keep: the wider their types state, or null when neither states one. */
function jointBetween(a: ModuleType, b: ModuleType): number | null {
  if (a.joint === undefined && b.joint === undefined) return null
  return Math.max(a.joint ?? 0, b.joint ?? 0)
}

// ── What is worth a look ─────────────────────────────────────────────────────────────────────

const issueOf = (id: string, code: string, sentence: Said, severity: Issue['severity']): Issue =>
  withSaid({ entity: 'plan', id, code, message: english(sentence), severity }, sentence)

/**
 * The drawing's checks on the plan's modules (LVL-33). Errors leave the module out of every view,
 * count and export: a number Grid cannot build, an id another part has, a floor the plan does not
 * have, a type the plan does not hold, and a type whose walls, floor and ceiling leave no room
 * inside. Warnings keep it: two modules of one floor that overlap, and two that stand closer than
 * the joint their types state.
 */
export function moduleIssues(plan: FloorPlan): Issue[] {
  if ((plan.modules ?? []).length === 0) return []
  const issues: Issue[] = []
  const faults = moduleFaults(plan)
  const floorIds = planFloors(plan).map((floor) => floor.id)
  const typeIds = [...moduleTypes(plan).keys()]
  for (const module of plan.modules ?? []) {
    const fault = faults.get(module)
    if (fault === undefined) continue
    const noun = moduleSaid(module)
    const code = `plan/module-${fault}`
    if (fault === 'unknown-floor') {
      const floor = floorOf(module)
      const meant = likelyId(floor, floorIds)
      const sentence = meant === null
        ? said('issue.plan/module-unknown-floor', { module: noun, floor: name(floor) })
        : said('issue.plan/module-unknown-floor.meant', { module: noun, floor: name(floor), meant: name(meant) })
      issues.push(issueOf(module.id, code, sentence, 'error'))
    } else if (fault === 'unknown-type') {
      const meant = likelyId(module.type, typeIds)
      const sentence = meant === null
        ? said('issue.plan/module-unknown-type', { module: noun, type: name(module.type) })
        : said('issue.plan/module-unknown-type.meant', { module: noun, type: name(module.type), meant: name(meant) })
      issues.push(issueOf(module.id, code, sentence, 'error'))
    } else if (fault === 'no-inside') {
      issues.push(issueOf(module.id, code, said('issue.plan/module-no-inside', { module: noun, type: name(module.type) }), 'error'))
    } else {
      issues.push(issueOf(module.id, code, said(`issue.plan/module-${fault}`, { module: noun }), 'error'))
    }
  }
  const sound = soundModules(plan)
  const rings = sound.map((m) => ringOf(m.footprint))
  for (let i = 0; i < sound.length; i++) {
    for (let j = i + 1; j < sound.length; j++) {
      const a = sound[i]!
      const b = sound[j]!
      if (a.floor !== b.floor) continue
      const joint = jointBetween(a.type, b.type) ?? 0
      // Far apart: no need to cut them or measure the gap.
      const reach = (Math.hypot(a.type.width, a.type.length) + Math.hypot(b.type.width, b.type.length)) / 2 + joint
      if (distance(fromTuple(a.module.at), fromTuple(b.module.at)) > reach) continue
      let shared = 0
      try {
        shared = intersectionArea([rings[i]!], [rings[j]!])
      } catch {
        continue
      }
      if (shared > tolerance('moduleOverlap')) {
        issues.push(issueOf(b.module.id, 'plan/modules-overlap', said('issue.plan/modules-overlap', { module: moduleSaid(b.module), other: moduleSaid(a.module), area: num(areaText(shared)) }), 'warning'))
        continue
      }
      const stated = jointBetween(a.type, b.type)
      if (stated === null) continue
      const gap = outlineGap(a.footprint, b.footprint)
      if (!(gap < stated - tolerance('moduleJointShort'))) continue
      issues.push(
        issueOf(
          b.module.id,
          'plan/module-joint-narrow',
          said('issue.plan/module-joint-narrow', { module: moduleSaid(b.module), other: moduleSaid(a.module), gap: num(metresText(gap, 3)), joint: num(metresText(stated, 3)) }),
          'warning'
        )
      )
    }
  }
  return issues
}

// ── The schedule ─────────────────────────────────────────────────────────────────────────────

/** One floor's modules of a type. */
export interface ModuleTypeFloor {
  readonly floor: string
  readonly count: number
  /** Its modules' ids, in the plan's order. */
  readonly modules: readonly string[]
}

/** One row of the module schedule: a type, its size and its modules. */
export interface ModuleScheduleRow {
  readonly type: string
  /** Its name, else its id. */
  readonly name: string
  readonly width: number
  readonly length: number
  readonly height: number
  readonly wallThickness: number
  readonly floorThickness: number
  readonly ceilingThickness: number
  readonly joint: number | null
  readonly count: number
  /** One module's gross area (its outside footprint) and net area (the floor inside its walls), m². */
  readonly grossEach: number
  readonly netEach: number
  /** The type's modules' gross and net areas in all, m². */
  readonly gross: number
  readonly net: number
  readonly floors: readonly ModuleTypeFloor[]
}

/** One floor's modules, of every type. */
export interface ModuleFloorTotal {
  readonly floor: string
  readonly count: number
  readonly gross: number
  readonly net: number
}

export interface ModuleSchedule {
  /** The plan's module types with at least one module, in the order the plan lists them. */
  readonly rows: readonly ModuleScheduleRow[]
  /** The floors that hold a module, in the floors' order. */
  readonly floors: readonly ModuleFloorTotal[]
  readonly total: { readonly count: number; readonly gross: number; readonly net: number }
  /** The modules left out of the count, by id: a fault the checks say. */
  readonly leftOut: readonly string[]
}

/**
 * The module count and schedule (LVL-33): each type with its modules, by floor, and the totals.
 * Only `floors`' modules when given. A module the checks leave out is in no row and is listed.
 */
export function moduleSchedule(plan: FloorPlan, options: { readonly floors?: readonly string[] } = {}): ModuleSchedule {
  const onFloor = (floor: string): boolean => options.floors === undefined || options.floors.includes(floor)
  const sound = soundModules(plan).filter((m) => onFloor(m.floor))
  const floorOrder = planFloors(plan).map((floor) => floor.id)
  const rows: ModuleScheduleRow[] = []
  for (const type of moduleTypes(plan).values()) {
    const mine = sound.filter((m) => m.type === type)
    if (mine.length === 0) continue
    const floors = floorOrder
      .map((floor) => ({ floor, modules: mine.filter((m) => m.floor === floor).map((m) => m.module.id) }))
      .filter((f) => f.modules.length > 0)
      .map((f) => ({ ...f, count: f.modules.length }))
    const grossEach = moduleGrossArea(type)
    const netEach = moduleNetArea(type)
    rows.push({
      type: type.id,
      name: type.name ?? type.id,
      width: type.width,
      length: type.length,
      height: type.height,
      wallThickness: type.wallThickness,
      floorThickness: type.floorThickness,
      ceilingThickness: type.ceilingThickness,
      joint: type.joint ?? null,
      count: mine.length,
      grossEach,
      netEach,
      gross: grossEach * mine.length,
      net: netEach * mine.length,
      floors,
    })
  }
  const floors = floorOrder
    .map((floor) => {
      const here = sound.filter((m) => m.floor === floor)
      return { floor, count: here.length, gross: sum(here.map((m) => moduleGrossArea(m.type))), net: sum(here.map((m) => moduleNetArea(m.type))) }
    })
    .filter((f) => f.count > 0)
  const leftOut = [...leftOutModules(plan)].filter((id) => {
    const module = (plan.modules ?? []).find((m) => m.id === id)
    return module !== undefined && onFloor(floorOf(module))
  })
  return {
    rows,
    floors,
    total: { count: sound.length, gross: sum(rows.map((r) => r.gross)), net: sum(rows.map((r) => r.net)) },
    leftOut,
  }
}

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0)

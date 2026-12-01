/**
 * CMD-82: named, ordered stages of work in one plan, built on its phases (C16).
 *
 * The stages are numbered in the order the work is done, from 1; 0 is the building as it stands
 * before any of it. Each wall, opening and room is built in one stage (0 when it stands before
 * the work) and taken out in one, or never. What a stage file names decides; a part it does not
 * name keeps what its phase says: no phase or `existing` stands from the start and stays,
 * `demolished` is taken out in the first stage and `new` is built in it. So a plan whose phases
 * are its first stage's work needs the file to name only the later stages' parts. An opening
 * stands only while its wall does: it is built no earlier and taken out no later than its wall,
 * as C16 has a door go with its wall.
 *
 * Seen from one stage, a part is existing (it stands before the stage's work and after it),
 * demolished (the stage takes it out), new (the stage builds it) or temporary (the stage builds
 * it and takes it out again). `planAtStage` writes that stage's work as the plan's own phases,
 * leaving out the parts that stand neither before nor after it, so every reader that reads
 * phases reads the stage as it reads a plan with phases. Over the whole work, a part the work
 * builds and also takes out is temporary.
 *
 * Pure: a plan and its stages in, a plan and figures out. Nothing here writes a file or changes
 * a plan.
 */
import { phaseReading, planHasPhases, type FloorPlan } from '@ongrid/floorplan/geometry'
import type { Phase } from '@ongrid/floorplan/types/floorplan'

/** One stage of the work, as the stage file keeps it. */
export interface Stage {
  readonly id: string
  readonly name: string
  /** The day it starts and ends, `YYYY-MM-DD`, when given. */
  readonly start?: string
  readonly end?: string
  /** The walls, openings and rooms it builds and takes out, by id. */
  readonly builds: readonly string[]
  readonly removes: readonly string[]
}

/** The part kinds a stage holds. */
export type StagedKind = 'wall' | 'opening' | 'room'

/** One part's place in the work: the stage that builds it (0: it stands before the work) and the one that takes it out (null: never). */
export interface PartStages {
  readonly kind: StagedKind
  readonly id: string
  readonly built: number
  readonly removed: number | null
}

/** How a part is seen from one stage: its phase in that stage's work, `temporary`, or absent (it stands neither before nor after). */
export type StagePhase = Phase | 'temporary'

/** A stage file that cannot be read against this plan: the reason, in one line. */
export class StagesRefused extends Error {
  override readonly name = 'StagesRefused'
}

/** The stages' parts the plan does not have, by id, for the answer to say; never dropped silently. */
export interface PartsReading {
  readonly parts: readonly PartStages[]
  readonly unknown: readonly string[]
}

/**
 * Each wall, opening and room's stages (see the header). A stage that takes a part out before
 * the one that builds it is refused, as is a part two stages build or two stages take out.
 */
export function partStages(plan: FloorPlan, stages: readonly Stage[]): PartsReading {
  const builtIn = new Map<string, number>()
  const removedIn = new Map<string, number>()
  stages.forEach((stage, i) => {
    for (const id of stage.builds) {
      const already = builtIn.get(id)
      if (already !== undefined) throw new StagesRefused(`${JSON.stringify(id)} is built in two stages, ${JSON.stringify(stages[already - 1]!.id)} and ${JSON.stringify(stage.id)}: a part is built once.`)
      builtIn.set(id, i + 1)
    }
    for (const id of stage.removes) {
      const already = removedIn.get(id)
      if (already !== undefined) throw new StagesRefused(`${JSON.stringify(id)} is taken out in two stages, ${JSON.stringify(stages[already - 1]!.id)} and ${JSON.stringify(stage.id)}: a part is taken out once.`)
      removedIn.set(id, i + 1)
    }
  })
  const phased = planHasPhases(plan)
  const read = phaseReading(plan)
  const first = stages.length === 0 ? 0 : 1
  const own = (id: string, phase: Phase): { built: number; removed: number | null } => ({
    built: builtIn.get(id) ?? (phase === 'new' ? first : 0),
    removed: removedIn.get(id) ?? (phase === 'demolished' ? first : null),
  })
  const parts: PartStages[] = []
  const walls = new Map<string, { built: number; removed: number | null }>()
  for (const wall of plan.walls) {
    if (walls.has(wall.id)) continue
    const at = own(wall.id, phased ? read.wall(wall) : 'existing')
    walls.set(wall.id, at)
    parts.push({ kind: 'wall', id: wall.id, ...at })
  }
  const seen = new Set<string>(walls.keys())
  for (const opening of plan.openings) {
    if (seen.has(opening.id)) continue
    seen.add(opening.id)
    // Its own phase only: an opening that states none is placed by its wall below, as C16 has it.
    const at = own(opening.id, phased && opening.phase !== undefined ? opening.phase : 'existing')
    const wall = walls.get(opening.wall)
    const built = wall === undefined ? at.built : Math.max(at.built, wall.built)
    const removed = wall === undefined || wall.removed === null ? at.removed : at.removed === null ? wall.removed : Math.min(at.removed, wall.removed)
    parts.push({ kind: 'opening', id: opening.id, built, removed })
  }
  for (const room of plan.rooms) {
    if (seen.has(room.id)) continue
    seen.add(room.id)
    parts.push({ kind: 'room', id: room.id, ...own(room.id, phased ? read.room(room) : 'existing') })
  }
  for (const part of parts) {
    if (part.removed !== null && part.removed < part.built) {
      const name = (n: number): string => JSON.stringify(stages[n - 1]?.id ?? String(n))
      throw new StagesRefused(`${part.kind} ${JSON.stringify(part.id)} is taken out in stage ${name(part.removed)}, before stage ${name(part.built)} builds it: a part is taken out in the stage that builds it or a later one.`)
    }
  }
  const unknown = [...new Set([...builtIn.keys(), ...removedIn.keys()])].filter((id) => !seen.has(id))
  return { parts, unknown }
}

/** Whether a part stands before stage `k`'s work, and after it. */
export function standsAround(part: Pick<PartStages, 'built' | 'removed'>, k: number): { readonly before: boolean; readonly after: boolean } {
  return {
    before: part.built < k && (part.removed === null || part.removed >= k),
    after: part.built <= k && (part.removed === null || part.removed > k),
  }
}

/** How a part is seen from stage `k`; null when it stands neither before nor after and the stage does not build it. */
export function phaseAtStage(part: Pick<PartStages, 'built' | 'removed'>, k: number): StagePhase | null {
  const { before, after } = standsAround(part, k)
  if (before && after) return 'existing'
  if (before) return 'demolished'
  if (after) return 'new'
  return part.built === k && part.removed === k ? 'temporary' : null
}

/** Whether the work builds a part and also takes it out: temporary over the whole work. */
export function temporaryOverTheWork(part: Pick<PartStages, 'built' | 'removed'>): boolean {
  return part.built > 0 && part.removed !== null
}

/**
 * The plan seen from stage `k` (1 to the number of stages): every wall, opening and room that
 * stands before or after the stage's work, each stating the phase that work gives it; the rest
 * left out. Every other part of the plan as it is.
 */
export function planAtStage<P extends FloorPlan>(plan: P, stages: readonly Stage[], k: number): P {
  if (!Number.isInteger(k) || k < 1 || k > stages.length) throw new StagesRefused(`There is no stage ${k}: the plan has ${stages.length}.`)
  const { parts } = partStages(plan, stages)
  const phases = new Map<string, StagePhase | null>()
  for (const part of parts) phases.set(`${part.kind}\u0000${part.id}`, phaseAtStage(part, k))
  const keep = <T extends { readonly id: string; readonly phase?: Phase }>(kind: StagedKind, list: readonly T[]): T[] => {
    const kept: T[] = []
    for (const part of list) {
      const phase = phases.get(`${kind}\u0000${part.id}`)
      if (phase === undefined || phase === null || phase === 'temporary') continue
      kept.push({ ...part, phase })
    }
    return kept
  }
  return { ...plan, walls: keep('wall', plan.walls), openings: keep('opening', plan.openings), rooms: keep('room', plan.rooms) }
}

/** What one stage's work does: the parts it builds, takes out and builds only for itself, by kind. */
export interface StageWork {
  readonly builds: readonly PartStages[]
  readonly removes: readonly PartStages[]
  /** Built and taken out in this stage. */
  readonly temporary: readonly PartStages[]
}

/** What stage `k`'s work does, read from the parts' stages. */
export function stageWork(parts: readonly PartStages[], k: number): StageWork {
  const builds: PartStages[] = []
  const removes: PartStages[] = []
  const temporary: PartStages[] = []
  for (const part of parts) {
    const phase = phaseAtStage(part, k)
    if (phase === 'new') builds.push(part)
    else if (phase === 'demolished') removes.push(part)
    else if (phase === 'temporary') temporary.push(part)
  }
  return { builds, removes, temporary }
}

/** The stage a call names: its id, its name (any case) or its number from 1; null when none matches. */
export function stageNumber(stages: readonly Stage[], asked: string): number | null {
  const byId = stages.findIndex((stage) => stage.id === asked)
  if (byId >= 0) return byId + 1
  const lower = asked.trim().toLowerCase()
  const byName = stages.findIndex((stage) => stage.name.toLowerCase() === lower)
  if (byName >= 0) return byName + 1
  if (/^[1-9][0-9]{0,3}$/.test(asked) && Number(asked) <= stages.length) return Number(asked)
  return null
}

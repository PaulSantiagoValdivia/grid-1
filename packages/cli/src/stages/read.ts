/**
 * CMD-82: a loaded plan read at one stage of its work: the stage file beside it read, the stage
 * the call names found, and the plan seen from that stage (`planAtStage`), its work written as
 * the plan's phases, so every reader of phases reads that stage. Kept with a frozen plan version
 * (CMD-51) for the stage file's text, so a stage file changed since is read again; nothing here
 * changes a plan or a file.
 */
import { createHash } from 'crypto'
import { keptFor } from '@ongrid/floorplan/geometry/kept'
import type { LoadedPlan } from '../command/plan'
import type { Project } from '../fs/projectFiles'
import { readStages, stagesFileOf } from './file'
import { partStages, planAtStage, stageNumber, StagesRefused, type Stage } from './model'

/** The stage a call reads, as its answer says it. */
export interface StageRead {
  readonly stage: Stage
  /** Its place in the work, from 1, and how many stages there are. */
  readonly number: number
  readonly of: number
  /** The ids the stage file names that the plan does not have. */
  readonly unknown: readonly string[]
}

/** The stages beside the plan, refused when there are none. */
export function stagesOf(project: Project, planFile: string): { readonly stages: Stage[]; readonly text: string } {
  const read = readStages(project, planFile)
  if (read === null || read.stages.length === 0) throw new StagesRefused(`The plan has no stages of work (${stagesFileOf(planFile).split(/[\\/]/).pop()!} beside it): name them in order with grid_set_stages, or leave out stage.`)
  return read
}

/** The stage a call names, by id, name or number, refused with the stages there are. */
export function stageAsked(stages: readonly Stage[], asked: string): number {
  const number = stageNumber(stages, asked)
  if (number === null) throw new StagesRefused(`There is no stage ${JSON.stringify(asked)}. The stages, in order: ${stages.map((s, i) => `${i + 1} ${s.id} (${JSON.stringify(s.name)})`).join(', ')}.`)
  return number
}

/** The loaded plan seen from the stage asked, and the stage. */
export function loadedAtStage(project: Project, planFile: string, loaded: LoadedPlan, asked: string): { readonly loaded: LoadedPlan; readonly read: StageRead } {
  const { stages, text } = stagesOf(project, planFile)
  const number = stageAsked(stages, asked)
  const key = `stage ${number} ${createHash('sha256').update(text).digest('hex')}`
  const staged = keptFor(loaded, key, () => {
    const own = Object.getOwnPropertyDescriptors(loaded) as PropertyDescriptorMap
    own['plan'] = { value: planAtStage(loaded.plan, stages, number), enumerable: true }
    if (loaded.stated !== undefined) own['stated'] = { value: planAtStage(loaded.stated, stages, number), enumerable: true }
    return Object.defineProperties({}, own) as LoadedPlan
  })
  const { unknown } = partStages(loaded.plan, stages)
  return { loaded: staged, read: { stage: stages[number - 1]!, number, of: stages.length, unknown } }
}

/** A stage's days in words: "2027-03-01 to 2027-06-30", "from 2027-03-01", "to …", or none. */
export function stageDays(stage: Pick<Stage, 'start' | 'end'>): string | null {
  if (stage.start !== undefined && stage.end !== undefined) return `${stage.start} to ${stage.end}`
  if (stage.start !== undefined) return `from ${stage.start}`
  if (stage.end !== undefined) return `to ${stage.end}`
  return null
}

/** The line an answer read at a stage opens with. */
export function stageLine(read: StageRead): string {
  const days = stageDays(read.stage)
  const unknown = read.unknown.length === 0 ? '' : ` The stage file names parts the plan does not have: ${read.unknown.slice(0, 10).join(', ')}${read.unknown.length > 10 ? ` and ${read.unknown.length - 10} more` : ''}.`
  return `Stage ${read.number} of ${read.of}, ${JSON.stringify(read.stage.name)}${days === null ? '' : ` (${days})`}: read as its work finds the building and leaves it; existing stands before and after it, demolished is taken out in it, new is built in it.${unknown}`
}

/** The stage in an answer's data. */
export function stageData(read: StageRead): Record<string, unknown> {
  return { id: read.stage.id, name: read.stage.name, number: read.number, of: read.of, start: read.stage.start ?? null, end: read.stage.end ?? null, unknown: [...read.unknown] }
}

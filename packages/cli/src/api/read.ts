/**
 * CMD-73: a plan given to the library, as an object or as JSON text, read as `loadPlan` reads a
 * file's text, with no project folder: nothing is read from a file or written to one. A refusal
 * is the same record (MSG-40) the tool server and the commands give, returned, never thrown.
 */
import { deepFreeze } from '@ongrid/floorplan/geometry/kept'
import { plainId, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { likelyId } from '@ongrid/floorplan/types/nearest'
import { loadPlanText, PlanRefused, type LoadedPlan, type LoadOptions } from '../command/plan'
import { refusalRecord, type RefusalCodeName, type RefusalRecord } from '../refusal/record'
import { EditRefused } from '../edit/refused'

/**
 * A plan as its file holds it: what `JSON.parse` gives for a plan file, and what the library
 * gives back to keep (`file`). Lengths in metres; a field left out reads as its default.
 */
export type PlanFile = { readonly [field: string]: unknown }

/** A plan to read: as its file holds it, as Grid read it (`plan`), or the file's JSON text. */
export type PlanInput = PlanFile | FloorPlan | string

/** A call the library refused: its record, the same as the tool server's `structuredContent.error`. */
export interface Refused {
  readonly ok: false
  readonly error: RefusalRecord
}

/** The name a plan given in memory goes by in what is said of it. */
export const IN_MEMORY = 'the plan'

/** A thrown refusal as the record a caller reads. */
export function refused(error: unknown, otherwise: RefusalCodeName = 'call/refused'): Refused {
  if (!(error instanceof Error)) throw error
  const known = ['PlanRefused', 'EditRefused', 'ToolRefusal', 'TextNotDecoded', 'UsageError', 'RoomsRefused', 'PlaceRefused', 'LengthRefused', 'RangeError']
  // A fault inside Grid is thrown on, as a bug: only a refusal is answered.
  if (!known.includes(error.name)) throw error
  return { ok: false, error: refusalRecord(error, error.message.replace(/\s+/g, ' ').trim(), otherwise) }
}

/** The plan's text, from what the caller gave. */
export function planText(input: PlanInput): string {
  if (typeof input === 'string') return input
  if (typeof input !== 'object' || input === null) throw new EditRefused(`${IN_MEMORY} must be an object or JSON text, not ${input === null ? 'null' : typeof input}.`)
  return JSON.stringify(input)
}

/**
 * The plan read in memory, or refused with `PlanRefused`. A fit-out names its base plan, a file,
 * and is refused: read the base in first. The plan is Grid's own new object, frozen, so the caller's
 * object is never changed and Grid's reading of it cannot be.
 */
export function readInMemory(input: PlanInput, options: LoadOptions = {}): LoadedPlan & { readonly text: string } {
  const text = planText(input)
  const loaded = loadPlanText(null, IN_MEMORY, text, IN_MEMORY, options)
  if (loaded.plan.base !== undefined) throw new PlanRefused(`${IN_MEMORY} is a fit-out of the base plan ${JSON.stringify(loaded.plan.base)}, a file, which the library does not read.`)
  deepFreeze(loaded.plan)
  return loaded as LoadedPlan & { readonly text: string }
}

/**
 * The id of a part the call names, checked against the plan's ids of its kind (`what`, as "room"),
 * by its id or its plain id; refused with the nearest known id, as the tool server refuses one.
 */
export function partNamed(ids: readonly string[], sent: string, what: string): string {
  if (ids.includes(sent)) return sent
  const plain = ids.filter((id) => plainId(id) === sent)
  if (plain.length === 1) return plain[0]!
  const best = likelyId(sent, ids)
  throw Object.assign(new EditRefused(`The ${what} named is not in this plan.${best === null ? '' : ` The nearest known id is ${JSON.stringify(best)}.`}`), { code: 'call/not-in-plan' })
}

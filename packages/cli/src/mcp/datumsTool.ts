/**
 * The site's named datums (ARE-91): `grid_set_datums` names the levels the site is designed
 * against (a street's crown, the person's own design flood level, the grade), the person's own
 * survey reference, and sets floors and buildings' pads against a datum. The change is
 * `edit/datums.ts`, through `writeChange` as every change is; its answer says every floor's
 * finished floor against each datum, in the plan's units, as `grid_measure what=site` does.
 */
import type { DatumKind } from '@ongrid/floorplan/types/floorplan'
import { LengthRefused, readLength } from '@ongrid/floorplan/types/units'
import { setDatums, type AgainstDatum, type DatumGiven } from '../edit/datums'
import { NAME_MAX } from '../command/planText'
import { DECIMAL_IN_ARG, PLAN_ARG, ToolRefusal, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

const LARGEST = 100_000

/** The words a datum's kind is given by. */
const KIND_WORDS: Readonly<Record<string, DatumKind>> = { crown: 'street-crown', street: 'street-crown', 'street-crown': 'street-crown', flood: 'flood', grade: 'grade', other: 'other', datum: 'other' }

/** A level or a distance, in metres or with its unit, signed; `refused` when it is none. */
function lengthArg(text: string, refused: ToolRefusal): number {
  const sign = /^[-−]/.test(text) ? -1 : 1
  const bare = text.replace(/^[-+−]/, '')
  let value: number
  try {
    value = /^(\d+\.?\d*|\.\d+)$/.test(bare) ? Number(bare) : readLength(bare)
  } catch (error) {
    if (error instanceof LengthRefused) throw refused
    throw error
  }
  if (!(Number.isFinite(value) && Math.abs(value) <= LARGEST)) throw refused
  return sign * value + 0
}

/** One datum, "<kind> <level> [name]". */
function datumArg(text: string): DatumGiven {
  const parts = text.trim().split(/\s+/)
  const refused = new ToolRefusal(`datums takes each written "<kind> <level> [name]": kind one of ${Object.keys(KIND_WORDS).join(', ')}, then its level, then its name if the person gives one ("flood 8ft Base flood elevation").`)
  const kind = KIND_WORDS[(parts[0] ?? '').toLowerCase()]
  if (kind === undefined || parts.length < 2) throw refused
  const name = parts.slice(2).join(' ')
  return { kind, level: lengthArg(parts[1]!, refused), ...(name === '' ? {} : { name }) }
}

/** A floor or a building against a datum, "<id> <distance> above|below <datum>" or "<id> at <datum>". */
function againstArg(arg: string, text: string): AgainstDatum {
  const parts = text.trim().split(/\s+/)
  const refused = new ToolRefusal(`${arg} takes each written "<id> <distance> above <datum>", "<id> <distance> below <datum>" or "<id> at <datum>", the datum by its id, name or kind ("ground 1ft above flood").`)
  if (parts.length >= 3 && parts[1]!.toLowerCase() === 'at') return { id: parts[0]!, by: 0, datum: parts.slice(2).join(' ') }
  const way = (parts[2] ?? '').toLowerCase()
  if (parts.length < 4 || (way !== 'above' && way !== 'below')) throw refused
  const by = Math.abs(lengthArg(parts[1]!, refused))
  return { id: parts[0]!, by: way === 'above' ? by : -by, datum: parts.slice(3).join(' ') }
}

export const setDatumsTool: GridTool = {
  name: 'grid_set_datums',
  title: 'Name the site\'s datums',
  hint: 'change-plan',
  description:
    'Use this when the person gives a level the site is designed against, or a floor or pad against one: "the base flood elevation is 8 ft", "finished floor 1 ft above the flood level". '
    + 'It names each datum (its kind: crown for the street\'s crown, flood, grade or other; its level; the person\'s own name for it), and the person\'s survey reference ("NAVD88") with zero, the ground floor\'s finished floor in it: datum levels are then read in the reference, else from the ground floor\'s finished floor. '
    + 'floors sets a floor\'s finished floor against a datum (the ground floor stays the plan\'s 0: the datums move under it); pads sets a building\'s pad. Every figure is the person\'s own: never supply a flood level. '
    + 'The answer gives every floor\'s finished floor against each datum in the plan\'s units, and grid_check notes a floor below the flood level. '
    + 'Do not use to write a datum into a floor\'s or a room\'s name, or for the ground\'s own levels (grid_set_site). It replaces the plan file unless out is given. Lengths are metres, or text with their unit.',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    datums: { type: 'array', items: { maxLength: NAME_MAX }, minItems: 0, maxItems: 200, description: 'Each "<kind> <level> [name]". Replaces the datums; [] for none.', examples: [['flood 8ft Base flood']] },
    reference: { type: 'string', maxLength: NAME_MAX, description: 'The person\'s survey reference, with zero; "none" takes it out.', examples: ['NAVD88'] },
    zero: { type: 'number', length: true, description: 'The ground floor\'s finished floor in the reference.', examples: [2.7], minimum: -LARGEST, maximum: LARGEST },
    floors: { type: 'array', items: { maxLength: NAME_MAX }, minItems: 1, maxItems: 500, description: 'Each "<floor> <distance> above|below <datum>" or "<floor> at <datum>".', examples: [['g 1ft above flood']] },
    pads: { type: 'array', items: { maxLength: NAME_MAX }, minItems: 1, maxItems: 500, description: 'Buildings\' pads, as floors.', examples: [['a 0.3 above crown']] },
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), datums: { type: ['object', 'null'] } } },
  run(args, context) {
    const reference = args['reference'] as string | undefined
    const datums = args['datums'] === undefined ? undefined : (args['datums'] as string[]).map((text) => datumArg(text))
    const floors = args['floors'] === undefined ? undefined : (args['floors'] as string[]).map((text) => againstArg('floors', text))
    const pads = args['pads'] === undefined ? undefined : (args['pads'] as string[]).map((text) => againstArg('pads', text))
    return writeChange(context, args, (survey) =>
      setDatums(survey, {
        ...(datums === undefined ? {} : { datums }),
        ...(reference === undefined ? {} : { reference: reference.trim().toLowerCase() === 'none' ? null : reference.trim() }),
        ...(args['zero'] === undefined ? {} : { zero: args['zero'] as number }),
        ...(floors === undefined ? {} : { floors }),
        ...(pads === undefined ? {} : { pads }),
      }))
  },
}

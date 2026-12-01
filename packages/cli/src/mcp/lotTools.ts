/**
 * ARE-95: the lots of a community. `grid_lots` reads them back with the figures of the house on
 * each rolled up per lot and in totals by status and by type; `grid_set_lots` writes many in one
 * call (each lot an entry, or rows of equal lots along a line), changes their words, facts and
 * houses, and takes them out, and answers as `grid_lots` does. A house is a plan file of the
 * project placed on its lot by reference, read through the plan reader, so its path stays inside
 * the project folder. The changes are `edit/lots.ts`, the figures `quantities/lots.ts`.
 */
import { textProblem } from '@ongrid/floorplan/types/floorplan'
import { LOT_FIELDS, setLots, type LotEntry, type LotField, type LotRow } from '../edit/lots'
import { lotsAnswer, lotsFigures, readHouses } from '../quantities/lots'
import { displayFor } from '../quantities/units'
import { houseReader } from './houseReader'
import { pointArg } from './siteTools'
import { entrySchema, listSchema, objectSchema, PLAN_ARG, readEntry, readPlan, STRING, ToolRefusal, type ArgSpecs, type GridTool, type ToolContext } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

/** The most lots one call writes, and the most rows. */
const LOTS_MOST = 2000
const ROWS_MOST = 100
const POINT_MAX = 60
const WORD_MAX = 200

const WORD = (description: string, example: string): ArgSpecs[string] => ({ type: 'string', maxLength: WORD_MAX, description, examples: [example] })

/** What a lot and a row both take: the person's words, facts and the house. */
const SHARED_ARGS: ArgSpecs = {
  status: WORD('Its status in the person\'s words, kept as written: available, reserved, sold, or their own.', 'available'),
  type: WORD('Its type in the person\'s words: standard, corner, premium.', 'corner'),
  view: WORD('Its view in the person\'s words: lake, park, golf.', 'lake'),
  facts: {
    type: 'object',
    description: 'Any other facts of the person\'s own, by name: text, a number or true or false ("price": 120000). Added to the facts it has.',
    examples: [{ price: 120000, phase: 1 }],
    schema: { type: 'object', additionalProperties: { type: ['string', 'number', 'boolean'] } },
    read: (value) => {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new ToolRefusal('facts takes an object of facts by name: text, a number or true or false.')
      const facts = value as Record<string, unknown>
      for (const [key, fact] of Object.entries(facts)) {
        const bad = textProblem(key, 'name') ?? (typeof fact === 'string' ? textProblem(fact, 'name') : null)
        if (bad !== null || key.trim() === '' || !(typeof fact === 'string' || typeof fact === 'boolean' || (typeof fact === 'number' && Number.isFinite(fact)))) throw new ToolRefusal('facts takes facts by name, each text of one line, a number or true or false.')
      }
      return facts
    },
  },
  house: { type: 'string', maxLength: 1000, description: 'The house that stands on it: a plan of the project, its location from the project folder (houses/type-a.json), placed by reference and never copied in.', examples: ['houses/type-a.json'] },
  turn: { type: 'number', description: 'The house\'s turn, degrees counter-clockwise, about the middle of its footprint. A house plan is drawn with its front down the drawing (to -y); in a row it is turned to face the row\'s line unless turn is given.', examples: [0, 90, 180], minimum: -360, maximum: 360 },
  mirror: { type: 'boolean', description: 'The house flipped left to right before it is turned: the handed version of the type.', examples: [true] },
}

const pointSpec = (description: string, example: string): ArgSpecs[string] => ({ type: 'string', maxLength: POINT_MAX, description, examples: [example] })

/** One lot's entry. */
const LOT_ARGS: ArgSpecs = {
  id: { type: 'string', id: true, required: true, description: 'The lot\'s id: L12, 12-A. A lot the site holds takes the fields given and keeps the rest.', examples: ['L12'] },
  points: { type: 'array', items: { maxLength: POINT_MAX }, minItems: 3, maxItems: 2000, description: 'Its corners in order round it, either way, each "x,y" in plan metres or with a unit. Needed for a new lot.', examples: [['0,0', '15,0', '15,30', '0,30']] },
  label: WORD('Its name on the drawing, when not its id: "Lot 12".', 'Lot 12'),
  ...SHARED_ARGS,
  at: pointSpec('Where the middle of the house\'s footprint stands, "x,y"; the middle of the lot when left out.', '7.5,18'),
  clear: { type: 'array', items: { enum: LOT_FIELDS }, minItems: 1, maxItems: LOT_FIELDS.length, description: 'Fields to take off the lot: label, status, type, view, facts or house.', examples: [['house']] },
}

/** One row of equal lots. */
const ROW_ARGS: ArgSpecs = {
  prefix: { type: 'string', maxLength: 40, required: true, description: 'The start of each lot\'s id, its number after it: L gives L1, L2 ...', examples: ['L'] },
  start: { type: 'number', description: 'The first lot\'s number. 1 when left out.', examples: [1, 11], minimum: 0, maximum: 1_000_000 },
  count: { type: 'number', required: true, description: 'How many lots side by side.', examples: [10], minimum: 1, maximum: LOTS_MOST },
  width: { type: 'number', length: true, required: true, description: 'Each lot\'s width along the line, its frontage.', examples: [15], minimum: 0.5, maximum: 10_000 },
  depth: { type: 'number', length: true, required: true, description: 'Each lot\'s depth from the line.', examples: [30], minimum: 0.5, maximum: 10_000 },
  at: { ...pointSpec('Where the row starts on its line, "x,y": the first lot\'s corner on the line (the road\'s edge).', '0,0'), required: true },
  along: { type: 'number', description: 'The way the line runs, degrees counter-clockwise from east on the drawing (+x): 0 east, 90 north. 0 when left out.', examples: [0, 90], minimum: -360, maximum: 360 },
  side: { type: 'string', enum: ['left', 'right'], description: 'The side of the line the lots lie on, looking along it: left (north of a line running east) or right. left when left out.', examples: ['left'] },
  ...SHARED_ARGS,
}

const LOT_ENTRY_SCHEMA = entrySchema(LOT_ARGS)
const ROW_ENTRY_SCHEMA = entrySchema(ROW_ARGS)

/** One lot's entry, its points read. */
function lotEntry(entry: Record<string, unknown>): LotEntry {
  return {
    id: entry['id'] as string,
    ...(entry['points'] === undefined ? {} : { points: (entry['points'] as string[]).map((p) => pointArg('points', p)) }),
    ...shared(entry),
    ...(entry['label'] === undefined ? {} : { label: entry['label'] as string }),
    ...(entry['at'] === undefined ? {} : { at: pointArg('at', entry['at'] as string) }),
    ...(entry['clear'] === undefined ? {} : { clear: entry['clear'] as LotField[] }),
  }
}

/** One row's entry. */
function rowEntry(entry: Record<string, unknown>): LotRow {
  const count = entry['count'] as number
  if (!Number.isInteger(count)) throw new ToolRefusal('count of a row takes a whole number of lots.')
  const start = (entry['start'] as number | undefined) ?? 1
  if (!Number.isInteger(start)) throw new ToolRefusal('start of a row takes a whole number.')
  return {
    prefix: entry['prefix'] as string,
    start,
    count,
    width: entry['width'] as number,
    depth: entry['depth'] as number,
    at: pointArg('at', entry['at'] as string),
    along: (entry['along'] as number | undefined) ?? 0,
    side: (entry['side'] as 'left' | 'right' | undefined) ?? 'left',
    ...shared(entry),
  }
}

function shared(entry: Record<string, unknown>): Omit<LotEntry, 'id'> {
  const out: Record<string, unknown> = {}
  for (const key of ['status', 'type', 'view', 'facts', 'house', 'turn', 'mirror']) if (entry[key] !== undefined) out[key] = entry[key]
  return out as Omit<LotEntry, 'id'>
}

/** The lots of a plan with their houses' figures, as both tools answer. */
function lotsOf(context: ToolContext, written: unknown): ReturnType<typeof lotsAnswer> {
  const { loaded } = readPlan(context, written)
  const plan = loaded.plan
  return lotsAnswer(lotsFigures(plan, readHouses(plan, houseReader(context))), displayFor(undefined, undefined, plan))
}

const LOTS_DATA = {
  lots: listSchema({ type: 'object' }),
  area: { type: 'number' },
  byStatus: listSchema({ type: 'object' }),
  byType: listSchema({ type: 'object' }),
  houses: { type: 'object' },
  overlaps: listSchema({ type: 'object' }),
}

export const lotsTool: GridTool = {
  name: 'grid_lots',
  title: 'Read the lots of a community, their facts and the houses on them',
  hint: 'read',
  description:
    'Use this when the person asks about the lots of a community or a subdivision: "which lots are still available", "how many lots have a lake view", "the bedrooms on the sold lots", "a lot schedule", "how much of each lot the house covers". '
    + 'It gives every lot of the site (grid_set_lots writes them) with its area, its status, type and view, and the house on it: the house plan it names, how it is turned and mirrored, its storeys, bedrooms, net and gross internal area, its footprint and the share of the lot it covers, and how much of it stands past the lot\'s edge; then the lots by status and by type, the houses\' totals, and any two lots that share ground. '
    + 'The ground between lots is the site\'s: Grid never asks it to be filled. Use grid_find or grid_count (kind lot) to pick lots by a fact. Do not use for one building\'s rooms (grid_areas), or for the plot of a single house (grid_measure what=site). Areas are in square metres, or the plan\'s own units.',
  args: { plan: PLAN_ARG },
  outputSchema: objectSchema(LOTS_DATA, []),
  run(args, context) {
    const answer = lotsOf(context, args['plan'])
    return { text: answer.lines.join('\n'), data: answer.data }
  },
}

export const setLotsTool: GridTool = {
  name: 'grid_set_lots',
  title: 'Write the lots of a community, their facts and the house on each',
  hint: 'change-plan',
  description:
    'Use this when the person lays out a community, a subdivision or a site of plots for sale: "20 lots of 15 by 30 m along the road", "lots 3 to 7 are sold", "put house type A on lot 12, mirrored", "lot 9 has a lake view". '
    + 'Each lot is a shape on the site with its id, never a room behind walls: no wall, room or floor area is added, lots may touch or leave ground between them, and nothing asks that ground to be filled. '
    + `lots is a list of lots, each with its id and, for a new one, its points (its corners), and any of label, status, type and view (the person's words, kept as written), facts (any other fact of theirs, such as a price), house (a house plan of the project, placed by reference and never copied in), at, turn and mirror (where its house stands and how it is turned and flipped), and clear (fields to take off). A lot the site already holds takes the fields given and keeps the rest, so "lots 3 to 7 are sold" is five entries of id and status. Up to ${LOTS_MOST}. `
    + `rows sets out rows of equal lots in one go: each row's prefix, start and count give the ids (L1, L2 ...), width and depth each lot's size, at the first corner on the line, along the line's way (degrees from east) and side the side the lots lie on, and status, type, view, facts, house, turn and mirror go on every lot; a house in a row faces the row's line unless turn is given. Up to ${ROWS_MOST} rows. remove takes lots out by id. `
    + 'Roads, water and amenities are the site\'s own things (grid_change_site: road, street, water, lawn, other with its label), the plot grid_set_site. It answers as grid_lots does: each lot with its house\'s figures, and the totals by status and type. Do not use to draw a lot as a room with walls, or for a building\'s own rooms. It replaces the plan file unless out is given. Lengths are metres, or text with their unit; angles are degrees.',
  args: {
    plan: PLAN_ARG,
    lots: {
      type: 'object',
      description: `The lots to write or change, each an object: id, and points for a new lot, with any of label, status, type, view, facts, house, at, turn, mirror and clear. Up to ${LOTS_MOST}.`,
      examples: [[{ id: 'L1', points: ['0,0', '15,0', '15,30', '0,30'], status: 'available', view: 'lake', house: 'houses/type-a.json' }, { id: 'L2', status: 'sold', mirror: true }]],
      schema: { type: 'array', items: LOT_ENTRY_SCHEMA, minItems: 1, maxItems: LOTS_MOST },
      read: (value) => {
        if (!Array.isArray(value) || value.length < 1 || value.length > LOTS_MOST) throw new ToolRefusal(`lots takes a list of 1 to ${LOTS_MOST} lots.`)
        return value.map((entry, n) => lotEntry(readEntry(`lot ${n + 1} of lots`, LOT_ARGS, entry)))
      },
    },
    rows: {
      type: 'object',
      description: `Rows of equal lots side by side along a line, each an object: prefix, count, width, depth and at, with any of start, along, side, status, type, view, facts, house, turn and mirror. Up to ${ROWS_MOST}.`,
      examples: [[{ prefix: 'L', count: 10, width: 15, depth: 30, at: '0,6', side: 'left', status: 'available', house: 'houses/type-a.json' }, { prefix: 'L', start: 11, count: 10, width: 15, depth: 30, at: '0,0', side: 'right' }]],
      schema: { type: 'array', items: ROW_ENTRY_SCHEMA, minItems: 1, maxItems: ROWS_MOST },
      read: (value) => {
        if (!Array.isArray(value) || value.length < 1 || value.length > ROWS_MOST) throw new ToolRefusal(`rows takes a list of 1 to ${ROWS_MOST} rows.`)
        const rows = value.map((entry, n) => rowEntry(readEntry(`row ${n + 1} of rows`, ROW_ARGS, entry)))
        if (rows.reduce((sum, row) => sum + row.count, 0) > LOTS_MOST) throw new ToolRefusal(`rows sets out at most ${LOTS_MOST} lots in one call.`)
        return rows
      },
    },
    remove: { type: 'array', items: { id: true }, minItems: 1, maxItems: LOTS_MOST, description: 'Lots to take off the site, by id.', examples: [['L20']] },
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), added: listSchema(STRING), changed: listSchema(STRING), removed: listSchema(STRING), lots: { type: 'object', properties: LOTS_DATA } } },
  run(args, context) {
    if (args['lots'] === undefined && args['rows'] === undefined && args['remove'] === undefined) throw new ToolRefusal('Give lots, rows or remove: the lots to write, rows of them, or the ids to take out.')
    const changed = writeChange(context, args, (_survey, _problems, stated) =>
      setLots(stated, {
        ...(args['lots'] === undefined ? {} : { lots: args['lots'] as LotEntry[] }),
        ...(args['rows'] === undefined ? {} : { rows: args['rows'] as LotRow[] }),
        ...(args['remove'] === undefined ? {} : { remove: args['remove'] as string[] }),
      })
    )
    const answer = lotsOf(context, changed.data['written'])
    return { text: [changed.text, '', ...answer.lines].join('\n'), data: { ...changed.data, lots: answer.data } }
  },
}

export const LOT_TOOLS: readonly GridTool[] = [setLotsTool]

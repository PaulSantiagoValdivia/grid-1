/**
 * `grid_group_flat` (WRT-105): rooms already written grouped into a flat in the plan's own `flats`
 * (C18): one flat from the call's own arguments, or many as rooms text's flat lines (`lines`), read
 * by rooms text's own reading (`rooms/flatLines.ts`), or flats taken off. The change is
 * `edit/flats.ts`, written through `writeChange` as every change is, so the answer carries the area
 * verdict. Like a fact, a flat changes no part of the building: the tool comes after
 * `grid_set_facts`.
 */
import { flatOfLine, GROUP_FLAT_TOOL, type FlatWords } from '@ongrid/floorplan/rooms'
import { groupFlat } from '../edit/flats'
import { listSchema, objectSchema, PLAN_ARG, STRING, ToolRefusal, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

export const GROUP_FLAT_TOOL_NAME = GROUP_FLAT_TOOL

/** The most lines, rooms and removals one call takes, and the longest line. */
const LINES_MAX = 500
const LINE_MAX = 4000
const ROOMS_MAX = 500

/** The one flat the call's own arguments give, or null when they give none. */
function flatOf(args: Record<string, unknown>): { words: FlatWords; type?: string; from: string } | null {
  const id = args['flat'] as string | undefined
  const rooms = args['rooms'] as string[] | undefined
  const name = args['name'] as string | undefined
  const type = args['type'] as string | undefined
  if (id === undefined) {
    const given = ['rooms', 'name', 'type'].filter((key) => args[key] !== undefined)
    if (given.length > 0) throw new ToolRefusal(`${given.join(', ')} ${given.length === 1 ? 'describes' : 'describe'} one flat: give its id too (flat), or write it as one of lines.`)
    return null
  }
  if (rooms === undefined) throw new ToolRefusal('A flat needs its rooms: the ids of the rooms that make it.')
  return { words: { id, ...(name === undefined ? {} : { name }), rooms }, ...(type === undefined ? {} : { type }), from: 'The flat' }
}

/** Each of `lines` read as rooms text reads a flat line, its refusal naming the line. */
function linesOf(lines: readonly string[]): Array<{ words: FlatWords; from: string }> {
  return lines.map((line, k) => {
    const from = `lines[${k}]`
    try {
      return { words: flatOfLine(line), from }
    } catch (error) {
      if (error instanceof Error && /^rooms\//.test(String((error as { code?: unknown }).code))) throw new ToolRefusal(`${from}: ${error.message}`)
      throw error
    }
  })
}

const FLAT_DONE = objectSchema({ id: STRING, name: STRING, rooms: listSchema(STRING) }, ['id', 'rooms'])

export const groupFlatTool: GridTool = {
  name: GROUP_FLAT_TOOL_NAME,
  title: 'Group rooms into a flat',
  hint: 'change-plan',
  description:
    'Use this when rooms already written make up a flat (a home, a unit, an apartment) and the plan does not list it: rooms written one by one, flats the person names after the rooms are drawn. '
    + 'It keeps each flat in the plan\'s flats with its rooms by id, so grid_areas gives each flat\'s area, to its party walls and with its outdoor space, and grid_schedule of=flats the mix. '
    + 'Give one flat (flat, rooms, name, type) or many as lines, each a rooms text line: flat A1 "Flat A1" rooms living-a1 bed-a1 bath-a1. A flat already listed holds the rooms given now; a room in another flat leaves it, and a flat left with none is taken off. A type the plan does not state is added. remove takes flats off, their rooms kept. '
    + 'Do not use to write new homes of one type: write a flat type in rooms text (unit <name> flat "<type name>") and place it, which also makes the walls between flats separating walls. It replaces the plan file unless out is given; the areas in its answer are square metres.',
  args: {
    plan: PLAN_ARG,
    flat: { type: 'string', id: true, description: 'One flat: its id, new or one the plan lists.', examples: ['A1'] },
    rooms: { type: 'array', items: { id: true }, minItems: 1, maxItems: ROOMS_MAX, description: 'The flat\'s rooms, by id, on one floor or several.', examples: [['living-a1', 'bed-a1', 'bath-a1']] },
    name: { type: 'string', maxLength: 200, description: 'The flat\'s name, as the person says it.', examples: ['Flat A1'] },
    type: { type: 'string', id: true, description: 'Its flat type, by id: one the plan states, or a new one.', examples: ['two-bed'] },
    lines: { type: 'array', items: { maxLength: LINE_MAX }, minItems: 1, maxItems: LINES_MAX, description: 'Many flats at once, each a rooms text line: flat <id> ["<name>"] rooms <room> <room> ...', examples: [['flat A1 "Flat A1" rooms living-a1 bed-a1', 'flat A2 rooms living-a2 bed-a2']] },
    remove: { type: 'array', items: { id: true }, minItems: 1, maxItems: LINES_MAX, description: 'Flats to take off first, by id; their rooms stay, in no flat.', examples: [['A1']] },
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), flats: listSchema(FLAT_DONE), removed: listSchema(STRING) } },
  run(args, context) {
    const one = flatOf(args)
    const add = [...(one === null ? [] : [one]), ...linesOf((args['lines'] as string[] | undefined) ?? [])]
    return writeChange(context, args, (survey) => groupFlat(survey, { add, remove: (args['remove'] as string[] | undefined) ?? [] }))
  },
}

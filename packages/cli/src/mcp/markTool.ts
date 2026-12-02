/**
 * `grid_mark_source` (WRT-107): where a part's values came from, given, measured, scanned or
 * assumed, set in the plan's own `marks` (C8), or taken off: parts by id from the call's own
 * arguments, or many as rooms text's mark lines (`lines`), read by rooms text's own reading
 * (`rooms/marks.ts`). The change is `edit/marks.ts`, written through `writeChange` as every change
 * is. Like a fact, a mark changes no part of the building: the tool comes after `grid_record_taped`.
 */
import { markOfLine } from '@ongrid/floorplan/rooms'
import { MARK_SOURCES, type MarkedPart, type MarkSource } from '@ongrid/floorplan/types/floorplan'
import { markSources, type MarkAsked } from '../edit/marks'
import { DECIMAL_IN_ARG, listSchema, NUMBER, objectSchema, PLAN_ARG, STRING, ToolRefusal, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

export const MARK_SOURCE_TOOL_NAME = 'grid_mark_source'

/** The most parts and lines one call takes, and the longest line. */
const PARTS_MAX = 500
const LINE_MAX = 400

/** The kinds a call names a part by: a door or a window is an opening. */
const KINDS: Readonly<Record<string, MarkedPart>> = { room: 'room', door: 'opening', window: 'opening', opening: 'opening', wall: 'wall', floor: 'floor', item: 'item' }
/** Every value a mark can be on, of any part: each part's own are checked by the plan's schema. */
const VALUES = ['name', 'use', 'height', 'floorOffset', 'type', 'offset', 'width', 'sill', 'hinge', 'swing', 'start', 'end', 'thickness', 'kind', 'level', 'elevation', 'slab', 'at', 'size', 'turn']

/** The parts the call's own arguments mark, or none. */
function partsOf(args: Record<string, unknown>): MarkAsked[] {
  const parts = (args['parts'] as string[] | undefined) ?? []
  const source = args['source'] as MarkSource | 'none' | undefined
  if (parts.length === 0) {
    const given = ['kind', 'values', 'source', 'within'].filter((key) => args[key] !== undefined)
    if (given.length > 0) throw new ToolRefusal(`${given.join(', ')} ${given.length === 1 ? 'goes' : 'go'} with parts: name the parts by id, or write mark lines.`)
    return []
  }
  if (source === undefined) throw new ToolRefusal('Give source: where the values came from (given, measured, scanned or assumed), or none to take the marks off.')
  const kind = args['kind'] === undefined ? null : KINDS[args['kind'] as string]!
  const values = (args['values'] as string[] | undefined) ?? []
  const within = args['within'] as number | undefined
  if (source === 'none' && within !== undefined) throw new ToolRefusal('within goes with a source, not with none.')
  return parts.map((id, k) => ({
    part: kind,
    id,
    mark: source === 'none' ? null : { source, values, ...(within === undefined ? {} : { within }) },
    ...(source === 'none' ? { values } : {}),
    from: `parts[${k}]`,
  }))
}

/** Each of `lines` read as rooms text reads a mark line, its refusal naming the line. */
function linesOf(lines: readonly string[]): MarkAsked[] {
  return lines.map((line, k) => {
    const from = `lines[${k}]`
    try {
      const words = markOfLine(line)
      return { part: words.part, id: words.id, mark: words, from }
    } catch (error) {
      if (error instanceof Error && /^rooms\//.test(String((error as { code?: unknown }).code))) throw new ToolRefusal(`${from}: ${error.message.replace(/^./, (c) => c.toLowerCase())}`)
      throw error
    }
  })
}

const MARKED = objectSchema({ part: STRING, id: STRING, value: STRING, source: STRING, tolerance: NUMBER }, ['part', 'id', 'source'])

export const markSourceTool: GridTool = {
  name: MARK_SOURCE_TOOL_NAME,
  title: 'Mark where values came from',
  hint: 'change-plan',
  description:
    'Use this when the person says where a size or a place came from: a room\'s size guessed from a photo or a sketch ("about 4 by 3"), a door width measured on site, a ceiling height they gave, a wall scanned. '
    + 'It keeps the mark in the plan\'s marks: assumed parts are drawn dashed in the working look and listed by grid_check for the person to confirm; given, measured and scanned say how far a figure can be trusted, within its give-or-take. '
    + 'Give parts by id with source (given, measured, scanned, assumed, or none to take marks off), values when it is not the whole part (a room\'s height, a door\'s width or offset, a wall\'s thickness), kind when an id names two kinds, and within in metres; or many as lines, each a rooms text mark line: mark room kitchen assumed; mark door d1 measured width within 0.005. A new mark replaces the part\'s mark on the same value. '
    + 'Do not use to change the figure itself: write the rooms again (grid_write_rooms), or grid_set. Rooms text writes the same marks at the end of a room, door or window line. It replaces the plan file unless out is given.',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    parts: { type: 'array', items: { id: true }, minItems: 1, maxItems: PARTS_MAX, description: 'The parts to mark, by id: rooms, doors, windows, walls, floors or items.', examples: [['kitchen', 'd1']] },
    kind: { type: 'string', enum: Object.keys(KINDS), description: 'Which kind of part the ids name, when an id is used by two kinds.', examples: ['room', 'door'] },
    values: { type: 'array', items: { enum: VALUES }, minItems: 1, maxItems: VALUES.length, description: 'The values the mark is on; left out, the whole part (a room\'s size and place). A room: name, use, height, floorOffset; a door or window: type, offset, width, height, sill, hinge, swing; a wall: start, end, thickness, height, kind.', examples: [['width'], ['height']] },
    source: { type: 'string', enum: [...MARK_SOURCES, 'none'], description: 'Where the values came from; none takes the part\'s marks off (those on values, when values is given).', examples: ['assumed', 'measured'] },
    within: { type: 'number', length: true, minimum: 0.0001, maximum: 10, description: 'How sure it is, give or take, in metres, on a length.', examples: [0.05] },
    lines: { type: 'array', items: { maxLength: LINE_MAX }, minItems: 1, maxItems: PARTS_MAX, description: 'Many marks at once, each a rooms text line: mark <room|door|window|opening|wall|floor|item> <id> <given|measured|scanned|assumed> [<value> ...] [within <m>].', examples: [['mark room kitchen assumed', 'mark door d1 measured width within 0.005']] },
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), marked: listSchema(MARKED), count: NUMBER } },
  run(args, context) {
    const asked = [...partsOf(args), ...linesOf((args['lines'] as string[] | undefined) ?? [])]
    return writeChange(context, args, (survey) => markSources(survey, asked))
  },
}

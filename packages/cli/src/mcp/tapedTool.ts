/**
 * `grid_record_taped` (WRT-97): lengths taped on site recorded in the plan's own `taped` list
 * (C15), by a room's side or between two of its corners, or taken off by id or by place. One entry
 * from the call's own arguments, or many as rooms text lines (`lines`), read by rooms text's own
 * reading (`rooms/taped.ts`). The change is `edit/taped.ts`, written through `writeChange` as every
 * change is, so the answer carries the table of each length taped against drawn. Like a fact, a
 * taped length changes no part of the building: the tool comes after `grid_set_facts`.
 */
import { rawTapedOf, tapedOfLine, type TapedWords } from '@ongrid/floorplan/rooms'
import type { Taped } from '@ongrid/floorplan/types/floorplan'
import { recordTaped } from '../edit/taped'
import { DECIMAL_IN_ARG, listSchema, NUMBER, objectSchema, PLAN_ARG, STRING, ToolRefusal, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

export const RECORD_TAPED_TOOL_NAME = 'grid_record_taped'

/** The most lines and removals one call takes, the longest line and the longest side or corner word. */
const LINES_MAX = 500
const LINE_MAX = 2000
const WORD_MAX = 60

/** The one entry the call's own arguments give, or null when they give none. */
function entryOf(args: Record<string, unknown>): TapedWords | null {
  const text = (key: string): string | undefined => args[key] as string | undefined
  const given = ['side', 'from', 'to', 'length', 'within', 'id'].filter((key) => args[key] !== undefined)
  const room = text('room')
  if (room === undefined) {
    if (given.length > 0) throw new ToolRefusal(`${given.join(', ')} ${given.length === 1 ? 'describes' : 'describe'} one taped length: give its room too, or write it as one of lines.`)
    return null
  }
  const length = args['length'] as number | undefined
  if (length === undefined) throw new ToolRefusal('A taped length needs its length: the metres taped, or text with its unit (4215 mm).')
  const side = text('side')
  const [from, to] = [text('from'), text('to')]
  if ((side === undefined) === (from === undefined && to === undefined)) throw new ToolRefusal('Give side, the side taped along, or from and to, the two corners taped between: one or the other.')
  if (side === undefined && (from === undefined || to === undefined)) throw new ToolRefusal('A length taped between corners needs both, from and to.')
  return {
    room,
    ...(side === undefined ? { from: from!, to: to! } : { side }),
    length,
    ...(args['within'] === undefined ? {} : { within: args['within'] as number }),
    ...(text('id') === undefined ? {} : { id: text('id')! }),
  }
}

/** Each of `lines` read as rooms text reads it, its refusal naming the line. */
function linesOf(lines: readonly string[]): Array<{ words?: TapedWords; raw?: Taped; from: string }> {
  return lines.map((line, k) => {
    const from = `lines[${k}]`
    try {
      const raw = /^\s*raw\s+taped\b\s*(.*)$/.exec(line)
      return raw !== null ? { raw: rawTapedOf(raw[1]!), from } : { words: tapedOfLine(line), from }
    } catch (error) {
      if (error instanceof Error && /^rooms\//.test(String((error as { code?: unknown }).code))) throw new ToolRefusal(`${from}: ${error.message.replace(/^./, (c) => c.toLowerCase())}`)
      throw error
    }
  })
}

const RECORDED = objectSchema(
  // WRT-107: and a reading's kind, its unit, an angle's corner, a side's outside face and an overall's faces.
  { place: NUMBER, id: STRING, room: STRING, kind: STRING, wall: STRING, outside: { type: 'boolean' }, from: listSchema(STRING), to: listSchema(STRING), corner: listSchema(STRING), faces: listSchema(objectSchema({ room: STRING, wall: STRING, outside: { type: 'boolean' } }, ['room', 'wall'])), length: NUMBER, tolerance: NUMBER, unit: STRING },
  ['place', 'room', 'length']
)

export const recordTapedTool: GridTool = {
  name: RECORD_TAPED_TOOL_NAME,
  title: 'Record lengths taped on site',
  hint: 'change-plan',
  description:
    'Use this when the person or a survey gives lengths measured on site with a tape or a laser: a room\'s side ("the kitchen is 4.215 along its north wall"), a diagonal ("corner to corner 5.12"), any corner to any corner. '
    + 'It keeps each in the plan\'s taped list, beside the drawing: nothing is drawn or placed from it, and every change and grid_check set each one against the drawing, taped against drawn, agreeing within its own tolerance (within) or Grid\'s. '
    + 'Give one by room and side (north, or north.2 when more than one of the room\'s sides faces north, counted from the west, then the south) or by from and to, two corners (ne, nw, se, sw, or two sides with a slash, north.2/east), with length; or many as lines, each a rooms text line: taped kitchen north 4.215; taped kitchen sw to ne 5.12 within 0.01 id d1; raw taped {...} with the walls by id. Lines take every kind of reading: a height (taped kitchen height 2.45), an angle at a corner in degrees (taped kitchen angle sw 90), a side along its wall\'s outside face, past every room on it (taped kitchen south outside 12.4), an overall across two faces of one room or two (taped overall kitchen west to living east outside 9.8); each keeps the unit its length was written in (4215mm). remove takes entries off by id or by place (#2), replace takes off every one first. '
    + 'It answers with each entry recorded, the wall or corners it names, and the table of each taped length against the drawing. '
    + 'Do not use to move the walls to the tape: write the rooms again (grid_write_rooms), a wall line with face <room> to place that wall by the face the tape ran along, so a thickness changed later grows away from the room. Rooms text writes the same taped lines. It replaces the plan file unless out is given. Lengths are metres, or text with their unit.',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    room: { type: 'string', id: true, description: 'One entry: the room it was taped in, by id.', examples: ['kitchen'] },
    side: { type: 'string', maxLength: WORD_MAX, description: 'The side of the room taped along, its whole inside face corner to corner: north, south, east or west (ne and the like for an angled side), north.2 when more than one faces north.', examples: ['north', 'east.2'] },
    from: { type: 'string', maxLength: WORD_MAX, description: 'In place of side: the corner the tape ran from: ne, nw, se, sw, or the two sides that meet there with a slash.', examples: ['sw', 'north.2/east'] },
    to: { type: 'string', maxLength: WORD_MAX, description: 'The corner the tape ran to, written as from is.', examples: ['ne'] },
    length: { type: 'number', length: true, minimum: 0.001, maximum: 10_000, description: 'The length taped, in metres, or text with its unit.', examples: [4.215] },
    within: { type: 'number', length: true, minimum: 0.0001, maximum: 10, description: 'How far the drawing may be from this length and agree; Grid\'s own when left out.', examples: [0.01] },
    id: { type: 'string', id: true, description: 'The entry\'s own id, for the person\'s reference and for remove.', examples: ['d1'] },
    lines: { type: 'array', items: { maxLength: LINE_MAX }, minItems: 1, maxItems: LINES_MAX, description: 'Many entries at once, each a rooms text line: taped <room> <side> [outside] <length> [within <m>] [id <id>]; taped <room> <corner> to <corner> <length> ...; taped <room> height <length> ...; taped <room> angle <corner> <degrees> ...; taped overall <room> <side> [outside] to <room> <side> [outside] <length> ...; raw taped {...}, the record as the plan keeps it.', examples: [['taped kitchen north 4.215', 'taped kitchen sw to ne 5.12 id d1']] },
    remove: { type: 'array', items: { maxLength: WORD_MAX }, minItems: 1, maxItems: LINES_MAX, description: 'Entries to take off first, by id or by place in the list from 1 (#2).', examples: [['d1', '#2']] },
    replace: { type: 'boolean', description: 'Take off every taped length the plan keeps before recording these.', examples: [true] },
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), recorded: listSchema(RECORDED), removed: listSchema(STRING) } },
  run(args, context) {
    const entry = entryOf(args)
    const add = [...(entry === null ? [] : [{ words: entry, from: 'The entry' }]), ...linesOf((args['lines'] as string[] | undefined) ?? [])]
    return writeChange(context, args, (survey) => recordTaped(survey, { add, remove: (args['remove'] as string[] | undefined) ?? [], replace: args['replace'] === true }))
  },
}

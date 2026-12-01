/**
 * WRT-96: `grid_respace_row`: a row of rooms written with a `rooms` line given a new count. The plan
 * is read back as rooms text (`describeRooms`), the row's line given the count
 * (`respaceRoomRow`, in the core), and the text written as `grid_write_rooms` writes it, so the
 * plan, its stamp and its change log are the write's. The answer is the width each room gets, the
 * row's length and what the new count breaks; a text the new count breaks is refused, and nothing
 * is written.
 */
import { REPEAT_MAX, respacedLines, respaceRoomRow, RESPACE_KEEPS, RowRefused, type RespaceKeep, type RoomRowFigures } from '@ongrid/floorplan/rooms'
import { english, said } from '@ongrid/floorplan/messages'
import { describeRooms } from '../command/describe'
import { RoomsRefused, writeRoomsIntoProject } from '../command/write'
import { asRefusal, listSchema, NUMBER, objectSchema, PLAN_ARG, readPlan, STRING, ToolRefusal, type GridTool } from './toolkit'

const FIGURES = {
  type: ['object', 'null'],
  properties: { count: NUMBER, width: NUMBER, depth: NUMBER, length: NUMBER, fill: { type: ['number', 'null'], description: 'The length the row fills, in metres; null when each room has its own width.' }, rooms: listSchema(STRING) },
  required: ['count', 'width', 'depth', 'length', 'fill', 'rooms'],
}

const figuresOf = (f: RoomRowFigures | null): Record<string, unknown> | null =>
  f === null ? null : { count: f.count, width: f.width, depth: f.depth, length: f.length, fill: f.fill, rooms: [...f.rooms] }

export const respaceRowTool: GridTool = {
  name: 'grid_respace_row',
  title: 'Give a row of rooms a new count',
  hint: 'change-plan',
  description:
    'Use this when a row of rooms written with a rooms line (rooms <id> <n> ...) is to hold more or fewer rooms: "make it 26 cubicles", "two more bedrooms along the hall", "how wide is each classroom with seven?". '
    + 'Give row, the row\'s id, and count. A row that fills a length (fill <length> or fill <room>) keeps it, so each room comes out narrower or wider; a row of stated widths keeps them, so the row comes out longer or shorter. keep=width or keep=length says otherwise. '
    + 'The answer gives the width each room gets, its depth and the row\'s length, before and after, and what the new count breaks: each line naming a room the row no longer has, a row running past the room it is placed beside, rooms narrower than before, and every problem of the text. A text the count breaks is refused that way, and nothing is written. dry_run=true measures the count and writes nothing. '
    + 'The rooms keep their ids (<id>-1, <id>-2 and on), so a row that grows keeps every room it had. Do not use for a row written room by room or as a repeated unit (change its lines with grid_write_rooms), nor for a row of items (grid_add_item with repeat). Lengths are metres.',
  args: {
    plan: PLAN_ARG,
    row: { type: 'string', id: true, required: true, description: 'The row\'s id: the word after rooms on its line.', examples: ['cub'] },
    count: { type: 'number', required: true, minimum: 1, maximum: REPEAT_MAX, description: 'How many rooms the row is to hold, a whole number.', examples: [26] },
    keep: { type: 'string', enum: [...RESPACE_KEEPS], description: 'width: each room keeps its width and the row grows or shrinks; length: the row keeps its length and each room narrows or widens. Left out, what the row\'s line says: a row that fills a length keeps it.', examples: ['width'] },
    dry_run: { type: 'boolean', description: 'true to measure the new count and write nothing. false when left out.', examples: [true] },
  },
  outputSchema: objectSchema({
    written: STRING,
    dryRun: { type: 'boolean' },
    row: { type: 'string', description: 'The row given the new count, by its id.' },
    count: NUMBER,
    rows: listSchema(objectSchema({ line: NUMBER, floor: { type: ['string', 'null'] }, before: FIGURES, after: FIGURES })),
    breaks: { ...listSchema(STRING), description: 'What the new count breaks, one sentence each: a line naming a room the row no longer has, rooms narrower, a row longer, and every problem of the text.' },
  }),
  run(args, context) {
    const { project, file, loaded } = readPlan(context, args['plan'])
    const row = args['row'] as string
    const count = args['count'] as number
    if (!Number.isInteger(count)) throw new ToolRefusal(`count is a whole number of rooms, not ${count}. Nothing was written.`)
    const keep = args['keep'] as RespaceKeep | undefined
    let done: ReturnType<typeof respaceRoomRow>
    try {
      done = respaceRoomRow(describeRooms(loaded), row, count, keep === undefined ? {} : { keep })
    } catch (error) {
      if (error instanceof RowRefused) throw new ToolRefusal(`${error.message} Nothing was written.`, { cause: error })
      throw error
    }
    const lines = respacedLines(done, count)
    if (done.result.plan === null) throw new ToolRefusal([...lines, ...done.breaks, 'Nothing was written, and the plan is as it was.'].join('\n'))
    try {
      const written = writeRoomsIntoProject(project, done.text, file, { brief: true, dryRun: args['dry_run'] === true })
      // The write's own answer in short: what was written, the plan before and after, the doors that
      // join other rooms, the drawing's new problems and what grid_check lists; the rooms are said above.
      const t = written.toLookAt
      const short = [
        written.lines[0]!,
        ...(written.verdict === null ? [] : [written.verdict]),
        ...written.doors,
        ...written.drawingProblems.new.map((p) => `${p.code} ${p.id}: ${p.message}`),
        english(said('write.toLookAt', { before: t.before, after: t.after, drawingBefore: written.drawingProblems.before, drawingAfter: written.drawingProblems.after })),
      ]
      return {
        text: [...lines, ...done.breaks, ...short].join('\n'),
        data: {
          written: written.written,
          dryRun: written.dryRun,
          row,
          count,
          rows: done.rows.map((r) => ({ line: r.line, floor: r.after?.floor ?? r.before?.floor ?? null, before: figuresOf(r.before), after: figuresOf(r.after) })),
          breaks: [...done.breaks],
        },
      }
    } catch (error) {
      if (error instanceof RoomsRefused) throw new ToolRefusal(error.message, { cause: error })
      throw asRefusal(error)
    }
  },
}

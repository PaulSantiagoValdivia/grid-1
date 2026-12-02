/**
 * HND-11 (lab WR-14): the lengths taped on site against the drawing, as a table, after every run:
 * `grid check`, `grid_check` and the answer of every change to the plan (the edit tools, `grid
 * edit`, `grid_write_rooms` and `grid write`), as BRF-1's brief lines ride on a change's answer.
 * The rows are `tapedLengths`' from the plan as it now is; their wording is the record's
 * (`tapedWhatSaid`, `tapedMissingSaid`), so the table and the lines say the same. MSG-11: its
 * words are `report.taped.*`, in the report's language (`grid check`, `grid_check`); a change's
 * answer, not moved yet, says them in English.
 */
import { fixedText, tapedLengths, tapedMissingSaid, tapedWhatSaid, type FloorPlan, type TapedRow } from '@ongrid/floorplan/geometry'
import { num } from '@ongrid/floorplan/messages'
import { t, tv } from '../command/words'
import { BOOLEAN, NULLABLE_NUMBER, NULLABLE_STRING, NUMBER, STRING, listSchema, objectSchema } from '../mcp/toolkit'

/** How many rows a change's answer lists, the ones that differ first; `grid check` lists them all. */
export const TAPED_ROWS_IN_AN_EDIT = 12

/** A row as a tool's data gives it. */
export const TAPED_OUTPUT = listSchema(
  objectSchema(
    {
      id: NULLABLE_STRING,
      room: STRING,
      roomName: STRING,
      floor: STRING,
      what: STRING,
      kind: STRING,
      unit: NULLABLE_STRING,
      walls: listSchema(STRING),
      outsideFaces: listSchema(BOOLEAN),
      taped: NUMBER,
      drawn: NULLABLE_NUMBER,
      off: NULLABLE_NUMBER,
      within: NUMBER,
      state: STRING,
      missing: STRING,
      missingWalls: listSchema(STRING),
    },
    ['id', 'room', 'roomName', 'floor', 'what', 'kind', 'unit', 'walls', 'taped', 'drawn', 'off', 'within', 'state']
  )
)

const m = (value: number): string => t('issue.part.metres', { n: num(fixedText(value, 3)) })
/** WRT-107: a row's figure, in metres or, for an angle, degrees to the tenth. */
const figure = (row: Pick<TapedRow, 'kind'>, value: number): string => (row.kind === 'angle' ? t('line.part.taped.degrees', { n: num(fixedText(value, 1)) }) : m(value))
/** Drawn less taped, to the millimetre (an angle to the tenth of a degree), signed unless it is none: `+0.082`, `-0.105`, `0.000`. */
const offText = (off: number, places = 3): string => {
  const text = fixedText(Math.abs(off), places)
  return tv(num(Number(text) === 0 ? text : `${off > 0 ? '+' : '-'}${text}`))
}

/** The plan's taped lengths against the drawing; empty for a plan that keeps none. */
export function tapedRows(plan: FloorPlan): TapedRow[] {
  return (plan.taped ?? []).length === 0 ? [] : tapedLengths(plan)
}

/** The heading's count: `5; 1 differs, 1 not measured`. */
function countText(rows: readonly TapedRow[]): string {
  const differ = rows.filter((row) => row.state === 'differs').length
  const missing = rows.filter((row) => row.state === 'not-measured').length
  const differs = t(differ === 0 ? 'report.taped.differ.none' : differ === 1 ? 'report.taped.differ.one' : 'report.taped.differ.many', { count: differ })
  return missing === 0 ? t('report.taped.count', { total: rows.length, differ: differs }) : t('report.taped.count.missing', { total: rows.length, differ: differs, missing })
}

/**
 * The table, a heading and a row each, the columns lined up, or no line for a plan that keeps no
 * taped length. With `max`, the rows that differ or cannot be measured come first, and the rest
 * are counted after the last row shown.
 */
export function tapedTable(rows: readonly TapedRow[], options: { readonly max?: number } = {}): string[] {
  if (rows.length === 0) return []
  const order = options.max === undefined ? [...rows] : [...rows].sort((a, b) => rank(a) - rank(b) || a.index - b.index)
  const shown = options.max === undefined ? order : order.slice(0, options.max)
  const cells = shown.map((row) => [
    t('report.taped.row', { room: row.roomName, what: tapedWhatSaid(row) }),
    figure(row, row.taped),
    row.drawn === null ? '-' : figure(row, row.drawn),
    row.off === null ? '-' : offText(row.off, row.kind === 'angle' ? 1 : 3),
    row.state === 'not-measured' ? t('report.taped.state.not-measured', { why: tapedMissingSaid(row) ?? '' }) : t(`report.taped.state.${row.state}`, { within: figure(row, row.within) }),
  ])
  const head = [t('report.taped.column.what'), t('report.taped.column.taped'), t('report.taped.column.drawn'), t('report.taped.column.off'), '']
  const width = head.map((_, k) => Math.max(head[k]!.length, ...cells.map((cell) => cell[k]!.length)))
  const pad = (cell: readonly string[]): string => `  ${cell.map((text, k) => (k === cell.length - 1 ? text : k === 0 ? text.padEnd(width[k]!) : text.padStart(width[k]!))).join('  ')}`.trimEnd()
  const lines = [t('report.taped.heading', { count: countText(rows) }), pad(head), ...cells.map(pad)]
  const hidden = order.slice(shown.length)
  const hiddenOff = hidden.filter((row) => row.state !== 'agrees').length
  if (hidden.length > 0) lines.push(`  ${hiddenOff === 0 ? t('report.taped.more.agree', { count: hidden.length }) : t('report.taped.more.off', { count: hidden.length, off: hiddenOff })}`)
  return lines
}

const rank = (row: TapedRow): number => (row.state === 'differs' ? 0 : row.state === 'not-measured' ? 1 : 2)

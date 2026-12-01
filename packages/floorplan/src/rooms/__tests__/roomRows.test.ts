/**
 * WRT-96: a row of rooms by count, written as one `rooms` line: cubicles along a corridor, bedrooms
 * on each side of a hall, by a width each or filling a strip; read back as the line while it still
 * writes the plan; and respaced to a new count, answered with the width each room gets and what
 * the new count breaks.
 */
import { describe, expect, it } from 'vitest'
import { safeParseFloorPlan, statedOpening, statedWall, type FloorPlan } from '../../types/floorplan'
import { compileRoomsText, type RoomsResult } from '../compile'
import { readRoomsText } from '../read'
import { stampFor } from '../stamp'
import { respacedLines, respaceRoomRow, RowRefused } from '../respace'

const WALLS = 'walls outside 0.3 inside 0.1 height 2.7'
const CORRIDOR = 'room corridor "Corridor" corridor 55.4 x 2 at 0,0'
const write = (...lines: string[]): RoomsResult => compileRoomsText([WALLS, ...lines].join('\n'))
const ok = (...lines: string[]): RoomsResult => {
  const result = write(...lines)
  expect(result.problems).toEqual([])
  return result
}
const room = (result: RoomsResult, id: string) => result.rooms.find((r) => r.id === id)!
const refused = (...lines: string[]): { code: string; message: string } => {
  const result = write(...lines)
  expect(result.plan).toBeNull()
  return result.problems[0]!
}

describe('a row of rooms by count (WRT-96)', () => {
  it('writes twenty cubicles of a stated width along a corridor, each with its door to it', () => {
    const result = ok(CORRIDOR, 'rooms cub 20 "Cubicle {n}" - 2.6 x 3 north of corridor, door to corridor 0.9 wide')
    const ids = Array.from({ length: 20 }, (_, k) => `cub-${k + 1}`)
    expect(result.rooms.filter((r) => r.id.startsWith('cub-')).map((r) => r.id)).toEqual(ids)
    expect(room(result, 'cub-1').name).toBe('Cubicle 1')
    expect(room(result, 'cub-20').name).toBe('Cubicle 20')
    for (const id of ids) {
      expect(room(result, id).width).toBeCloseTo(2.6, 6)
      expect(room(result, id).depth).toBeCloseTo(3, 6)
    }
    // Each door is between its cubicle and the corridor, centred on the cubicle.
    const doors = result.plan!.openings.filter((o) => o.id.endsWith('-door'))
    expect(doors.map((o) => o.id)).toEqual(ids.map((id) => `${id}-door`))
    expect(new Set(doors.map((o) => o.wall))).toEqual(new Set(['w-corridor-north']))
    expect(doors[1]!.offset - doors[0]!.offset).toBeCloseTo(2.7, 6)
    // 20 rooms and 19 walls between them: 53.9 m, said once with the doors' guesses folded into one line.
    expect(result.roomRows).toEqual([expect.objectContaining({ line: 3, row: 'cub', count: 20, runs: 'east', width: 2.6, depth: 3, length: 53.9, fill: null, size: 2.6 })])
    expect(result.guesses[0]).toBe("Line 3: row 'cub' is 20 rooms, 'cub-1' to 'cub-20', running east: each 2.60 m wide and 3.00 m deep inside, 53.90 m in all.")
    expect(result.guesses.filter((g) => g.includes('cub-') && g.includes('did not say everything'))).toEqual([
      "Line 3: door 'cub-1-door' to 'cub-20-door' (20) did not say everything, so: opens into 'corridor'; hinged at the jamb nearer the wall's start.",
    ])
  })

  it('fills a corridor with 26 cubicles open to it, working the width out with the walls between', () => {
    const result = ok(CORRIDOR, 'rooms cub 26 "Cubicle" - * x 3 north of corridor fill corridor open to corridor')
    // 26 rooms and 25 walls of 0.1 m fill 55.4 m: (55.4 - 2.5) / 26 each.
    const width = (55.4 - 2.5) / 26
    expect(room(result, 'cub-1').width).toBeCloseTo(width, 6)
    expect(room(result, 'cub-26').name).toBe('Cubicle 26')
    const row = result.roomRows![0]!
    expect(row.length).toBeCloseTo(55.4, 3)
    expect(row.fill).toBe(55.4)
    // Open to the corridor: no wall between any cubicle and it.
    const plan = safeParseFloorPlan(result.plan)!
    expect(plan.walls.some((w) => w.id === 'w-corridor-north')).toBe(false)
    expect(result.guesses[0]).toContain('running east to fill 55.40 m: each 2.03 m wide')
  })

  it('writes a double-loaded hall: a row each side, the south one running west, and names a row by its id', () => {
    const result = ok(
      'room hall "Hall" corridor 30 x 1.8 at 0,0',
      'rooms n 8 "Bedroom {n}" bedroom * x 3.6 north of hall fill 30 door to hall 0.85 wide, 0.2 from west, opens into n',
      'rooms s 8 "Bedroom S{n}" bedroom * x 3.6 south of hall runs west fill hall door to hall 0.85 wide',
      'room stair "Stair" stair 3 x 5.2 east of n align south'
    )
    const width = (30 - 0.7) / 8
    expect(room(result, 'n-1').width).toBeCloseTo(width, 6)
    // The south row starts at the hall's east end and runs west.
    const plan = safeParseFloorPlan(result.plan)!
    const door = (id: string) => plan.openings.find((o) => o.id === id)!
    const south = plan.walls.find((w) => w.id === door('s-1-door').wall)!
    const east = south.end[0] > south.start[0] ? 1 : -1
    expect(east * (door('s-1-door').offset - door('s-8-door').offset)).toBeGreaterThan(20)
    // Each north door opens into its own bedroom.
    expect(plan.openings.find((o) => o.id === 'n-3-door')).toBeDefined()
    expect(result.guesses.some((g) => g.includes("'n-1-door' to 'n-8-door'") && !g.includes('opens into'))).toBe(true)
    // `east of n` is east of the whole row.
    expect(room(result, 'stair')).toBeDefined()
    expect(result.roomRows!.map((r) => [r.row, r.runs])).toEqual([['n', 'east'], ['s', 'west']])
  })

  it('runs north from a room it is placed east of, and keeps a stated size measured to the centre lines', () => {
    const result = ok('room spine "Spine" corridor 2 x 40 at 0,0', 'rooms c 5 "Class {n}" classroom 7.2 x 8 centre east of spine door to spine 1 wide')
    expect(result.roomRows![0]).toMatchObject({ runs: 'north', count: 5, size: 8 })
    // A room between two others has half an inside wall off each end; the first has half an outside wall at its south.
    expect(room(result, 'c-2').depth).toBeCloseTo(8 - 0.1, 6)
    expect(room(result, 'c-1').depth).toBeCloseTo(8 - 0.15 - 0.05, 6)
  })

  it('refuses a row it cannot write, saying why', () => {
    expect(refused(CORRIDOR, 'rooms cub many "Cubicle" - 2 x 3 north of corridor').message).toContain("'many' is not how many rooms the row has")
    expect(refused(CORRIDOR, 'rooms cub 0 "Cubicle" - 2 x 3 north of corridor').code).toBe('rooms/syntax')
    expect(refused(CORRIDOR, 'rooms cub 501 "Cubicle" - 2 x 3 north of corridor').message).toContain('from 1 to 500')
    expect(refused(CORRIDOR, 'rooms cub 4 "Cubicle" - * x 3 north of corridor').code).toBe('rooms/size')
    expect(refused(CORRIDOR, 'rooms cub 4 "Cubicle" - 2 x 3 north of corridor fill 20').message).toContain("Write that size '*'")
    expect(refused(CORRIDOR, 'rooms cub 4 "Cubicle" - 2 x 3 north of corridor runs north').message).toContain('so it runs east or west along it')
    expect(refused(CORRIDOR, 'rooms cub 4 "Cubicle" - 2 x 3 inside corridor corner ne').message).toContain("cannot be cut out of a room's corner")
    expect(refused(CORRIDOR, 'rooms corridor 4 "Cubicle" - 2 x 3 north of corridor').code).toBe('rooms/duplicate-id')
    expect(refused(CORRIDOR, 'rooms cub 4 "Cubicle" - * x 3 north of corridor fill 0.2').message).toContain('cannot fill 0.20 m')
    expect(refused(CORRIDOR, 'rooms cub 4 "Cubicle"').code).toBe('rooms/syntax')
    expect(refused(CORRIDOR, 'unit u', '  rooms cub 4 "Cubicle" - 2 x 3 at 0,0', 'end', 'place u as a north of corridor').code).toBe('rooms/syntax')
  })

  it('is read back as the line while it still writes the plan', () => {
    const text = [WALLS, CORRIDOR, 'rooms cub 20 "Cubicle {n}" - 2.6 x 3 north of corridor, door to corridor 0.9 wide'].join('\n')
    const result = compileRoomsText(text)
    const plan = safeParseFloorPlan(result.plan)!
    const file: FloorPlan = safeParseFloorPlan({ ...plan, walls: plan.walls.map(statedWall), openings: plan.openings.map(statedOpening), written: stampFor(plan, text) })!
    const reading = readRoomsText(file)
    expect(reading.kept).toBe(true)
    expect(reading.text).toContain('rooms cub 20 "Cubicle {n}" - 2.6 x 3 north of corridor, door to corridor 0.9 wide')
  })
})

describe('a row respaced to a new count (WRT-96)', () => {
  const TEXT = [WALLS, CORRIDOR, 'rooms cub 20 "Cubicle {n}" - * x 3 north of corridor fill corridor door to corridor 0.9 wide'].join('\n')

  it('narrows a row that fills its corridor, and says the width each room gets', () => {
    const done = respaceRoomRow(TEXT, 'cub', 26)
    expect(done.text.split('\n')[2]).toBe('rooms cub 26 "Cubicle {n}" - * x 3 north of corridor fill corridor door to corridor 0.9 wide')
    expect(done.result.plan).not.toBeNull()
    expect(done.rows[0]!.before!.count).toBe(20)
    expect(done.rows[0]!.after!.width).toBeCloseTo((55.4 - 2.5) / 26, 3)
    expect(respacedLines(done, 26)).toEqual(["Line 3: row 'cub' from 20 to 26 rooms: each 2.03 m wide (was 2.67 m) and 3.00 m deep, 55.40 m in all (was 55.40 m)."])
    expect(done.breaks).toEqual(["Line 3: each room of row 'cub' is 2.03 m wide now, 0.64 m narrower than before."])
  })

  it('keeps each room as wide as it was when asked, and the row runs past its corridor', () => {
    const done = respaceRoomRow(TEXT, 'cub', 26, { keep: 'width' })
    expect(done.text.split('\n')[2]).toBe('rooms cub 26 "Cubicle {n}" - 2.6750 x 3 north of corridor door to corridor 0.9 wide'.replace('2.6750', String(Math.round(((55.4 - 1.9) / 20) * 10000) / 10000)))
    expect(done.rows[0]!.after!.width).toBeCloseTo(done.rows[0]!.before!.width, 3)
    expect(done.breaks.some((b) => b.includes('m longer than before'))).toBe(true)
    expect(done.result.warnings.map((w) => w.code)).toContain('rooms/row-overrun')
    expect(done.breaks.some((b) => b.includes('corridor'))).toBe(true)
  })

  it('keeps a row of stated widths as long as it was when asked', () => {
    const text = [WALLS, CORRIDOR, 'rooms cub 20 "Cubicle {n}" - 2.6x3 north of corridor # the east wing'].join('\n')
    const done = respaceRoomRow(text, 'cub', 22, { keep: 'length' })
    expect(done.text.split('\n')[2]).toBe('rooms cub 22 "Cubicle {n}" - * x 3 fill 53.9 north of corridor # the east wing')
    expect(done.rows[0]!.after!.length).toBeCloseTo(53.9, 3)
    expect(done.rows[0]!.after!.width).toBeCloseTo((53.9 - 2.1) / 22, 3)
  })

  it('names each line that names a room the row no longer has, and the text is refused', () => {
    const text = [TEXT, 'item bed bed in cub-20 against north', 'window w in cub-19 north, centred, 1 wide'].join('\n')
    const done = respaceRoomRow(text, 'cub', 18)
    expect(done.breaks.slice(0, 2)).toEqual([
      "Line 4 names 'cub-20', which row 'cub' has no longer with 18 rooms: change or take out that line.",
      "Line 5 names 'cub-19', which row 'cub' has no longer with 18 rooms: change or take out that line.",
    ])
    expect(done.result.plan).toBeNull()
    expect(respacedLines(done, 18)[0]).toContain('is refused')
  })

  it('respaces the row on every floor that writes it', () => {
    const floor = (id: string, level: number): string[] => [`floor ${id} level ${level}`, CORRIDOR, 'rooms cub 6 "Room {n}" bedroom * x 3 north of corridor fill corridor']
    const text = [WALLS, ...floor('ground', 0), ...floor('first', 1)].join('\n')
    const done = respaceRoomRow(text, 'cub', 8)
    expect(done.rows.map((r) => [r.line, r.after?.count])).toEqual([[4, 8], [7, 8]])
  })

  it('refuses a row the text does not write, naming the ones it does, and a count that is none', () => {
    expect(() => respaceRoomRow(TEXT, 'bed', 4)).toThrow(new RowRefused("The rooms text writes no row 'bed'. The rows it writes: 'cub'."))
    expect(() => respaceRoomRow([WALLS, CORRIDOR].join('\n'), 'cub', 4)).toThrow(/writes no row of rooms/)
    expect(() => respaceRoomRow(TEXT, 'cub', 0)).toThrow(RowRefused)
    expect(() => respaceRoomRow(TEXT, 'cub', 2.5)).toThrow(/not 2.5/)
  })
})

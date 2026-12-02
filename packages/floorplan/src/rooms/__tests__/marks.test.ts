/**
 * WRT-107: where a value came from written in rooms text: at the end of a room, door or window
 * line, on a mark line, and given back by the read-back.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText, readRoomsText, stampFor } from '../index'
import { markOfLine, takeMarkWords } from '../marks'
import { parseFloorPlan, safeParseFloorPlan, statedWall, type FloorPlan } from '../../types/floorplan'
import { assumedValues } from '../../geometry/marks'

function written(text: string): { plan: FloorPlan; warnings: readonly { code: string; message: string }[]; guesses: readonly string[] } {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return { plan: parseFloorPlan(result.plan), warnings: result.warnings, guesses: result.guesses }
}

function refused(text: string): string {
  const result = compileRoomsText(text)
  expect(result.plan).toBeNull()
  return result.problems.map((p) => p.message).join('\n')
}

const FLAT = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room living "Living" living 5 x 4 at 0,0 assumed',
  'room bed "Bedroom" bedroom 3 x 4 east of living height 2.5 measured height within 0.01',
  'door d1 between living and bed, centred, 0.9 wide measured width offset within 0.005',
  'window w1 in living south, centred, 1.5 wide given',
]

describe('a mark at the end of a room or opening line', () => {
  it('marks the whole room, a value with its give-or-take, and an opening\'s values, in the order of their lines', () => {
    const { plan, guesses } = written(FLAT.join('\n'))
    expect(plan.marks).toEqual([
      { part: 'room', id: 'living', source: 'assumed' },
      { part: 'room', id: 'bed', value: 'height', source: 'measured', tolerance: 0.01 },
      { part: 'opening', id: 'd1', value: 'width', source: 'measured', tolerance: 0.005 },
      { part: 'opening', id: 'd1', value: 'offset', source: 'measured', tolerance: 0.005 },
      { part: 'opening', id: 'w1', source: 'given' },
    ])
    // The room's own words are read as before: its height stays its own.
    expect(plan.rooms.find((r) => r.id === 'bed')!.height).toBe(2.5)
    expect(assumedValues(plan).map((a) => [a.part, a.id])).toEqual([['room', 'living']])
    expect(guesses.some((g) => g.includes('5 marks of where values came from kept, 1 of them assumed'))).toBe(true)
  })

  it('sets a mark on the id a room written on a second floor takes', () => {
    const { plan } = written(['floor ground', 'room a "A" living 4 x 4 at 0,0', 'floor first level 1', 'room a "A" bedroom 4 x 4 at 0,0 assumed'].join('\n'))
    expect(plan.marks).toEqual([{ part: 'room', id: 'first-a', source: 'assumed' }])
  })

  it('marks the rooms of a unit by their placed ids', () => {
    const { plan } = written(['unit flat', 'room liv "Living" living 4 x 4 at 0,0 assumed', 'end', 'place flat as A at 0,0'].join('\n'))
    expect(plan.marks).toEqual([{ part: 'room', id: 'liv-A', source: 'assumed' }])
  })

  it('refuses a source word written anywhere but at the end, a value the part has not and a tolerance on a word', () => {
    expect(refused('room a "A" living 4 x 4 assumed at 0,0')).toMatch(/'assumed' says where the room's values came from and goes at the end of its line/)
    expect(refused('room a "A" living 4 x 4 at 0,0\ndoor d1 in a south, centred, 0.9 wide assumed colour')).toMatch(/'assumed' says where the door or window's values came from/)
    expect(refused('room a "A" living 4 x 4 at 0,0 assumed use within 0.1')).toMatch(/tolerance is on use, which is not a length/)
  })

  it('leaves a room id or a name that is a source word alone', () => {
    const { plan } = written(['room given "Given" living 4 x 4 at 0,0', 'room b "B" bedroom 3 x 4 east of given'].join('\n'))
    expect(plan.marks).toBeUndefined()
    expect(takeMarkWords(['room', 'b', 'B', 'bedroom', '3', 'x', '4', 'east', 'of', 'given'], 'room', 4, 1).mark).toBeNull()
  })
})

describe('a mark line', () => {
  it('marks a wall, a floor and a room by id, a room of the block it is under first', () => {
    const { plan, warnings } = written([...FLAT, 'wall living south id s-wall', 'mark wall s-wall assumed height', 'mark floor ground measured', 'mark room nowhere scanned within 0.02'].join('\n'))
    expect(plan.marks!.slice(5)).toEqual([
      { part: 'wall', id: 's-wall', value: 'height', source: 'assumed' },
      { part: 'floor', id: 'ground', source: 'measured' },
      { part: 'room', id: 'nowhere', source: 'scanned', tolerance: 0.02 },
    ])
    // A part the plan does not have is kept and said, as grid check says it.
    expect(warnings.filter((w) => w.code === 'rooms/mark').map((w) => w.message)).toEqual(["Line 9: the plan has no room 'nowhere'. The mark is kept, and grid check names it."])
  })

  it('is read the same by the tool, and refused with its form', () => {
    expect(markOfLine('mark door d1 assumed width within 0.05')).toEqual({ part: 'opening', id: 'd1', source: 'assumed', values: ['width'], within: 0.05 })
    expect(() => markOfLine('mark door d1 width assumed')).toThrow(/write mark <room\|door\|window\|opening\|wall\|floor\|item> <id> <given\|measured\|scanned\|assumed>/)
    expect(() => markOfLine('mark door d1 assumed colour')).toThrow(/'colour' is no value a door or window mark can be on/)
    expect(() => markOfLine('mark site s1 assumed')).toThrow(/write mark/)
  })
})

describe('the read-back', () => {
  it('writes every mark again as a mark line, and the plan written again has the same marks', () => {
    const { plan } = written([...FLAT, 'wall living south id s-wall', 'mark wall s-wall assumed height', 'mark room nowhere scanned within 0.02'].join('\n'))
    const reading = readRoomsText(plan)
    expect(reading.text).toContain('mark room living assumed')
    expect(reading.text).toContain('mark door d1 measured width within 0.005')
    expect(reading.text).toContain('mark window w1 given')
    expect(reading.notHeld).not.toContain('marks')
    expect(safeParseFloorPlan(compileRoomsText(reading.text).plan)!.marks).toEqual(plan.marks)
  })

  it('adds the marks a tool set after the text was written to the text kept', () => {
    const text = `${FLAT.slice(0, 3).join('\n').replace(' assumed', '').replace(' measured height within 0.01', '')}\n`
    const compiled = parseFloorPlan(compileRoomsText(text).plan)
    const file = { ...compiled, walls: compiled.walls.map(statedWall), written: stampFor(compiled, text), marks: [{ part: 'room', id: 'bed', source: 'assumed' }] }
    const plan = parseFloorPlan(JSON.parse(JSON.stringify(file)))
    const reading = readRoomsText(plan)
    expect(reading.kept).toBe(true)
    expect(reading.text).toContain('mark room bed assumed')
    expect(safeParseFloorPlan(compileRoomsText(reading.text).plan)!.marks).toEqual(plan.marks)
  })
})

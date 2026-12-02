/**
 * WRT-107: what needs to be accessible written in rooms text: `accessible` at the end of a room
 * line, an accessible line, a route line, and the read-back giving them again.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText, readRoomsText, stampFor } from '../index'
import { accessibleOfLine } from '../accessible'
import { parseFloorPlan, safeParseFloorPlan, statedWall, type FloorPlan } from '../../types/floorplan'

function written(text: string): { plan: FloorPlan; warnings: readonly { code: string; message: string }[]; guesses: readonly string[] } {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return { plan: parseFloorPlan(result.plan), warnings: result.warnings, guesses: result.guesses }
}

const HOUSE = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room hall "Hall" corridor 1.5 x 4 at 0,0',
  'room bath "Bathroom" bathroom 2.5 x 2 east of hall accessible',
  'room bed "Bedroom" bedroom 3.5 x 4 east of bath align south assumed accessible',
  'door front in hall south, centred, 0.9 wide',
  'door d1 between hall and bath, centred, 0.9 wide',
  'door d2 between bath and bed, centred, 0.9 wide',
]

describe('what needs to be accessible in rooms text', () => {
  it('marks rooms at the end of their lines, before or after a mark, and on an accessible line, and routes on route lines', () => {
    const { plan, guesses } = written([...HOUSE, 'accessible hall', 'route accessible to bath', 'accessible route from bed to bath'].join('\n'))
    expect(plan.accessible).toEqual({ rooms: ['bath', 'bed', 'hall'], routes: [{ to: 'bath' }, { from: 'bed', to: 'bath' }] })
    expect(plan.marks).toEqual([{ part: 'room', id: 'bed', source: 'assumed' }])
    expect(guesses.some((g) => g.startsWith('3 rooms and 2 routes marked as needing to be accessible'))).toBe(true)
  })

  it('keeps a drawn route a drawing, and an id that is no room, said', () => {
    const { plan, warnings } = written([...HOUSE, 'route 0,0 2,2', 'accessible nowhere'].join('\n'))
    expect(plan.sketch).toHaveLength(1)
    expect(plan.accessible).toEqual({ rooms: ['bath', 'bed', 'nowhere'] })
    expect(warnings.filter((w) => w.code === 'rooms/accessible').map((w) => w.message)).toEqual(["Line 9: the plan has no room 'nowhere'. The mark is kept; grid_measure what=access names it and measures the rest."])
  })

  it('sets a room of a second floor on its id there, and a line names rooms by the plan\'s ids', () => {
    const { plan } = written(['floor ground', 'room a "A" living 4 x 4 at 0,0', 'floor first level 1', 'room a "A" bedroom 4 x 4 at 0,0 accessible', 'accessible a first-a'].join('\n'))
    expect(plan.accessible).toEqual({ rooms: ['first-a', 'a', 'first-a'] })
  })

  it('refuses a line not in its form, and is read the same by the tool', () => {
    expect(compileRoomsText([...HOUSE, 'route accessible bath'].join('\n')).problems[0]!.message).toMatch(/write route accessible \[from <room>\] to <room>/)
    expect(compileRoomsText([...HOUSE, 'accessible'].join('\n')).problems[0]!.message).toMatch(/write accessible <room> \[<room> \.\.\.\]/)
    expect(accessibleOfLine('route accessible from bed to bath')).toEqual({ route: { from: 'bed', to: 'bath' } })
    expect(accessibleOfLine('accessible bath, bed')).toEqual({ rooms: ['bath', 'bed'] })
    expect(() => accessibleOfLine('mark room a assumed')).toThrow(/write accessible/)
  })
})

describe('the read-back', () => {
  it('writes the rooms and routes again, and the plan written again marks the same', () => {
    const { plan } = written([...HOUSE, 'route accessible from bed to bath'].join('\n'))
    const reading = readRoomsText(plan)
    expect(reading.text).toContain('accessible bath bed')
    expect(reading.text).toContain('route accessible from bed to bath')
    expect(reading.notHeld).not.toContain('accessible')
    expect(safeParseFloorPlan(compileRoomsText(reading.text).plan)!.accessible).toEqual(plan.accessible)
  })

  it('adds what a tool marked after the text was written to the text kept', () => {
    const text = `${HOUSE.map((l) => l.replace(/ (assumed )?accessible$/, '')).join('\n')}\n`
    const compiled = parseFloorPlan(compileRoomsText(text).plan)
    const file = { ...compiled, walls: compiled.walls.map(statedWall), written: stampFor(compiled, text), accessible: { routes: [{ to: 'bed' }] } }
    const plan = parseFloorPlan(JSON.parse(JSON.stringify(file)))
    const reading = readRoomsText(plan)
    expect(reading.kept).toBe(true)
    expect(reading.text).toContain('route accessible to bed')
    expect(safeParseFloorPlan(compileRoomsText(reading.text).plan)!.accessible).toEqual(plan.accessible)
  })
})

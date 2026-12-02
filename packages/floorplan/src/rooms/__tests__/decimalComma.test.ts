/**
 * WRT-103: a decimal comma in rooms text. Under `display ... decimal comma`, or the write's
 * `decimal`, a length is read with its comma; without either it is refused with one line naming
 * the decimal comma and both fixes. A point's comma still parts x from y.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'

const head = 'walls outside 0,3 inside 0,1 height 2,7\n'

describe('a decimal comma in rooms text (WRT-103)', () => {
  it('reads sizes, heights and sums with a comma under display ... decimal comma', () => {
    const result = compileRoomsText(`display m decimal comma\n${head}room living "Living" living 3,20 x 2,80 at 0,0 height 2,55\nroom bed "Bed" bedroom 3,0+0,3 x 2,80 east of living\n`)
    expect(result.problems).toEqual([])
    expect(result.rooms.map((r) => [r.id, Math.round(r.width * 1e6) / 1e6, r.depth])).toEqual([
      ['living', 3.2, 2.8],
      ['bed', 3.3, 2.8],
    ])
    const plan = parseFloorPlan(result.plan)
    expect(plan.rooms[0]!.height).toBeCloseTo(2.55, 9)
    expect(plan.walls.find((w) => w.id === 'w-bed-living' || w.id === 'w-living-bed')?.thickness ?? 0.1).toBeCloseTo(0.1, 9)
    // The read-back writes the display line again, and its text writes the same plan.
    const again = compileRoomsText(readRoomsText(plan).text)
    expect(again.problems).toEqual([])
    const sizes = (r: (typeof result.rooms)[number]): [string, number, number] => [r.id, Math.round(r.width * 1e6) / 1e6, Math.round(r.depth * 1e6) / 1e6]
    expect(again.rooms.map(sizes)).toEqual(result.rooms.map(sizes))
  })

  it('reads them with the write\'s decimal when the display line names none, and the line first', () => {
    const text = `${head}room living "Living" living 3,20 x 2,80 at 0,0\nrooms r 2 "R" bedroom 3,1 x 2,80 east of living\n`
    const result = compileRoomsText(text, { decimal: 'comma' })
    expect(result.problems).toEqual([])
    expect(result.rooms.map((r) => r.width)).toEqual([3.2, 3.1, 3.1])
    const named = compileRoomsText(`display m decimal point\n${text}`, { decimal: 'comma' })
    expect(named.problems[0]).toMatchObject({ code: 'rooms/units', line: 2 })
  })

  it('refuses a decimal comma under a decimal point with one line that names it and both fixes', () => {
    const result = compileRoomsText('walls outside 0.3 inside 0.1 height 2.7\nroom living "Living" living 3,20 x 2,80 at 0,0\n')
    expect(result.plan).toBeNull()
    expect(result.problems).toHaveLength(1)
    expect(result.problems[0]).toMatchObject({ code: 'rooms/units', line: 2 })
    const message = result.problems[0]!.message
    expect(message).toContain("'3,20' is written with a decimal comma")
    expect(message).toContain('Write 3.20')
    expect(message).toContain('display m decimal comma')
    expect(message).toContain('--decimal comma')
  })

  it("keeps a point's comma for x and y, and refuses a point written with decimal commas", () => {
    const placed = compileRoomsText(`display m decimal comma\n${head}room living "Living" living 3,20 x 2,80 at 1.5,0.5\n`)
    expect(placed.problems).toEqual([])
    const refused = compileRoomsText(`display m decimal comma\n${head}room living "Living" living 3,20 x 2,80 at 1,5,0,5\n`)
    expect(refused.plan).toBeNull()
    expect(refused.problems[0]).toMatchObject({ code: 'rooms/syntax', line: 3 })
    expect(refused.problems[0]!.message).toContain('the comma in a point parts x from y')
  })
})

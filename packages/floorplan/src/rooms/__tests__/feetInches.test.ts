/**
 * WRT-103: lengths in feet and inches as US drawings write them, with a dash and a fraction of an
 * inch, read as one length wherever rooms text takes one, by the one reader every edit uses.
 */
import { describe, expect, it } from 'vitest'
import { indexPlan } from '../../geometry/plan'
import { tryRoomPolygon } from '../../geometry/room'
import { parseFloorPlan } from '../../types/floorplan'
import { readLength } from '../../types/units'
import { compileRoomsText } from '../compile'
import { joinFeetAndInches } from '../feetInches'
import { wordsOf } from '../words'

const head = 'walls outside 0.3 inside 0.1 height 2.7\n'
/** 23 ft 7 1/2 in, in metres. */
const LONG = (23 * 12 + 7.5) * 0.0254
/** 10 ft 6 1/4 in, in metres. */
const SHORT = (10 * 12 + 6.25) * 0.0254
const FORMS = [`23'-7 1/2"`, `23'7-1/2"`, `23'-7-1/2"`, `23' 7 1/2"`, `23'-7½"`, `283 1/2"`, `283-1/2"`, '23ft7-1/2in']

describe('feet and inches with a dash and a fraction (WRT-103)', () => {
  it('reads every form a drawing writes as one length, in the reader every edit uses', () => {
    for (const form of [`23'-7 1/2"`, `23'7-1/2"`, `23'-7-1/2"`, `23' 7 1/2"`, `23'-7½"`, `283 1/2"`, `283-1/2"`, '23ft7-1/2in', '23 ft 7-1/2 in']) {
      expect(readLength(form), form).toBeCloseTo(LONG, 9)
    }
    expect(readLength('½"')).toBeCloseTo(0.0127, 9)
    expect(readLength(`10'-6¼"`)).toBeCloseTo(SHORT, 9)
  })

  it('joins a length written with a space into one word, and nothing else', () => {
    expect(wordsOf(`room a "A" living 23'-7 1/2" x 10' 6 1/4" at 0,0`, 1)).toEqual(['room', 'a', 'A', 'living', `23'-7 1/2"`, 'x', `10' 6 1/4"`, 'at', '0,0'])
    expect(wordsOf(`room a "A" living 12' x 10' at 0,0`, 1)).toEqual(['room', 'a', 'A', 'living', "12'", 'x', "10'", 'at', '0,0'])
    expect(wordsOf('stair s1 from ground to first 3 14', 1)).toContain('3')
    expect(joinFeetAndInches([{ text: "12'", quoted: false }, { text: '7', quoted: false }]).map((w) => w.text)).toEqual(["12'", '7'])
    expect(joinFeetAndInches([{ text: "12'", quoted: false }, { text: '1/2"', quoted: true }]).map((w) => w.text)).toEqual(["12'", '1/2"'])
  })

  it('reads a size in every form as the same room', () => {
    for (const form of FORMS) {
      const result = compileRoomsText(`${head}room a "A" living ${form} x 10'-6 1/4" at 0,0\n`)
      expect(result.problems, form).toEqual([])
      expect(result.rooms[0]!.width, form).toBeCloseTo(LONG, 9)
      expect(result.rooms[0]!.depth, form).toBeCloseTo(SHORT, 9)
    }
  })

  it("reads them in a polygon's points, in at and in a room's height", () => {
    const polygon = compileRoomsText(`${head}room a "A" living polygon 0,0 23'-7 1/2",0 23'-7 1/2",10'-6 1/4" 0,10' 6 1/4"\n`)
    expect(polygon.problems).toEqual([])
    expect(polygon.rooms[0]!.width).toBeCloseTo(LONG, 9)
    expect(polygon.rooms[0]!.depth).toBeCloseTo(SHORT, 9)
    const placed = compileRoomsText(`${head}room a "A" living 3 x 3 at 0,0\nroom b "B" bedroom 3 x 3 at 1'-6 1/2",30' height 8'-11 1/2"\n`)
    expect(placed.problems).toEqual([])
    const plan = parseFloorPlan(placed.plan)
    const b = plan.rooms.find((r) => r.id === 'b')!
    const corner = tryRoomPolygon(b, indexPlan(plan))!
    expect(Math.min(...corner.map((p) => p.x))).toBeCloseTo(18.5 * 0.0254, 6)
    expect(Math.min(...corner.map((p) => p.y))).toBeCloseTo(9.144, 6)
    expect(b.height).toBeCloseTo((8 * 12 + 11.5) * 0.0254, 6)
  })

  it('still refuses inches past a foot, naming the form it takes', () => {
    const result = compileRoomsText(`${head}room a "A" living 23'-13 1/2" x 3\n`)
    expect(result.plan).toBeNull()
    expect(result.problems[0]).toMatchObject({ code: 'rooms/units', line: 2 })
  })
})

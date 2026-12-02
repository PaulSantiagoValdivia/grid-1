/** WRT-106: a room under a stair's flight (`under <stair>`). */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { indexPlan } from '../../geometry/plan'
import { roomArea } from '../../geometry/room'
import { planStairs } from '../../geometry/stairs'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'
import { soffitAt } from '../underStair'

/** A two-storey house: a stair room 1.0 m wide rising to the first floor, a 0.9 m stair in it. */
const HOUSE = (stairRoom = 'room stair "Stair" stair 1.0 x 4.6 at 0,0 through first', cupboard = 'room cupb "Cupboard" storage under s1', stair = 'stair s1 from ground to first in stair, 0.9 wide, straight, runs north'): string =>
  [
    'walls outside 0.3 inside 0.1 height 2.6',
    'floor ground "Ground floor" level 0 elevation 0 height 2.6',
    stairRoom,
    'room living "Living" living 4 x 4.6 east of stair',
    cupboard,
    'door d1 between living and stair, 0.2 from south, 0.8 wide',
    'floor first "First floor" level 1 elevation 2.85 height 2.6',
    'room bed "Bedroom" bedroom 4 x 4.6 east of stair',
    stair,
  ]
    .filter((line) => line !== '')
    .join('\n')

const written = (text: string): FloorPlan => {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

/** The walls between two rooms alone: no outside wall, none a third room reaches too. */
const between = (plan: FloorPlan, a: string, b: string): FloorPlan['walls'] => {
  const A = plan.rooms.find((r) => r.id === a)!
  const B = plan.rooms.find((r) => r.id === b)!
  const others = new Set(plan.rooms.filter((r) => r !== A && r !== B).flatMap((r) => r.boundary))
  return plan.walls.filter((w) => A.boundary.includes(w.id) && B.boundary.includes(w.id) && w.kind !== 'exterior' && !others.has(w.id))
}

const refusal = (text: string): { code: string; message: string } => {
  const result = compileRoomsText(text)
  expect(result.plan).toBeNull()
  return result.problems[0]!
}

describe('a room under a stair', () => {
  it('stands under the high end of the flight, its floor its own, the stair laid as without it and its room whole above', () => {
    const result = compileRoomsText(HOUSE())
    expect(result.problems).toEqual([])
    expect(result.warnings.filter((w) => ['rooms/hole', 'rooms/area-differs', 'rooms/not-drawn', 'rooms/check'].includes(w.code))).toEqual([])
    const plan = parseFloorPlan(result.plan)
    const index = indexPlan(plan)
    const room = (id: string) => plan.rooms.find((r) => r.id === id)!
    // The flight is as wide as the room but for two 0.05 m strips, taken into the cupboard: no sliver.
    expect(roomArea(room('cupb'), index)).toBeCloseTo(1.0 * 2.3, 6)
    expect(roomArea(room('stair'), index)).toBeCloseTo(1.0 * (4.6 - 2.3 - 0.1), 6)
    expect(roomArea(room('first-stair'), index)).toBeCloseTo(1.0 * 4.6, 6)
    const without = written(HOUSE(undefined, ''))
    expect(plan.stairs).toEqual(without.stairs)
    // The wall between the cupboard and the stair stands under the flight's soffit.
    const layout = planStairs(plan, () => new Set()).stairs[0]!
    const walls = between(plan, 'cupb', 'stair')
    expect(walls).toHaveLength(1)
    const wall = walls[0]!
    expect(wall.height).toBeGreaterThan(0.5)
    expect(wall.height).toBeLessThanOrEqual(soffitAt(layout, [wall.start[0], wall.start[1]]))
    expect(result.guesses.some((g) => g.includes("room 'cupb' stands under"))).toBe(true)
  })

  it('in a wider stair room keeps its wall under the flight, its top sloping up toward the high end', () => {
    const plan = written(HOUSE('room stair "Stair" stair 2.0 x 4.6 at 0,0 through first', undefined, 'stair s1 from ground to first in stair, 0.9 wide, straight, runs north along west'))
    const index = indexPlan(plan)
    const cupb = plan.rooms.find((r) => r.id === 'cupb')!
    expect(roomArea(cupb, index)).toBeCloseTo(0.8 * 2.3, 6)
    const layout = planStairs(plan, () => new Set()).stairs[0]!
    const walls = between(plan, 'cupb', 'stair')
    expect(walls).toHaveLength(2)
    const side = walls.find((w) => Math.abs(w.start[0] - w.end[0]) < 1e-9)!
    expect(side.heightEnd).toBeDefined()
    for (const [end, h] of [[side.start, side.height!], [side.end, side.heightEnd!]] as const) expect(h).toBeLessThanOrEqual(soffitAt(layout, [end[0], end[1]]))
    expect(Math.abs(side.height! - side.heightEnd!)).toBeGreaterThan(0.5)
  })

  it('runs as far back as written, and reads back as a plan that writes the same again', () => {
    const plan = written(HOUSE(undefined, 'room cupb "Cupboard" storage under s1 1.5'))
    expect(roomArea(plan.rooms.find((r) => r.id === 'cupb')!, indexPlan(plan))).toBeCloseTo(1.5, 6)
    const again = compileRoomsText(readRoomsText(plan).text)
    expect(again.problems).toEqual([])
    expect(roomArea(parseFloorPlan(again.plan).rooms.find((r) => r.id === 'cupb')!, indexPlan(parseFloorPlan(again.plan)))).toBeCloseTo(1.5, 6)
  })

  it('refuses an unknown stair, an L stair, the upper floor, a length into the foot and a size of its own', () => {
    expect(refusal(HOUSE(undefined, 'room cupb "Cupboard" storage under s2')).message).toContain("stairs written: s1")
    expect(refusal(HOUSE('room stair "Stair" stair 2.4 x 4.6 at 0,0 through first', undefined, 'stair s1 from ground to first in stair, 0.9 wide, L, runs north')).message).toContain('straight flight')
    const upper = HOUSE().replace('room cupb "Cupboard" storage under s1\n', '').replace('room bed "Bedroom" bedroom 4 x 4.6 east of stair', 'room bed "Bedroom" bedroom 4 x 4.6 east of stair\nroom cupb "Cupboard" storage under s1')
    expect(refusal(upper).message).toContain("floor 'ground'")
    expect(refusal(HOUSE(undefined, 'room cupb "Cupboard" storage under s1 4')).message).toContain('at most 3.60 m')
    expect(refusal(HOUSE(undefined, 'room cupb "Cupboard" storage 1 x 2 under s1')).message).toContain("cannot take '1 x 2'")
  })
})

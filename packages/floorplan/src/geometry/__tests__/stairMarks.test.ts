/**
 * VEW-98: a stair's marks: UP and its risers on the floor it rises from, DN and the risers on the
 * floor it arrives on, and upstairs the opening's edge with its guard, the arrival edge left open.
 */
import { describe, expect, it } from 'vitest'
import { buildFloorPlan } from '../floorplan'
import { planForFloor } from '../floors'
import { stairMarks } from '../stairMarks'
import { planStairs } from '../stairs'
import { brokenOnFloor } from '../validate'
import { stairHouse, twoFloorHouse } from '../../test-support/plans'

const stairOf = (plan = stairHouse()) => planStairs(plan, brokenOnFloor).stairs[0]!
const drawn = (floor: string) => buildFloorPlan(planForFloor(stairHouse(), floor), floor).stairs[0]!

describe('the stair marks', () => {
  it('writes UP and the risers on the lower floor, with no opening', () => {
    const stair = stairOf()
    const marks = stairMarks(stair, 'lower')
    expect(marks.word).toBe('up')
    expect(marks.risers).toBe(stair.risers)
    expect(marks.opening).toEqual([])
    expect(marks.guard).toEqual([])
  })

  it('writes DN upstairs, with the opening and a guard that leaves the arrival edge open', () => {
    const stair = stairOf()
    const marks = stairMarks(stair, 'upper')
    expect(marks.word).toBe('down')
    expect(marks.opening).toHaveLength(1)
    // A rectangle: four edges, and the one along the last riser is left out.
    expect(marks.guard).toHaveLength(3)
    const last = stair.flights[0]!.riserLines.at(-1)!
    const onArrival = marks.guard.filter(([a, b]) => [a, b].every((p) => Math.abs((p!.y - last[0].y)) < 1e-6))
    expect(onArrival).toEqual([])
  })

  it('stands its word just beyond the end it marks, on the walking line', () => {
    const stair = stairOf()
    const lower = stairMarks(stair, 'lower').at
    const upper = stairMarks(stair, 'upper').at
    expect(lower.y).toBeLessThan(stair.line[0]!.y)
    expect(upper.y).toBeGreaterThan(stair.line.at(-1)!.y)
  })

  it('reaches the drawing of each floor, and a plan with no stair has none', () => {
    expect(drawn('ground').marks.word).toBe('up')
    expect(drawn('first').marks.word).toBe('down')
    expect(buildFloorPlan(planForFloor(twoFloorHouse(), 'ground'), 'ground').stairs).toEqual([])
  })
})

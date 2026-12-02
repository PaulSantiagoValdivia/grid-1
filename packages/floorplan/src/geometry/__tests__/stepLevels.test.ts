/**
 * VEW-112: a step inside a floor, gathered by the rooms it joins and given one level mark, in the
 * room further off its storey's floor.
 */
import { describe, expect, it } from 'vitest'
import { buildFloorPlan } from '../floorplan'
import { roomStepPairs, stepLevelMarks } from '../stepLevels'
import { planSteps } from '../steps'
import { ballroomWithStage, edit, genkanFlat } from '../../test-support/plans'

const mm = (value: number): number => Math.round(value * 1000) / 1000 + 0
const at = (p: { x: number; y: number }): [number, number] => [mm(p.x), mm(p.y)]

describe('VEW-112 which way a step goes down', () => {
  it('points each step into its lower room', () => {
    expect(at(planSteps(genkanFlat(0.18))[0]!.down)).toEqual([1, 0])
    expect(at(planSteps(genkanFlat(-0.15))[0]!.down)).toEqual([-1, 0])
    const stage = planSteps(ballroomWithStage())
    expect(stage.map((s) => at(s.down))).toEqual([[0, -1], [1, 0], [0, 1], [-1, 0]])
  })
})

describe('VEW-112 the rooms a step joins', () => {
  it('gives each pair once, however many openings the step runs across', () => {
    const plan = edit(genkanFlat(-0.15), (copy) => {
      copy.openings.push({ id: 'g2', wall: 'x', type: 'door', offset: 2.2, width: 0.6, sill: 0, height: 2 })
    })
    const pairs = roomStepPairs(planSteps(plan))
    expect(pairs).toHaveLength(1)
    expect(pairs[0]).toMatchObject({ upper: 'hall', lower: 'genkan' })
    expect(pairs[0]!.rise).toBeCloseTo(0.15, 9)
  })

  it('gives none when every room stands on its storey', () => {
    expect(roomStepPairs(planSteps(genkanFlat(0)))).toEqual([])
    expect(stepLevelMarks(genkanFlat(0), [])).toEqual([])
  })
})

describe('VEW-112 the level mark', () => {
  it('stands in a sunken genkan, below the hall, at the middle of the step', () => {
    const plan = genkanFlat(-0.15)
    const [mark, ...more] = stepLevelMarks(plan, planSteps(plan))
    expect(more).toEqual([])
    expect(mark).toMatchObject({ room: 'genkan', other: 'hall' })
    expect(mark!.by).toBeCloseTo(-0.15, 9)
    expect(at(mark!.at)).toEqual([1.45, 1.45])
    expect(at(mark!.into)).toEqual([-1, 0])
  })

  it('stands in a raised genkan, above the hall, on the far side of the gap', () => {
    const plan = genkanFlat(0.18)
    const [mark] = stepLevelMarks(plan, planSteps(plan))
    expect(mark).toMatchObject({ room: 'genkan', other: 'hall' })
    expect(mark!.by).toBeCloseTo(0.18, 9)
    expect(at(mark!.into)).toEqual([-1, 0])
  })

  it('is one for a stage edged on four sides, on the stage, at its longest edge', () => {
    const plan = ballroomWithStage()
    const marks = stepLevelMarks(plan, planSteps(plan))
    expect(marks).toHaveLength(1)
    expect(marks[0]).toMatchObject({ room: 'stage', other: 'ballroom' })
    expect(marks[0]!.by).toBeCloseTo(0.6, 9)
    expect(at(marks[0]!.at)).toEqual([12, 13.6])
    expect(at(marks[0]!.into)).toEqual([0, 1])
  })

  it('is in the drawing, and left out of a drawing with no step', () => {
    expect(buildFloorPlan(genkanFlat(-0.15)).stepMarks).toHaveLength(1)
    expect(buildFloorPlan(genkanFlat(0))).not.toHaveProperty('stepMarks')
  })
})

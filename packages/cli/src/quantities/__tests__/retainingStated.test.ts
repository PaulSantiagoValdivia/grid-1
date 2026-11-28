/**
 * WRT-89: a wall that states it holds earth back, written in rooms text, in the take-off and the
 * estimate: a terrace's wall holding the garden 1.2 m higher, which no shell face would find.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { surveyPlan } from '../survey'
import { planTakeoff } from '../takeoff'
import { planEstimate } from '../estimate'

const TERRACE = [
  'walls outside 0.3 inside 0.1 height 3',
  'room living "Living" living 6 x 5 at 0,0',
  'room terrace "Terrace" - 6 x 4 north of living outdoor terrace',
  'room garden "Garden" - 6 x 5 north of terrace outdoor garden floor 1.2',
  'wall between terrace and garden 0.3 retaining height 1.5',
].join('\n')

describe('a stated retaining wall in the take-off (WRT-89)', () => {
  const written = compileRoomsText(TERRACE)
  const survey = surveyPlan(parseFloorPlan(written.plan))

  it('lists it by the height of earth it holds, worked out from the garden\'s floor', () => {
    expect(written.problems).toEqual([])
    const earth = planTakeoff(survey).earth!
    expect(earth.retaining.map((r) => Number(r.retained.toFixed(2)))).toEqual([1.2])
    const run = earth.retaining[0]!
    expect(run.count).toBe(1)
    expect(run.area).toBeCloseTo(run.length * 1.2, 6)
  })

  it('prices it as a retaining wall', () => {
    const line = planEstimate(survey).lines.find((l) => l.key === 'retaining_wall:1.2')
    expect(line).toBeDefined()
    expect(line!.quantity).toBeGreaterThan(0)
  })
})

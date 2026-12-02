/**
 * CMD-99: named flows between rooms. A flow is a route on the drawing whose category is
 * `flow-<kind>`; the doors it passes and the rooms it stands in are read from where it is drawn,
 * and a door flows of different kinds pass through is named by the check.
 *
 * Three 3 × 3 m rooms in a row along x: gown (0–3), clean (3–6) and airlock (6–9), a door
 * between each two, centred on the walls at x 3 and x 6.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../../rooms'
import { parseFloorPlan } from '../../types/floorplan'
import type { FloorPlan } from '../plan'
import { validatePlan } from '../validate'
import { flowKindOf, planFlows, sharedFlowDoors } from '../flows'

const ROOMS = [
  'room gown "Gowning" changing 3 x 3 at 0,0',
  'room clean "Clean room" cleanroom 3 x 3 at 3,0',
  'room airlock "Airlock" anteroom 3 x 3 at 6,0',
  'wall between gown and clean',
  'wall between clean and airlock',
  'door d1 between gown and clean, centred, 0.9 wide',
  'door d2 between clean and airlock, centred, 0.9 wide',
  'door out in airlock east, centred, 0.9 wide',
]

function written(lines: readonly string[]): FloorPlan {
  const result = compileRoomsText([...ROOMS, ...lines].join('\n'))
  expect(result.plan, JSON.stringify(result.problems)).not.toBeNull()
  return parseFloorPlan(result.plan)
}

const shared = (plan: FloorPlan) => validatePlan(plan).issues.filter((i) => i.code === 'plan/flows-share-door')

describe('a named flow', () => {
  it('is a route whose category names its kind', () => {
    expect(flowKindOf('flow-clean')).toBe('clean')
    expect(flowKindOf('flow-')).toBeNull()
    expect(flowKindOf('route')).toBeNull()
    expect(flowKindOf('garden')).toBeNull()
  })

  it('passes the doors its line crosses and stands in the rooms its points are in', () => {
    const plan = written(['route flow-clean 1.5,1.5 3,1.5 4.5,1.5 6,1.5 7.5,1.5 id staff-in'])
    const [flow] = planFlows(plan)
    expect(flow).toMatchObject({ id: 'staff-in', kind: 'clean', floor: 'ground', doors: ['d1', 'd2'], rooms: ['gown', 'clean', 'airlock'] })
    // A line drawn through a door's gap between its points passes it too.
    const crossing = written(['route flow-material 7.5,1.5 10,1.5 id out'])
    expect(planFlows(crossing)[0]!.doors).toEqual(['out'])
  })

  it('names a door flows of two kinds pass through, and none that one kind passes alone', () => {
    const plan = written([
      'route flow-clean 1.5,1.5 3,1.5 4.5,1.5 id clean-in',
      'route flow-dirty 7.5,1.5 6,1.5 4.5,1.5 3,1.5 1.5,1.5 id dirty-out',
      'route flow-clean 7.5,2 6,2 4.5,2 id clean-two',
    ])
    expect(sharedFlowDoors(plan)).toEqual([
      { door: 'd1', flows: [{ id: 'clean-in', kind: 'clean' }, { id: 'dirty-out', kind: 'dirty' }] },
      { door: 'd2', flows: [{ id: 'dirty-out', kind: 'dirty' }, { id: 'clean-two', kind: 'clean' }] },
    ])
    const issues = shared(plan)
    expect(issues.map((i) => [i.id, i.severity])).toEqual([['d1', 'warning'], ['d2', 'warning']])
    expect(issues[0]!.message).toBe('Door "d1" is passed by flows of different kinds: the "clean" flow "clean-in" and the "dirty" flow "dirty-out". Each kind of flow is kept to doors of its own.')
  })

  it('names nothing for flows of one kind, a plain route or a sketch line', () => {
    expect(shared(written(['route flow-clean 1.5,1.5 3,1.5 4.5,1.5', 'route flow-clean 4.5,2 3,2 1.5,2']))).toEqual([])
    expect(shared(written(['route 1.5,1.5 3,1.5 4.5,1.5', 'route flow-dirty 4.5,2 3,2 1.5,2']))).toEqual([])
    expect(shared(written(['sketch line flow-clean 1.5,1.5 3,1.5 4.5,1.5', 'route flow-dirty 4.5,2 3,2 1.5,2']))).toEqual([])
  })
})

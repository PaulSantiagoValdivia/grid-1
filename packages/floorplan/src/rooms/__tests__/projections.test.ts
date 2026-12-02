/** WRT-106: a projection on a wall (a chimney breast, a boxed riser), a column against the room's face. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { indexPlan } from '../../geometry/plan'
import { roomArea } from '../../geometry/room'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'

/** A house on two floors whose front room's east wall is the party wall. */
const HOUSE = (projection: string): string =>
  [
    'walls outside 0.3 inside 0.1 height 2.6',
    'floor ground "Ground floor" level 0 elevation 0 height 2.6',
    'room front "Front room" living 4 x 4 at 0,0',
    'room back "Back room" kitchen 4 x 3 north of front',
    'wall front east separating',
    projection,
    'floor first "First floor" level 1 elevation 2.85 height 2.6',
    'room bed "Bedroom" bedroom 4 x 4 at 0,0',
  ]
    .filter((line) => line !== '')
    .join('\n')

const written = (text: string): FloorPlan => {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

const refusal = (text: string): { code: string; message: string } => {
  const result = compileRoomsText(text)
  expect(result.plan).toBeNull()
  return result.problems[0]!
}

describe('a projection on a wall', () => {
  it('stands a chimney breast against the party wall as a column, the wall one wall and the room less its floor', () => {
    const plain = written(HOUSE(''))
    const plan = written(HOUSE('chimney cb "Chimney breast" in front east, centred, 1.2 wide, 0.4 deep through first'))
    expect(plan.columns).toEqual([{ id: 'cb', shape: 'square', width: 0.4, depth: 1.2, at: [3.8, 2], through: 'first', label: 'Chimney breast' }])
    const front = plan.rooms.find((r) => r.id === 'front')!
    expect(front.boundary).toEqual(plain.rooms.find((r) => r.id === 'front')!.boundary)
    expect(plan.walls.map((w) => w.id)).toEqual(plain.walls.map((w) => w.id))
    expect(roomArea(front, indexPlan(plan))).toBeCloseTo(16 - 0.48, 6)
  })

  it('narrows a corridor by a boxed riser placed from a corner', () => {
    const plan = written(['walls outside 0.3 inside 0.1', 'room corr "Corridor" corridor 8 x 1.2 at 0,0', 'projection riser "Boxed riser" in corr north, 3 from west, 0.6 wide, 0.25 deep'].join('\n'))
    expect(plan.columns).toEqual([{ id: 'riser', shape: 'square', width: 0.6, depth: 0.25, at: [3.3, 1.075], label: 'Boxed riser' }])
    expect(roomArea(plan.rooms[0]!, indexPlan(plan))).toBeCloseTo(8 * 1.2 - 0.15, 6)
    const east = written(['room corr "Corridor" corridor 8 x 1.2 at 0,0', 'projection p1 in corr south, 0.5 from east, 1 wide, 0.2 deep'].join('\n'))
    expect(east.columns![0]!.at).toEqual([7, 0.1])
  })

  it('turns with a face not square to the drawing', () => {
    const plan = written(['room hall "Hall" assembly polygon 0,0 3.4641,2 1.4641,5.4641 -2,3.4641', 'projection p1 in hall south, centred, 1 wide, 0.3 deep'].join('\n'))
    const column = plan.columns![0]!
    expect(column.turn).toBeCloseTo(30, 3)
    expect(column.width).toBe(1)
    expect(column.depth).toBe(0.3)
    expect(column.at[0]).toBeCloseTo(1.7321 - 0.075, 3)
    expect(column.at[1]).toBeCloseTo(1 + 0.15 * 0.866, 3)
  })

  it('reads back as a plan that writes the same again', () => {
    const plan = written(HOUSE('projection cb "Chimney breast" in front east, centred, 1.2 wide, 0.4 deep through first'))
    const again = compileRoomsText(readRoomsText(plan).text)
    expect(again.problems).toEqual([])
    expect(parseFloorPlan(again.plan).columns).toEqual(plan.columns)
  })

  it('refuses an unknown room, a side the room has twice, a projection past the face and an id taken', () => {
    expect(refusal(HOUSE('projection cb in frnt east, centred, 1 wide, 0.4 deep')).message).toContain("'front'")
    const ell = ['room ell "Living" living polygon 0,0 6,0 6,3 3,3 3,5 0,5', 'projection p1 in ell north, centred, 1 wide, 0.3 deep'].join('\n')
    expect(refusal(ell).message).toContain('north.1')
    expect(written(ell.replace('in ell north,', 'in ell north.2,')).columns![0]!.at).toEqual([4.5, 2.85])
    expect(refusal(HOUSE('projection cb in front east, 3.5 from south, 1 wide, 0.4 deep')).message).toContain('4 m')
    expect(refusal(HOUSE('projection front in back east, centred, 1 wide, 0.4 deep')).code).toBe('rooms/duplicate-id')
    expect(refusal(HOUSE('projection cb in front east, 1 wide, 0.4 deep')).message).toContain('projection <id>')
  })
})

/** ARE-105: how many places fit a room, by tiling its free floor with a module facing a wall or a bearing. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { capacityFacing, gridModule, roomCapacity, type CapacityFacingAsk, type CapacityModule } from '../capacity'
import { surveyPlan } from '../survey'

type Tuple = [number, number]
const wall = (id: string, start: Tuple, end: Tuple): Record<string, unknown> => ({ id, start, end, thickness: 0.2, height: 3, kind: 'exterior' })

/** A hall 6 m east-west by 4 m north-south between its wall faces, north up the drawing. */
const hall = (more: Record<string, unknown> = {}): FloorPlan => {
  const walls = [wall('s', [-0.1, -0.1], [6.1, -0.1]), wall('e', [6.1, -0.1], [6.1, 4.1]), wall('n', [6.1, 4.1], [-0.1, 4.1]), wall('w', [-0.1, 4.1], [-0.1, -0.1])]
  return parseFloorPlan({ version: '1', units: 'm', north: 0, walls, rooms: [{ id: 'hall', name: 'Hall', use: 'other', boundary: walls.map((w) => w.id) }], openings: [], ...more })
}

/** An L: 6 x 4 m with its north-east 3 x 2 m taken out. */
const ell = (): FloorPlan => {
  const walls = [
    wall('s', [-0.1, -0.1], [6.1, -0.1]),
    wall('e', [6.1, -0.1], [6.1, 2.1]),
    wall('n1', [6.1, 2.1], [3.1, 2.1]),
    wall('e2', [3.1, 2.1], [3.1, 4.1]),
    wall('n', [3.1, 4.1], [-0.1, 4.1]),
    wall('w', [-0.1, 4.1], [-0.1, -0.1]),
  ]
  return parseFloorPlan({ version: '1', units: 'm', north: 0, walls, rooms: [{ id: 'hall', name: 'Hall', use: 'other', boundary: walls.map((w) => w.id) }], openings: [] })
}

const count = (plan: FloorPlan, module: CapacityModule, ask: CapacityFacingAsk) => {
  const survey = surveyPlan(plan)
  const room = survey.byId.get('hall')!
  const facing = capacityFacing(plan, room, ask)
  if (facing === null) throw new Error('no facing')
  return roomCapacity(plan, room, module, facing)
}

const PRAYER = gridModule('prayer')

describe('ARE-105: the places that fit a room', () => {
  it('reads Grid\'s own modules from the tolerance table', () => {
    expect(PRAYER).toEqual({ width: 0.6, depth: 1.2, name: 'prayer' })
    expect(gridModule('seat')).toEqual({ width: 0.5, depth: 0.9, name: 'seat' })
    expect(gridModule('desk')).toEqual({ width: 1.6, depth: 1.8, name: 'desk' })
  })

  it('fills rows facing a wall, the first against it', () => {
    const found = count(hall(), PRAYER, { wall: 'n' })
    expect(found.facing).toMatchObject({ wall: 'n', found: 'wall', northStated: true })
    expect(found.facing.bearing).toBeCloseTo(0, 6)
    expect(found.rows.map((r) => r.places)).toEqual([10, 10, 10])
    expect(found.places).toBe(30)
    expect(found.floor).toBeCloseTo(24, 6)
    expect(found.perPlace).toBeCloseTo(0.8, 6)
  })

  it('turns the rows with the wall faced', () => {
    const found = count(hall(), PRAYER, { wall: 'e' })
    expect(found.facing.bearing).toBeCloseTo(90, 6)
    // 4 m / 0.6 m = 6 a row; 6 m / 1.2 m = 5 rows.
    expect(found.rows.map((r) => r.places)).toEqual([6, 6, 6, 6, 6])
  })

  it('faces a compass bearing by the plan\'s north, and counts fewer on the slant', () => {
    expect(count(hall(), PRAYER, { bearing: 180 }).places).toBe(30)
    const slant = count(hall(), PRAYER, { bearing: 45 })
    expect(slant.facing.found).toBe('bearing')
    expect(slant.facing.bearing).toBeCloseTo(45, 6)
    expect(slant.places).toBeGreaterThan(0)
    expect(slant.places).toBeLessThan(30)
    // North 90 turns north to the drawing's -x: bearing 90 then faces +y, the north wall.
    const turned = count(hall({ north: 90 }), PRAYER, { bearing: 90 })
    expect(turned.rows.map((r) => r.places)).toEqual([10, 10, 10])
  })

  it('takes the room\'s longest side when no way is given', () => {
    const found = count(hall(), PRAYER, null)
    expect(found.facing.found).toBe('longest')
    expect(['s', 'n']).toContain(found.facing.wall)
    expect(found.places).toBe(30)
  })

  it('keeps clear of a column and a fixture, over the whole depth of the rows they stand in', () => {
    // Rows from the north face: 2.8-4, 1.6-2.8, 0.4-1.6. The column stands in the second.
    const column = { id: 'c1', label: 'C1', shape: 'square', width: 0.4, depth: 0.4, at: [3, 2] }
    const withColumn = count(hall({ columns: [column] }), PRAYER, { wall: 'n' })
    expect(withColumn.rows.map((r) => r.places)).toEqual([10, 8, 10])
    expect(withColumn.clearOf).toEqual({ fixtures: [], columns: ['c1'] })
    // A basin against the north wall, 0.6 m wide: the front row loses the places it stands on.
    const basin = { id: 'b1', kind: 'basin', at: [0.8, 3.775], size: [0.6, 0.45], height: 0.85, turn: 180 }
    const withBasin = count(hall({ items: [basin] }), PRAYER, { wall: 'n' })
    expect(withBasin.rows[0]!.places).toBe(8)
    expect(withBasin.clearOf.fixtures).toEqual(['b1'])
  })

  it('does not take furniture off: the floor is counted as if cleared', () => {
    const chair = { id: 'ch', kind: 'chair', at: [3, 3.5], size: [0.5, 0.5], height: 0.9 }
    expect(count(hall({ items: [chair] }), PRAYER, { wall: 'n' }).places).toBe(30)
  })

  it('counts each arm of an L room', () => {
    // Facing south: rows from the south face; the second runs into the notch.
    const found = count(ell(), PRAYER, { wall: 's' })
    // Row 1 (0-1.2): 6 m, 10. Row 2 (1.2-2.4): only the west 3 m reaches past 2.0, so 5. Row 3 (2.4-3.6): 5.
    expect(found.rows.map((r) => r.places)).toEqual([10, 5, 5])
  })

  it('counts none when the module is larger than the room', () => {
    const found = count(hall(), { width: 7, depth: 1, name: null }, { wall: 'n' })
    expect(found.places).toBe(0)
    expect(found.rows).toEqual([])
    expect(found.perPlace).toBeNull()
  })

  it('refuses a wall the room does not lie on', () => {
    const plan = hall()
    const room = surveyPlan(plan).byId.get('hall')!
    expect(capacityFacing(plan, room, { wall: 'nowhere' })).toBeNull()
  })
})

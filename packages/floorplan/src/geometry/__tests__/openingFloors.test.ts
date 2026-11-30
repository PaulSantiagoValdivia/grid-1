/**
 * LVL-38 (C19): a door on each floor of a wall that rises through floors. A lift core written once,
 * through four floors, holds a door on every floor: an opening names its floor, and a pattern's
 * floors put one on each floor of the wall at that floor's level.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { planForFloor } from '../floors'
import { validatePlan } from '../validate'
import { expandPatterns, withPatterns } from '../patterns'
import { floorRise, withOpeningFloors } from '../openingFloors'

const FLOORS = ['f0', 'f1', 'f2', 'f3']

/** A core 3 m square, its walls rising from f0 through f3, each floor 3 m above the one below. */
function core(extra: Record<string, unknown> = {}, elevations = [0, 3, 6, 9]): FloorPlan {
  const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.2, height: 2.7, kind: 'interior', floor: 'f0', through: 'f3' })
  return parseFloorPlan({
    version: '1',
    floors: FLOORS.map((id, i) => ({ id, name: `Floor ${i}`, level: i, elevation: elevations[i], height: 2.7 })),
    walls: [wall('cs', [0, 0], [3, 0]), wall('ce', [3, 0], [3, 3]), wall('cn', [3, 3], [0, 3]), wall('cw', [0, 3], [0, 0])],
    rooms: FLOORS.map((floor) => ({ id: `lift-${floor}`, name: 'Lift', boundary: ['cs', 'ce', 'cn', 'cw'], floor })),
    openings: [],
    ...extra,
  })
}

const door = { type: 'door', width: 1, height: 2.1 }
const doors = (plan: FloorPlan) => withPatterns(plan).openings.filter((o) => o.wall === 'cs').map((o) => [o.id, o.sill])
const codes = (plan: FloorPlan): string[] => validatePlan(plan).issues.map((i) => `${i.code} ${i.id}`)

describe('an opening that names its floor on a wall through floors', () => {
  const named = () => core({ openings: FLOORS.map((floor) => ({ id: `d-${floor}`, wall: 'cs', ...door, offset: 1, floor })) })

  it('stands at that floor\'s level above the wall\'s foot', () => {
    const plan = core()
    expect(FLOORS.map((f) => floorRise(plan, plan.walls[0]!, f))).toEqual([0, 3, 6, 9])
    expect(doors(named())).toEqual([['d-f0', 0], ['d-f1', 3], ['d-f2', 6], ['d-f3', 9]])
    // Read as plain openings, with no floor left to read twice.
    const read = withPatterns(named())
    expect(read.openings.every((o) => o.floor === undefined)).toBe(true)
    expect(withPatterns(read)).toBe(read)
  })

  it('gives each floor\'s plan its own door, at that floor\'s sill', () => {
    const plan = withPatterns(named())
    for (const floor of FLOORS) {
      const slice = planForFloor(plan, floor)
      expect(slice.openings.map((o) => [o.id, o.sill, o.height])).toEqual([[`d-${floor}`, 0, 2.1]])
    }
  })

  it('leaves the drawing with nothing to say: the doors are one over another, not over each other', () => {
    expect(codes(named())).toEqual([])
    // Without their floors, the four doors are one door four times over.
    const stacked = core({ openings: FLOORS.map((floor) => ({ id: `d-${floor}`, wall: 'cs', ...door, offset: 1 })) })
    expect(codes(stacked).filter((c) => c.startsWith('opening/overlap'))).toHaveLength(3)
  })

  it('keeps to its floor when the floors\' levels change', () => {
    const taller = core({ openings: [{ id: 'd', wall: 'cs', ...door, offset: 1, floor: 'f2' }] }, [0, 3.5, 7, 10.5])
    expect(doors(taller)).toEqual([['d', 7]])
  })

  it('reads a sill stated from its floor', () => {
    const plan = core({ openings: [{ id: 'w', wall: 'ce', type: 'window', width: 1, height: 1.2, sill: 0.9, offset: 1, floor: 'f1' }] })
    expect(withPatterns(plan).openings[0]!.sill).toBe(3.9)
    expect(planForFloor(withPatterns(plan), 'f1').openings.map((o) => [o.id, o.sill])).toEqual([['w', 0.9]])
  })

  it('says so when its wall does not stand on the floor it names, and reads it from the wall\'s own', () => {
    const plan = core({
      floors: [...FLOORS.map((id, i) => ({ id, name: `Floor ${i}`, level: i, elevation: i * 3, height: 2.7 })), { id: 'roof', name: 'Roof', level: 4, elevation: 12, height: 2.7 }],
      openings: [{ id: 'd', wall: 'cs', ...door, offset: 1, floor: 'roof' }],
    })
    const read = withOpeningFloors(plan)
    expect(read.plan.openings.map((o) => [o.id, o.sill, o.floor])).toEqual([['d', 0, undefined]])
    expect(read.issues.map((i) => [i.code, i.id, i.severity])).toEqual([['opening/floor-not-on-wall', 'd', 'warning']])
    expect(read.issues[0]!.message).toBe('Opening "d" names floor "roof", which its wall "cs" does not stand on, so its sill is read from the wall\'s own floor "f0". Wall "cs" stands on "f0", "f1", "f2", "f3".')
    expect(codes(plan)).toContain('opening/floor-not-on-wall d')
  })

  it('reads a plan whose openings name no floor exactly as before', () => {
    const plan = core({ openings: [{ id: 'd', wall: 'cs', ...door, offset: 1 }] })
    expect(withPatterns(plan)).toBe(plan)
    expect(withOpeningFloors(plan).plan).toBe(plan)
  })
})

describe('a pattern on a wall through floors', () => {
  it('places one door on each floor of the wall, each at that floor\'s level, and none is refused', () => {
    const plan = core({ patterns: [{ id: 'lift', wall: 'cs', opening: door, count: 1, floors: ['f1', 'f2', 'f3'] }] })
    const expanded = expandPatterns(plan)
    expect(expanded.issues).toEqual([])
    expect(expanded.plan.openings.map((o) => [o.id, o.wall, o.offset, o.sill])).toEqual([
      ['lift-f0-1', 'cs', 1, 0],
      ['lift-f1-1', 'cs', 1, 3],
      ['lift-f2-1', 'cs', 1, 6],
      ['lift-f3-1', 'cs', 1, 9],
    ])
    expect(codes(plan)).toEqual([])
    for (const floor of FLOORS) expect(planForFloor(expanded.plan, floor).openings.map((o) => [o.id, o.sill])).toEqual([[`lift-${floor}-1`, 0]])
  })

  it('still refuses a copy that shares a stretch of the wall at the same height', () => {
    const plan = core({
      openings: [{ id: 'own', wall: 'cs', ...door, offset: 1.2, floor: 'f2' }],
      patterns: [{ id: 'lift', wall: 'cs', opening: door, count: 1, floors: ['f1', 'f2'] }],
    })
    const expanded = expandPatterns(plan)
    expect(expanded.issues.map((i) => i.code)).toEqual(['pattern/overlaps-opening'])
    expect(expanded.placed.get('lift')).toEqual(['lift-f0-1', 'lift-f1-1'])
  })
})

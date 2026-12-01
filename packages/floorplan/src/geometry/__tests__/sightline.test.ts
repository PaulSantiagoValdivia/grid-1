/**
 * ARE-106: the sightline through an opening, on a flat 6 x 8 m on its walls' centre lines with a
 * front door in its south wall, a wall across the middle and a balcony door in its north wall.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { planSightline, sightlineTo } from '../sightline'

const wall = (id: string, start: [number, number], end: [number, number], more: Record<string, unknown> = {}) =>
  ({ id, start, end, thickness: 0.2, height: 2.5, ...more })
const door = (id: string, onWall: string, offset: number, width = 0.9) => ({ id, wall: onWall, type: 'door', offset, width, height: 2.1, sill: 0 })

/**
 * The front door's hole runs x 2 to 2.9; the balcony door's x 2.2 to 3.1 (the north wall runs
 * west from x 6); the middle door's x 2.4 to 3.3 when the middle wall has one.
 */
function flat(options: { middle?: 'door' | 'solid' | 'none'; north?: Record<string, unknown> } = {}): FloorPlan {
  const middle = options.middle ?? 'door'
  return parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [
      wall('s', [0, 0], [6, 0]),
      wall('e', [6, 0], [6, 8]),
      wall('n', [6, 8], [0, 8], options.north ?? {}),
      wall('w', [0, 8], [0, 0]),
      ...(middle === 'none' ? [] : [wall('m', [0, 4], [6, 4])]),
      wall('up', [0, 0], [6, 0], { floor: 'first' }),
    ],
    rooms: [],
    openings: [
      door('front', 's', 2),
      door('balcony', 'n', 2.9),
      ...(middle === 'door' ? [door('inner', 'm', 2.4)] : []),
      door('upstairs', 'up', 2),
    ],
    floors: [{ id: 'ground', name: 'Ground', level: 0 }, { id: 'first', name: 'First', level: 3 }],
  })
}

describe('the sightline through an opening', () => {
  it('reaches a door straight across with the overlap of the two holes and the distance between them', () => {
    const line = planSightline(flat({ middle: 'none' }), 'front')!
    expect(line.width).toBeCloseTo(0.9)
    const inward = line.sides[0]
    expect(inward.direction.y).toBeCloseTo(1)
    const balcony = inward.reaches.find((r) => r.opening === 'balcony')!
    expect(balcony.along).toBeCloseTo(8)
    expect(balcony.overlap).toBeCloseTo(0.7)
    expect(balcony.seen).toBeCloseTo(0.7)
    expect(balcony.offset).toBeCloseTo(0.2)
    expect(balcony.onLine).toBe(true)
    // The middle line leaves through the balcony door: no wall is solid on it.
    expect(inward.end).toBeNull()
    expect(inward.crossings.map((c) => c.opening)).toEqual(['balcony'])
    // The 0.2 m of the front door west of the balcony door meets the north wall.
    expect(inward.stops).toEqual([{ wall: 'n', along: expect.closeTo(8) as unknown as number, width: expect.closeTo(0.2) as unknown as number }])
    expect(inward.leaves).toBeCloseTo(0.7)
    // Outward nothing stands: the whole band leaves.
    expect(line.sides[1].reaches).toEqual([])
    expect(line.sides[1].leaves).toBeCloseTo(0.9)
  })

  it('passes a door in a wall between and keeps only what is seen through both', () => {
    const inward = planSightline(flat(), 'front')!.sides[0]
    expect(inward.reaches.map((r) => r.opening)).toEqual(['inner', 'balcony'])
    const [inner, balcony] = inward.reaches
    expect(inner!.along).toBeCloseTo(4)
    expect(inner!.overlap).toBeCloseTo(0.5)
    expect(inner!.seen).toBeCloseTo(0.5)
    expect(balcony!.overlap).toBeCloseTo(0.7)
    expect(balcony!.seen).toBeCloseTo(0.5)
    expect(inward.crossings.map((c) => [c.wall, c.opening])).toEqual([['m', 'inner'], ['n', 'balcony']])
    expect(inward.stops.map((s) => [s.wall, Number(s.width.toFixed(3))])).toEqual([['m', 0.4]])
  })

  it('ends on a solid wall between', () => {
    const inward = planSightline(flat({ middle: 'solid' }), 'front')!.sides[0]
    expect(inward.end?.wall).toBe('m')
    expect(inward.end?.along).toBeCloseTo(4)
    expect(inward.end?.at.x).toBeCloseTo(2.45)
    expect(inward.reaches).toEqual([])
    expect(inward.leaves).toBe(0)
    expect(inward.stops.map((s) => s.wall)).toEqual(['m'])
  })

  it('says where another opening stands against the line', () => {
    const plan = flat()
    const line = planSightline(plan, 'front')!
    const to = sightlineTo(plan, line, 'balcony')!
    expect(to).toMatchObject({ sameFloor: true, side: 0, onLine: true })
    expect(to.along).toBeCloseTo(8)
    expect(to.offset).toBeCloseTo(0.2)
    expect(to.overlap).toBeCloseTo(0.7)
    expect(to.seen).toBeCloseTo(0.5)
    expect(sightlineTo(plan, line, 'upstairs')).toMatchObject({ sameFloor: false, side: null, seen: 0 })
    const behind = sightlineTo(flat({ middle: 'solid' }), planSightline(flat({ middle: 'solid' }), 'front')!, 'balcony')!
    expect(behind.overlap).toBeCloseTo(0.7)
    expect(behind.seen).toBe(0)
  })

  it('ends on a curved wall where the line meets its curve', () => {
    const plan = flat({ middle: 'none', north: { arc: { centre: [3, 4], sweep: 2 * (Math.atan2(3, 4) * 180) / Math.PI } } })
    const inward = planSightline({ ...plan, openings: plan.openings.filter((o) => o.id !== 'balcony') }, 'front')!.sides[0]
    expect(inward.end?.wall).toBe('n')
    expect(inward.end?.along).toBeCloseTo(4 + Math.sqrt(25 - 0.55 ** 2), 1)
  })

  it('has none for an opening the plan does not hold', () => {
    expect(planSightline(flat(), 'nowhere')).toBeNull()
  })
})

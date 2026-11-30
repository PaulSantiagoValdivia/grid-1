/**
 * ARE-89: the site's vehicle lanes measured: each lane's length and how many vehicles it holds,
 * the markings' lengths, and the way driven from one lane to another along the lanes.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../../rooms/compile'
import { FloorPlanSchema, safeParseFloorPlan, type SiteThing } from '../../types/floorplan'
import { laneMeasures, laneRoute, vehiclesHeld } from '../lanes'
import { limit } from '../tolerances'

const HOUSE = ['walls outside 0.3 inside 0.1 height 2.7', 'room office "Office" office 8.4 x 9.4 at 0.3,0.3', 'plot 200 x 100 at -50,-80']

/** A plan whose site holds the lanes and markings given, each as its site thing. */
function planWith(...things: Partial<SiteThing>[]) {
  const result = compileRoomsText(HOUSE.join('\n'))
  expect(result.problems).toEqual([])
  const raw = { ...result.plan!, site: { ...result.plan!.site, things } }
  const plan = safeParseFloorPlan(raw)
  expect(plan).not.toBeNull()
  return plan!
}

describe('how many vehicles a length holds', () => {
  it('counts n vehicles and the n - 1 gaps between them', () => {
    expect(vehiclesHeld(50, 4.5, 0.5)).toBe(10)
    expect(vehiclesHeld(49.4, 4.5, 0.5)).toBe(9)
    expect(vehiclesHeld(4.5, 4.5, 0.5)).toBe(1)
    expect(vehiclesHeld(4, 4.5, 0.5)).toBe(0)
    expect(vehiclesHeld(100, 16.5, 0)).toBe(6)
  })
})

describe('a lane measured', () => {
  const plan = planWith(
    { id: 'l1', kind: 'lane', points: [[0, -10], [100, -10]], width: 3, direction: 'one-way', label: 'Lane 1' },
    { id: 'l2', kind: 'lane', points: [[0, -20], [60, -20], [60, -60]], width: 3.5, vehicle: 16.5 },
    { id: 'stop', kind: 'marking', points: [[100, -11.5], [100, -8.5]], label: 'Stop line' },
  )

  it('gives its length along its centre line, its area and its direction', () => {
    const m = laneMeasures(plan)
    const l1 = m.lanes.find((l) => l.id === 'l1')!
    expect(l1.length).toBeCloseTo(100)
    expect(l1.area).toBeCloseTo(300)
    expect(l1.direction).toBe('one-way')
    expect(l1.directionStated).toBe(true)
    const l2 = m.lanes.find((l) => l.id === 'l2')!
    expect(l2.length).toBeCloseTo(100)
    expect(l2.direction).toBe('two-way')
    expect(l2.directionStated).toBe(false)
  })

  it('counts by the lane\'s own vehicle, else Grid\'s own, and says which', () => {
    const m = laneMeasures(plan)
    const l1 = m.lanes.find((l) => l.id === 'l1')!
    expect(l1.vehicle).toBe(limit('laneVehicleLength'))
    expect(l1.vehicleFrom).toBe('grid')
    expect(l1.gapFrom).toBe('grid')
    expect(l1.holds).toBe(vehiclesHeld(100, limit('laneVehicleLength'), limit('laneVehicleGap')))
    const l2 = m.lanes.find((l) => l.id === 'l2')!
    expect(l2.vehicleFrom).toBe('lane')
    expect(l2.holds).toBe(vehiclesHeld(100, 16.5, limit('laneVehicleGap')))
    expect(m.holds).toBe(l1.holds + l2.holds)
    expect(m.length).toBeCloseTo(200)
  })

  it('counts by the vehicle and gap asked, over every lane', () => {
    const m = laneMeasures(plan, { vehicle: 4.5, gap: 0.5 })
    expect(m.lanes.map((l) => [l.id, l.holds, l.vehicleFrom, l.gapFrom])).toEqual([['l1', 20, 'asked', 'asked'], ['l2', 20, 'asked', 'asked']])
    const l1 = m.lanes[0]!
    expect(l1.queue).toBeCloseTo(99.5)
    expect(l1.spare).toBeCloseTo(0.5)
  })

  it('gives each marking its length', () => {
    expect(laneMeasures(plan).markings).toEqual([{ id: 'stop', label: 'Stop line', length: 3 }])
  })
})

describe('a lane\'s own fields', () => {
  it('are refused on any other kind of thing, by name', () => {
    const result = compileRoomsText(HOUSE.join('\n'))
    const raw = { ...result.plan!, site: { ...result.plan!.site, things: [{ id: 'f', kind: 'fence', points: [[0, 0], [1, 0]], direction: 'one-way', vehicle: 5 }] } }
    const parsed = FloorPlanSchema.safeParse(raw)
    expect(parsed.success).toBe(false)
    const paths = parsed.error!.issues.map((i) => i.path.at(-1))
    expect(paths).toContain('direction')
    expect(paths).toContain('vehicle')
  })

  it('refuses a direction Grid does not know', () => {
    const result = compileRoomsText(HOUSE.join('\n'))
    const raw = { ...result.plan!, site: { ...result.plan!.site, things: [{ id: 'l', kind: 'lane', points: [[0, 0], [10, 0]], width: 3, direction: 'sideways' }] } }
    expect(FloorPlanSchema.safeParse(raw).success).toBe(false)
  })
})

describe('the way driven from one lane to another', () => {
  // In along a, on down c to d; b comes in to a's end; c is one-way, so d leads back to nothing.
  const plan = planWith(
    { id: 'a', kind: 'lane', points: [[0, 0], [50, 0]], width: 3, direction: 'one-way' },
    { id: 'b', kind: 'lane', points: [[50, 30], [50, 0]], width: 3, direction: 'one-way' },
    { id: 'c', kind: 'lane', points: [[50, 0], [50, -40], [100, -40]], width: 3, direction: 'one-way' },
    { id: 'd', kind: 'lane', points: [[100, -40], [100, 30]], width: 3 },
    { id: 'apart', kind: 'lane', points: [[-40, -70], [-20, -70]], width: 3 },
  )

  it('follows the one-way lanes from the start of one to the end of the other', () => {
    const route = laneRoute(plan, 'a', 'd')
    expect(route.found).toBe(true)
    expect(route.lanes).toEqual(['a', 'c', 'd'])
    expect(route.length).toBeCloseTo(50 + 90 + 70)
  })

  it('finds no way against a one-way lane', () => {
    const route = laneRoute(plan, 'd', 'a')
    expect(route.found).toBe(false)
    expect(route.length).toBeNull()
  })

  it('finds no way to a lane that joins none', () => {
    expect(laneRoute(plan, 'a', 'apart').found).toBe(false)
  })

  it('drives a lane to itself along its length', () => {
    expect(laneRoute(plan, 'c', 'c')).toEqual({ from: 'c', to: 'c', found: true, length: 90, lanes: ['c'] })
  })

  it('throws on a lane that is not there', () => {
    expect(() => laneRoute(plan, 'a', 'nowhere')).toThrow(RangeError)
  })
})

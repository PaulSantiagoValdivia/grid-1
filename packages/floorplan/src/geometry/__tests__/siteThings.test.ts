/**
 * WRT-90: the site's things measured, totalled for an estimate, the plot's soft remainder and the
 * things placed wrong. A 9 × 10 m house, its outside faces from 0,0 to 9,10, on a 30 × 40 m plot
 * from -10,-20.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../../rooms/compile'
import { safeParseFloorPlan } from '../../types/floorplan'
import { siteMeasures } from '../site'
import { siteThingMeasures } from '../siteThings'

const HOUSE = ['walls outside 0.3 inside 0.1 height 2.7', 'room living "Living" living 8.4 x 9.4 at 0.3,0.3', 'door front in living south, centred, 0.9 wide, opens in', 'plot 30 x 40 at -10,-20']
const planOf = (...lines: string[]) => {
  const result = compileRoomsText([...HOUSE, ...lines].join('\n'))
  expect(result.problems).toEqual([])
  return safeParseFloorPlan(result.plan)!
}
const measured = (...lines: string[]) => {
  const plan = planOf(...lines)
  return siteThingMeasures(plan, siteMeasures(plan))
}
const near = (value: number | null | undefined, to: number): void => expect(value).toBeCloseTo(to, 6)

describe('the site\'s things measured', () => {
  const m = measured(
    'site fence -10,-20 20,-20',
    'site gate 0,-20 1,-20',
    'site paving patio 0,-3 9,-3 9,0 0,0',
    'site path 4.5,-20 4.5,-3 width 1.2',
    'site parking cp 10,-18 18,-18 18,-10 10,-10 bays 8',
    'site lawn 0,11 9,11 9,18 0,18',
    'site road r1 -10,-25 20,-25 width 5',
    'site pool 15,10 24,10 24,15 15,15',
  )

  it('gives each thing its length or area by its shape', () => {
    const of = (id: string) => m.things.find((t) => t.id === id)!
    near(of('fence-1').length, 30)
    expect(of('fence-1').area).toBeNull()
    near(of('patio').area, 27)
    near(of('path-1').area, 20.4)
    near(of('path-1').length, 17)
    expect(of('cp').bays).toBe(8)
  })

  it('totals them for an estimate: fences in metres, paving and paths, roads and parking, lawn and water in square metres, the bays counted', () => {
    const total = (group: string) => m.estimate.find((e) => e.group === group)?.total
    near(total('fences'), 31)
    near(total('paving'), 47.4)
    near(total('roads'), 64 + 150)
    near(total('soft'), 63)
    near(total('water'), 45)
    expect(m.bays).toBe(8)
  })

  it('measures the soft remainder of the plot: less the building and every hard surface inside the boundary', () => {
    near(m.softRemainder, 1200 - 90 - 27 - 20.4 - 64 - 25)
  })

  it('says a pool past the boundary, and not a fence drawn on it or a road outside it', () => {
    expect(m.placing).toEqual([{ id: 'pool-1', kind: 'pool', label: 'pool', what: 'past', amount: 4 }])
  })
})

describe('the site\'s things placed against the building', () => {
  it('says a tree whose trunk stands inside the building, and one whose canopy reaches over it', () => {
    const m = measured('site tree oak at 4,5 canopy 6', 'site tree ash at 12,5 canopy 8', 'site tree elm at 16,5 canopy 2')
    expect(m.placing.map((p) => [p.id, p.what])).toEqual([['oak', 'under'], ['ash', 'canopy']])
    expect(m.placing[1]!.amount).toBeGreaterThan(1)
  })

  it('says a pool or a hedge under the building, and not paving drawn up to its wall', () => {
    const m = measured('site pool 2,2 6,2 6,6 2,6', 'site hedge 4,-5 4,5', 'site paving 0,-3 9,-3 9,0 0,0')
    expect(m.placing.map((p) => [p.id, p.what])).toEqual([['pool-1', 'under'], ['hedge-1', 'under']])
    near(m.placing[0]!.amount, 16)
  })

  it('measures no remainder with no boundary, and says nothing of a thing it cannot place', () => {
    const result = compileRoomsText(['walls outside 0.3 inside 0.1 height 2.7', 'room living "Living" living 8.4 x 9.4 at 0.3,0.3', 'site lawn 0,11 9,11 9,18 0,18'].join('\n'))
    const plan = safeParseFloorPlan(result.plan)!
    const m = siteThingMeasures(plan, siteMeasures(plan))
    expect(m.softRemainder).toBeNull()
    expect(m.placing).toEqual([])
  })
})

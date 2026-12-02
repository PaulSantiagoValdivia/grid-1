/**
 * CMD-100: a site of many buildings, each on floors of its own. What is worked out per floor must
 * not push out what is kept for the whole plan, nor read every other floor again.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { floorById } from '../floorById'
import { planForFloor } from '../floors'
import { deepFreeze, KEPT_PER_PLAN } from '../kept'
import { statedOutline } from '../massing'
import { indexPlan } from '../plan'
import { footprintFloors, siteMeasures } from '../site'
import { validatePlan } from '../validate'

/** `count` blocks of massing, two floors each, in rows, on a plot round them all. */
function masterplan(count: number): FloorPlan {
  const across = Math.ceil(Math.sqrt(count))
  const floors: unknown[] = []
  const buildings: unknown[] = []
  for (let i = 0; i < count; i++) {
    const x = (i % across) * 25
    const y = Math.floor(i / across) * 25
    const outline = [[x, y], [x + 12, y], [x + 12, y + 10], [x, y + 10]]
    floors.push({ id: `b${i}g`, name: `B${i} ground`, level: 0, height: 3, outline }, { id: `b${i}1`, name: `B${i} first`, level: 1, height: 3, outline })
    buildings.push({ id: `block-${i}`, name: `Block ${i}`, floors: [`b${i}g`, `b${i}1`] })
  }
  const side = across * 25 + 10
  return parseFloorPlan({ version: '1', units: 'm', floors, buildings, walls: [], rooms: [], openings: [], site: { boundary: [[-10, -10], [side, -10], [side, side], [-10, side]] } })
}

describe('a site of many buildings (CMD-100)', () => {
  const plan = deepFreeze(masterplan(30))

  it('keeps its index while every floor is sliced, more floors than the plan keeps answers', () => {
    expect(plan.floors!.length).toBeGreaterThan(KEPT_PER_PLAN)
    const index = indexPlan(plan)
    for (const floor of plan.floors!) planForFloor(plan, floor.id)
    expect(indexPlan(plan)).toBe(index)
    expect(planForFloor(plan, 'b0g')).toBe(planForFloor(plan, 'b0g'))
  })

  it('checks a slice\'s spaces on its own floor, and finds the same faults on it as the whole plan', () => {
    const slice = planForFloor(plan, 'b3g')
    const own = validatePlan(slice).issues.filter((issue) => issue.id === 'b3g')
    const whole = validatePlan(plan).issues.filter((issue) => issue.id === 'b3g')
    expect(own.map((issue) => issue.code)).toEqual(whole.map((issue) => issue.code))
    expect(validatePlan(slice).issues.some((issue) => issue.entity === 'floor' && issue.id === 'b7g' && issue.code.startsWith('floor/spaces'))).toBe(false)
  })

  it('measures the site once for a frozen plan, and every building against the others', () => {
    const site = siteMeasures(plan)
    expect(siteMeasures(plan)).toBe(site)
    expect(site.buildings).toHaveLength(30)
    expect(site.faces).toHaveLength(30 * 4)
    expect(site.apart).toHaveLength((30 * 29) / 2)
    expect(footprintFloors(plan)).toHaveLength(60)
    // A copy each time: a caller's list is its own.
    expect(footprintFloors(plan)).not.toBe(footprintFloors(plan))
  })

  it('finds a floor by id in a frozen list, the first of an id, and in a list that may change', () => {
    expect(floorById(plan.floors, 'b12g')?.name).toBe('B12 ground')
    expect(floorById(plan.floors, 'nowhere')).toBeUndefined()
    expect(floorById(undefined, 'b0g')).toBeUndefined()
    const twice = deepFreeze([{ id: 'a', name: 'First', level: 0 }, { id: 'a', name: 'Second', level: 1 }])
    expect(floorById(twice, 'a')?.name).toBe('First')
    const open = [{ id: 'a', name: 'Before', level: 0 }]
    expect(floorById(open, 'a')?.name).toBe('Before')
    open[0] = { id: 'a', name: 'After', level: 0 }
    expect(floorById(open, 'a')?.name).toBe('After')
    expect(statedOutline(plan, 'b1g')).toEqual([[[25, 0], [37, 0], [37, 10], [25, 10], [25, 0]]])
  })
})

/** ARE-120: the areas per kind of building or zone, with the shared core and plant apart. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planAreas } from '../areas'
import { areasBy, statedGroups } from '../areasBy'
import { surveyPlan } from '../survey'
import { mixedTower } from './areasByPlan'

function measured(raw: unknown) {
  const plan = parseFloorPlan(raw)
  return { plan, areas: planAreas(surveyPlan(plan)) }
}

const total = (values: readonly (number | null)[]): number => values.reduce<number>((sum, v) => sum + (v ?? Number.NaN), 0)

describe('ARE-120: areas by kind of building', () => {
  const { plan, areas } = measured(mixedTower())
  const by = areasBy(plan, areas, 'kind')
  const group = (name: string) => by.groups.find((g) => g.group === name)!

  it('gives each floor\'s kind its own net by use, leaving the core out', () => {
    expect(by.groups.map((g) => g.group)).toEqual(['shop', 'hotel', 'flats'])
    expect(Object.keys(group('hotel').byUse).sort()).toEqual(['bedroom', 'corridor'])
    expect(group('hotel').floors).toEqual(['f1'])
    const hotelRooms = areas.floors.find((f) => f.floor === 'f1')!.rooms.filter((r) => r.use === 'bedroom' || r.use === 'corridor')
    expect(group('hotel').net).toBeCloseTo(total(hotelRooms.map((r) => r.net)), 9)
  })

  it('names the core apart: the stair, lift and plant rooms the totals count', () => {
    expect(by.core.uses).toEqual(['stair', 'lift', 'plant'])
    expect(Object.keys(by.core.byUse).sort()).toEqual(['lift', 'plant', 'stair'])
    expect(by.core.floors).toEqual(['g', 'f1', 'f2'])
    expect(by.core.net).toBeGreaterThan(0)
  })

  it('adds up, groups and core, to the net and to each gross figure', () => {
    expect(total([...by.groups.map((g) => g.net), by.core.net])).toBeCloseTo(areas.net, 6)
    expect(total([...by.groups.map((g) => g.grossInternal), by.core.grossInternal])).toBeCloseTo(areas.grossInternal!, 6)
    expect(total([...by.groups.map((g) => g.grossExternal), by.core.grossExternal])).toBeCloseTo(areas.grossExternal!, 6)
    expect(total(by.groups.map((g) => g.withCore.grossInternal))).toBeCloseTo(areas.grossInternal!, 6)
    expect(total(by.groups.map((g) => g.withCore.net))).toBeCloseTo(areas.net, 6)
  })

  it('shares a floor\'s gross by net on it, and the core by each group\'s net', () => {
    const f1 = areas.floors.find((f) => f.floor === 'f1')!
    const counted = f1.rooms.filter((r) => r.countedWith === undefined)
    const plant = counted.find((r) => r.use === 'plant')!.net!
    expect(group('hotel').grossInternal).toBeCloseTo(f1.grossInternal! * group('hotel').net / (group('hotel').net + plant), 9)
    const own = total(by.groups.map((g) => g.net))
    expect(group('shop').coreShare.net).toBeCloseTo(by.core.net * group('shop').net / own, 9)
  })

  it('states groups only where the floors state kinds', () => {
    expect(statedGroups(plan, areas, 'kind')).toEqual(['shop', 'hotel', 'flats'])
    const plain = measured(mixedTower({ kinds: false }))
    expect(statedGroups(plain.plan, plain.areas, 'kind')).toEqual([])
    expect(areasBy(plain.plan, plain.areas, 'kind').groups.map((g) => g.group)).toEqual([null])
  })
})

describe('ARE-120: areas by zone', () => {
  const { plan, areas } = measured(mixedTower({ zones: true }))
  const by = areasBy(plan, areas, 'zone')

  it('reads each room\'s zone fact, else its floor\'s, else none', () => {
    expect(by.groups.map((g) => g.group)).toEqual(['Retail', null, 'Hotel', 'Residences'])
    const hotel = by.groups.find((g) => g.group === 'Hotel')!
    expect(Object.keys(hotel.byUse).sort()).toEqual(['bedroom', 'corridor'])
    const none = by.groups.find((g) => g.group === null)!
    expect(Object.keys(none.byUse)).toEqual(['corridor'])
    expect(none.floors).toEqual(['g', 'f2'])
    expect(total([...by.groups.map((g) => g.grossExternal), by.core.grossExternal])).toBeCloseTo(areas.grossExternal!, 6)
    expect([...statedGroups(plan, areas, 'zone')].sort()).toEqual(['Hotel', 'Residences', 'Retail'])
  })
})

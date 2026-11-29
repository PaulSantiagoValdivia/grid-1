/** ARE-83: the beds counted from the plan, per room, zone and floor, and the area per bed they give. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planAreas } from '../areas'
import { bedsIn, planBeds } from '../beds'
import { lettableFigures, peopleRatios } from '../lettable'
import { planSeating } from '../seats'
import { surveyPlan } from '../survey'
import { bed, bedsPlan } from './bedsPlan'

const survey = (items: unknown[], uses?: { c?: string; zones?: string }) => surveyPlan(parseFloorPlan(bedsPlan(items, uses)))

describe('ARE-83: the beds of a plan', () => {
  it('counts each bed drawn once, in the room that holds it, whatever its size', () => {
    const beds = planBeds(survey([bed('a1', 2, 2), bed('b1', 5, 2), { ...bed('b2', 7, 2), size: [1.6, 2] }]))
    expect(beds.rooms.map((r) => [r.id, r.beds, r.from])).toEqual([['a', 1, 'items'], ['b', 2, 'items']])
    expect([beds.total, beds.fromItems, beds.fromBedrooms]).toEqual([3, 3, 0])
    expect(beds.floors.get('ground')).toBe(3)
  })

  it('gives a bedroom with no bed drawn one bed, and a room with bedroom zones one per zone', () => {
    const beds = planBeds(survey([], { zones: 'bedroom' }))
    expect(beds.rooms.map((r) => [r.id, r.beds, r.from])).toEqual([['a', 1, 'bedrooms'], ['b', 1, 'bedrooms'], ['c', 2, 'bedrooms']])
    expect([beds.total, beds.fromItems, beds.fromBedrooms]).toEqual([4, 0, 4])
    // A zone's id gives its room's beds, and a room is counted once however it is named.
    expect(bedsIn(beds, ['c1'])).toBe(2)
    expect(bedsIn(beds, ['c', 'c1', 'c2', 'a'])).toBe(3)
  })

  it('counts a bed drawn in a zone in its room, and then reads no bed from the zones\' use', () => {
    const beds = planBeds(survey([bed('z1', 9, 2)], { zones: 'bedroom' }))
    expect(beds.byRoom.get('c')).toMatchObject({ beds: 1, from: 'items' })
    expect(beds.byRoom.get('c2')).toBe(beds.byRoom.get('c'))
    expect(beds.total).toBe(3)
  })

  it('counts nothing on a plan with no bed and no bedroom', () => {
    const beds = planBeds(survey([], { c: 'living' }))
    expect(beds.total).toBe(2)
    const none = planBeds(surveyPlan(parseFloorPlan({ ...(bedsPlan([]) as object), rooms: (bedsPlan([]) as { rooms: { use: string }[] }).rooms.map((r) => ({ ...r, use: 'office' })) })))
    expect([none.total, none.rooms.length]).toEqual([0, 0])
  })
})

describe('ARE-83: the area per bed', () => {
  const ratios = (s: ReturnType<typeof survey>, given: Parameters<typeof peopleRatios>[2] = {}) => {
    const areas = planAreas(s)
    return { areas, people: peopleRatios(areas, lettableFigures(areas), given, { ...planSeating(s).plan, beds: planBeds(s) }) }
  }
  const netOf = (areas: ReturnType<typeof planAreas>, id: string): number => areas.floors.flatMap((f) => f.rooms).find((r) => r.id === id)!.net!

  it('gives the area per bed from the beds counted, with no figure, and the support area of the rooms with none', () => {
    const s = survey([bed('a1', 2, 2), bed('b1', 5, 2), bed('b2', 7, 2)])
    const { areas, people } = ratios(s)
    const beds = people.find((r) => r.kind === 'beds')!
    expect(beds).toMatchObject({ count: 3, from: 'counted', rooms: [] })
    expect(beds.per.net).toBeCloseTo(areas.net / 3, 9)
    expect(beds.per.grossInternal).toBeCloseTo(areas.grossInternal! / 3, 9)
    expect(beds.per.support).toBeCloseTo(netOf(areas, 'c') / 3, 9)
  })

  it('gives no area per bed of its own on a plan of bedrooms with no bed drawn, as a home', () => {
    const { people } = ratios(survey([], { zones: 'bedroom' }))
    expect(people).toEqual([])
  })

  it('keeps the person\'s figure first, with its support area over their count', () => {
    const s = survey([bed('a1', 2, 2)])
    const { areas, people } = ratios(s, { asked: { beds: { count: 10 } } })
    const beds = people.find((r) => r.kind === 'beds')!
    expect(beds).toMatchObject({ count: 10, from: 'asked' })
    expect(beds.per.net).toBeCloseTo(areas.net / 10, 9)
    // Room b is a bedroom with no bed drawn, so it holds one: only c is support.
    expect(beds.per.support).toBeCloseTo(netOf(areas, 'c') / 10, 9)
  })

  it('gives no support area for the other figures, and none at all when it is not given the beds', () => {
    const s = survey([bed('a1', 2, 2)])
    const areas = planAreas(s)
    const plain = peopleRatios(areas, lettableFigures(areas), { asked: { keys: { count: 4 } } }, planSeating(s).plan)
    expect(plain.map((r) => r.kind)).toEqual(['keys'])
    expect(Object.hasOwn(plain[0]!.per, 'support')).toBe(false)
  })
})

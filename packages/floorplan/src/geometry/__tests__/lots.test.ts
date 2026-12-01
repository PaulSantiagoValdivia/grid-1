/**
 * ARE-95: the lots of a community and the house placed on each by reference, against figures
 * worked by hand: a lot 15 m wide and 30 m deep, and a house footprint 10 m by 8 m whose box
 * runs from (0, 0) to (10, 8).
 */
import type { MultiPolygon } from 'polygon-clipping'
import { describe, expect, it } from 'vitest'
import { LotSchema, SiteSchema, type Lot } from '../../types/floorplan'
import { houseTransform, lotOverlaps, placeHouse, planLot, planLots } from '../lots'
import { planSite, siteExtent } from '../plot'

const LOT: Lot = { id: 'L1', points: [[0, 0], [15, 0], [15, 30], [0, 30]], status: 'available', type: 'standard', view: 'lake' }
const HOUSE: MultiPolygon = [[[[0, 0], [10, 0], [10, 8], [0, 8], [0, 0]]]]

describe('ARE-95 a lot in the plan', () => {
  it('takes a lot with its facts and house, and refuses an id the site\'s things or water hold', () => {
    expect(LotSchema.safeParse({ ...LOT, label: 'Lot 1', properties: { price: 120000 }, house: { plan: 'houses/a.json', turn: 90, mirror: true } }).success).toBe(true)
    expect(LotSchema.safeParse({ ...LOT, points: [[0, 0], [1, 1]] }).success).toBe(false)
    expect(LotSchema.safeParse({ ...LOT, house: { plan: '' } }).success).toBe(false)
    const shared = SiteSchema.safeParse({ things: [{ id: 'L1', kind: 'tree', at: [0, 0] }], lots: [LOT] })
    expect(shared.error!.issues[0]!.path).toEqual(['lots', 0, 'id'])
    const twice = SiteSchema.safeParse({ lots: [LOT, { ...LOT }] })
    expect(twice.error!.issues[0]!.path).toEqual(['lots', 1, 'id'])
  })
})

describe('ARE-95 a lot measured', () => {
  it('gives its area, the length round it and its middle, with its words kept', () => {
    const lot = planLot(LOT)
    expect(lot.area).toBeCloseTo(450, 9)
    expect(lot.perimeter).toBeCloseTo(90, 9)
    expect(lot.middle[0]).toBeCloseTo(7.5, 9)
    expect(lot.middle[1]).toBeCloseTo(15, 9)
    expect([lot.status, lot.type, lot.view, lot.crosses]).toEqual(['available', 'standard', 'lake', false])
  })

  it('takes the middle of an L-shaped lot\'s area, not of its corners', () => {
    const lot = planLot({ id: 'L', points: [[0, 0], [20, 0], [20, 10], [10, 10], [10, 20], [0, 20]] })
    expect(lot.area).toBeCloseTo(300, 9)
    expect(lot.middle[0]).toBeCloseTo(25 / 3, 9)
    expect(lot.middle[1]).toBeCloseTo(25 / 3, 9)
  })

  it('draws a lot that crosses itself and measures no area for it', () => {
    const lot = planLot({ id: 'bow', points: [[0, 0], [10, 10], [10, 0], [0, 10]] })
    expect(lot.crosses).toBe(true)
    expect(lot.area).toBe(0)
  })

  it('lists lots that share ground, and not lots that only touch or leave ground between them', () => {
    const lots = planLots({ site: { lots: [LOT, { id: 'L2', points: [[15, 0], [30, 0], [30, 30], [15, 30]] }, { id: 'L3', points: [[10, 0], [20, 0], [20, 5], [10, 5]] }, { id: 'L4', points: [[40, 0], [50, 0], [50, 10], [40, 10]] }] } })
    const overlaps = lotOverlaps(lots)
    expect(overlaps.map((o) => [o.a, o.b])).toEqual([['L1', 'L3'], ['L2', 'L3']])
    expect(overlaps[0]!.area).toBeCloseTo(25, 6)
  })
})

describe('ARE-95 a house placed on its lot by reference', () => {
  it('stands at the lot\'s middle when no place is given, and covers its share of the lot', () => {
    const placed = placeHouse(planLot({ ...LOT, house: { plan: 'a.json' } }), HOUSE)!
    expect(placed.area).toBeCloseTo(80, 9)
    expect(placed.coverage).toBeCloseTo(80 / 450, 9)
    expect(placed.outside).toBe(0)
    const xs = placed.pieces[0]![0]!.map((p) => p[0])
    const ys = placed.pieces[0]![0]!.map((p) => p[1])
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([2.5, 12.5, 11, 19])
  })

  it('turns a quarter turn about its middle and mirrors left to right first', () => {
    const move = houseTransform([5, 4], [0, 0], 90, false)
    const [x, y] = move([10, 4])
    expect(x).toBeCloseTo(0, 9)
    expect(y).toBeCloseTo(5, 9)
    const mirrored = houseTransform([5, 4], [0, 0], 90, true)
    const [mx, my] = mirrored([10, 4])
    expect(mx).toBeCloseTo(0, 9)
    expect(my).toBeCloseTo(-5, 9)
  })

  it('measures how much of a house stands past its lot\'s edge', () => {
    const placed = placeHouse(planLot({ ...LOT, house: { plan: 'a.json', at: [15, 15] } }), HOUSE)!
    expect(placed.outside).toBeCloseTo(40, 6)
  })

  it('places nothing for a lot with no house or a house with no footprint', () => {
    expect(placeHouse(planLot(LOT), HOUSE)).toBeNull()
    expect(placeHouse(planLot({ ...LOT, house: { plan: 'a.json' } }), [])).toBeNull()
  })
})

describe('ARE-95 lots as a view draws them', () => {
  it('gives each lot its outline, its name and status, and reaches them in the site\'s extent', () => {
    const site = planSite({ site: { lots: [{ ...LOT, label: 'Lot 1' }] } })!
    expect(site.lots).toEqual([{ id: 'L1', label: 'Lot 1', status: 'available', ring: [{ x: 0, y: 0 }, { x: 15, y: 0 }, { x: 15, y: 30 }, { x: 0, y: 30 }], labelAt: expect.anything() }])
    expect(siteExtent(site)).toHaveLength(4)
    expect(planSite({ site: {} })).toBeNull()
  })
})

/**
 * VEW-91: a pond on the site with its normal water level, the top of its bank, a shelf and the
 * slope of its sides, measured against figures worked by hand for a square pond 20 m across: its
 * sides fall 3 m across per metre, a shelf 2 m wide lies 0.5 m down, the bottom is 2 m down and
 * the bank's top 1 m up.
 */
import { describe, expect, it } from 'vitest'
import { SiteSchema, WaterBodySchema, type WaterBody } from '../../types/floorplan'
import { bedLevelAt, waterCrossings, waterDrawing, waterFigures, waterVolumeBetween } from '../water'

const POND: WaterBody = {
  id: 'pond',
  points: [[0, 0], [20, 0], [20, 20], [0, 20]],
  level: 0,
  bank: 1,
  bottom: -2,
  slope: 3,
  shelf: { width: 2, depth: 0.5 },
}

describe('VEW-91 a water body in the plan', () => {
  it('takes a pond and refuses a bank below its water, a bottom above it, a shelf as deep as the bottom and a shared id', () => {
    expect(WaterBodySchema.safeParse(POND).success).toBe(true)
    expect(WaterBodySchema.safeParse({ ...POND, bank: -1 }).error!.issues[0]!.path).toEqual(['bank'])
    expect(WaterBodySchema.safeParse({ ...POND, bottom: 0.5 }).error!.issues[0]!.path).toEqual(['bottom'])
    expect(WaterBodySchema.safeParse({ ...POND, shelf: { width: 2, depth: 2 } }).error!.issues[0]!.path).toEqual(['shelf'])
    const shared = SiteSchema.safeParse({ things: [{ id: 'pond', kind: 'tree', at: [0, 0] }], water: [POND] })
    expect(shared.error!.issues[0]!.path).toEqual(['water', 0, 'id'])
  })
})

describe('VEW-91 a water body measured', () => {
  const figures = waterFigures(POND)

  it('gives its area and shoreline at normal water level', () => {
    expect(figures.area).toBeCloseTo(400, 6)
    expect(figures.shoreline).toBeCloseTo(80, 6)
  })

  it('gives the shelf band, between the shoreline and the shelf\'s inner edge 3.5 m in', () => {
    // 20 x 20 less the 13 x 13 inside the shelf.
    expect(figures.shelfBand).toBeCloseTo(400 - 169, 3)
  })

  it('gives the area inside the top of the bank, its corners rounded', () => {
    // 400 + 80 x 3 + a circle of 3 m at the corners (drawn in 16 pieces, a little outside it).
    expect(figures.bankArea!).toBeGreaterThan(640 + Math.PI * 9 - 0.01)
    expect(figures.bankArea!).toBeLessThan(640 + Math.PI * 9 + 0.5)
  })

  it('gives the volume below the water, a frustum to the shelf and one below it', () => {
    // (20³ - 17³) / 18 above the shelf and (13³ - 4³) / 18 below it.
    expect(figures.volumeBelow!).toBeCloseTo(171.5 + 118.5, 3)
    expect(waterVolumeBetween(POND, -2, -0.5)).toBeCloseTo(118.5, 3)
  })

  it('gives the volume between the water and the bank\'s top, and between any two levels read inside them', () => {
    expect(figures.volumeAbove!).toBeGreaterThan(400 + 120 + 3 * Math.PI - 0.01)
    expect(figures.volumeAbove!).toBeLessThan(400 + 120 + 3 * Math.PI + 0.2)
    expect(waterVolumeBetween(POND, -5, 0)).toBeCloseTo(figures.volumeBelow!, 6)
    expect(waterVolumeBetween(POND, 0, -0.5)).toBeCloseTo(171.5, 3)
  })

  it('leaves out what the site does not state', () => {
    const bare = waterFigures({ id: 'lake', points: POND.points, level: -1 })
    expect(bare).toMatchObject({ area: 400, shelfBand: null, bankArea: null, volumeBelow: null, volumeAbove: null })
  })
})

describe('VEW-91 a water body drawn', () => {
  it('gives its shoreline, the shelf\'s inner edge and the bank\'s top', () => {
    const drawn = waterDrawing(POND)
    expect(drawn.shoreline).toHaveLength(4)
    expect(drawn.shelfEdge).toHaveLength(1)
    expect(Math.min(...drawn.shelfEdge[0]!.map((p) => p[0]))).toBeCloseTo(3.5, 6)
    expect(Math.min(...drawn.bankTop[0]!.map((p) => p[0]))).toBeLessThan(-2.99)
  })

  it('gives the bed down the side, across the shelf and down to the bottom', () => {
    expect(bedLevelAt(POND, 1)).toBeCloseTo(-1 / 3, 6)
    expect(bedLevelAt(POND, 2.5)).toBeCloseTo(-0.5, 6)
    expect(bedLevelAt(POND, 10)).toBe(-2)
  })

  it('gives a section line\'s stretch through the water with its bed', () => {
    const [crossing, ...more] = waterCrossings({ site: { water: [POND] } }, [-10, 10], [30, 10])
    expect(more).toEqual([])
    expect(crossing!.x0).toBeCloseTo(10, 6)
    expect(crossing!.x1).toBeCloseTo(30, 6)
    expect(crossing!.bed[0]).toEqual([10, 0])
    expect(Math.min(...crossing!.bed.map((p) => p[1]))).toBe(-2)
  })
})

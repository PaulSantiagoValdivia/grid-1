/**
 * ARE-100: the person's height limit against every building, each met or missed with its margin,
 * from the datum the limit states, kept apart from the site's ground.
 *
 * Three massing buildings, no ground stated, each floor 3 m high under a 0.25 m roof slab: A one
 * floor, 3.25 m to its top by hand; B and C two floors, 3 + 0.25 + 3 + 0.25 = 6.50 m. Under a
 * 6 m limit B and C are both 0.50 m over, and A has 2.75 m to spare.
 */
import { describe, expect, it } from 'vitest'
import { groundLevel, type FloorPlan } from '@ongrid/floorplan/geometry'
import { METRES } from '@ongrid/floorplan/types/units'
import { heightLimitLines, heightLimitRows } from '../heightLimits'
import { siteLimits } from '../limits'
import type { FigureWish } from '../../brief/brief'

const square = (x: number, y: number, size = 10): [number, number][] => [[x, y], [x + size, y], [x + size, y + size], [x, y + size]]

const THREE = {
  version: '1',
  units: 'm',
  floors: [
    { id: 'a0', name: 'A ground', level: 0, height: 3, outline: square(0, 0) },
    { id: 'b0', name: 'B ground', level: 0, height: 3, outline: square(20, 0) },
    { id: 'b1', name: 'B first', level: 1, height: 3, outline: square(20, 0) },
    { id: 'c0', name: 'C ground', level: 0, height: 3, outline: square(40, 0) },
    { id: 'c1', name: 'C first', level: 1, height: 3, outline: square(40, 0) },
  ],
  buildings: [
    { id: 'A', name: 'Block A', floors: ['a0'] },
    { id: 'B', name: 'Block B', floors: ['b0', 'b1'] },
    { id: 'C', name: 'Block C', floors: ['c0', 'c1'] },
  ],
  walls: [],
  rooms: [],
  openings: [],
} as unknown as FloorPlan

const wish = (value: number, datum?: FigureWish['datum']): FigureWish => ({
  figure: 'building_height', value, rooms: [], uses: [], fact: null, routes: [], measure: null, door: null, level: 'must', source: 'given', quote: 'six metres at most',
  ...(datum === undefined ? {} : { datum }),
})

const brief = (rows: ReturnType<typeof heightLimitRows>): Array<[string | null, number | null, number | null, string]> => rows.map((r) => [r.building, r.used, r.margin, r.state])

describe('a height limit set against every building', () => {
  it('names each building over the limit, not only the tallest, each with its margin', () => {
    expect(brief(heightLimitRows(THREE, wish(6), METRES))).toEqual([
      ['A', 3.25, 2.75, 'met'],
      ['B', 6.5, -0.5, 'missed'],
      ['C', 6.5, -0.5, 'missed'],
    ])
    const limits = siteLimits(THREE, [wish(6)], METRES)
    expect(limits.map((l) => [l.limit, l.building, l.state, l.margin])).toEqual([
      ['building_height', 'A', 'met', 2.75],
      ['building_height', 'B', 'missed', -0.5],
      ['building_height', 'C', 'missed', -0.5],
    ])
    expect(limits[1]!.text).toContain('Building height of "Block B": used 6.50 m, your limit at most 6.00 m: not met, 0.50 m over.')
    expect(limits[2]!.text).toContain('Building height of "Block C": used 6.50 m, your limit at most 6.00 m: not met, 0.50 m over.')
    expect(limits[0]!.text).toContain('met, 2.75 m to spare')
  })

  it('measures from the road crown or a level stated with the limit, and the ground floor stays as it was', () => {
    const before = groundLevel(THREE).groundFloors.map((f) => f.id)
    const road = heightLimitRows(THREE, wish(6, { from: 'road', level: -0.4 }), METRES)
    expect(brief(road)).toEqual([
      ['A', 3.65, 2.35, 'met'],
      ['B', 6.9, -0.9, 'missed'],
      ['C', 6.9, -0.9, 'missed'],
    ])
    expect(road[1]!.datum).toEqual({ from: 'road', level: -0.4, words: "the road crown you state, at -0.40 m from the plan's 0" })
    expect(road[1]!.top).toBe(6.5)
    const level = heightLimitRows(THREE, wish(6, { from: 'level', level: 1 }), METRES)
    expect(brief(level).map(([b, , m, s]) => [b, m, s])).toEqual([['A', 3.75, 'met'], ['B', 0.5, 'met'], ['C', 0.5, 'met']])
    // The datum is the limit's own: the site's ground, and so the ground floors, are untouched.
    expect(groundLevel(THREE).groundFloors.map((f) => f.id)).toEqual(before)
  })

  it('reads the average finished ground round a building on a slope', () => {
    const sloped = { ...THREE, floors: [THREE.floors![0]], buildings: undefined, site: { groundSides: { north: 0, south: -2 } } } as unknown as FloorPlan
    const [row] = heightLimitRows(sloped, wish(6, { from: 'grade', level: null }), METRES)
    // The slope falls evenly from north to south, so round the square it averages its middle.
    expect(row!.datum.level).toBeCloseTo(-1, 2)
    expect(row!.used).toBeCloseTo(row!.top! + 1, 2)
    expect(row!.datum.words).toContain('the average finished ground round it')
  })

  it('gives a line to draw at each level the limit reaches, one for the buildings that share it', () => {
    const lines = heightLimitLines(heightLimitRows(THREE, wish(6, { from: 'road', level: -0.4 }), METRES), METRES)
    expect(lines).toEqual([{ level: 5.6, floors: ['a0', 'b0', 'b1', 'c0', 'c1'], words: 'Height limit 6.00 m from the road crown at -0.40 m: Block A, Block B, Block C' }])
  })

  it('keeps one line for a plan that names no building', () => {
    const one = { ...THREE, buildings: undefined } as unknown as FloorPlan
    const rows = heightLimitRows(one, wish(6), METRES)
    expect(rows.map((r) => r.building)).toEqual([null])
    expect(siteLimits(one, [wish(6)], METRES)[0]!.text).toMatch(/^Building height: used 6\.50 m, your limit at most 6\.00 m: not met, 0\.50 m over\./)
  })
})

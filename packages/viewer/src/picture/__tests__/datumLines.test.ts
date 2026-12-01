/**
 * ARE-91: an elevation draws each of the site's named datums as a dashed line across the facade
 * and marks it on the left with its level and its name, in the plan's units; a plan with no datum
 * draws as before.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { facadeFraming, facadeToSvg } from '../facade'
import { planFacade } from '@ongrid/floorplan/geometry'

const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 2.7, floor: 'ground' })

const house = (site: Record<string, unknown> = {}, display?: Record<string, unknown>): FloorPlan =>
  parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    walls: [wall('s', [0, 0], [10, 0]), wall('e', [10, 0], [10, 8]), wall('n', [10, 8], [0, 8]), wall('w', [0, 8], [0, 0])],
    rooms: [{ id: 'r', name: 'Living', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [],
    site,
    ...(display === undefined ? {} : { display }),
  })

const DATUMS = { datums: [{ id: 'flood', kind: 'flood', level: -0.6096, name: 'Base flood elevation' }, { id: 'crown', kind: 'street-crown', level: -1.8, name: 'Crown' }], datumReference: { name: 'NAVD88', zero: 2.7432 } }
const tags = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])

describe('the site\'s datums on an elevation (ARE-91)', () => {
  it('draws a dashed line at each datum and marks it with its level and name', () => {
    const svg = facadeToSvg(house(DATUMS), { side: 'south' })
    const lines = tags(svg, 'datum-line')
    expect(lines).toHaveLength(2)
    expect(lines.every((l) => l.includes('stroke-dasharray'))).toBe(true)
    expect(lines.find((l) => l.includes('data-datum="flood"'))).toContain('y1="0.6096"')
    expect(tags(svg, 'datum-level')).toHaveLength(2)
    expect(svg).toContain('−0.610 Base flood elevation (+2.134 NAVD88)')
  })

  it('writes the levels in feet and inches on a plan shown in feet', () => {
    const svg = facadeToSvg(house(DATUMS, { length: 'ft-in' }), { side: 'south' })
    expect(svg).toContain('−2\'-0" Base flood elevation (+7\'-0" NAVD88)')
  })

  it('frames a datum below the ground', () => {
    const facade = planFacade(house({ datums: [{ id: 'flood', kind: 'flood', level: -4 }] }), 'south')
    expect(facadeFraming(facade).min.y).toBeLessThan(-4)
  })

  it('draws a plan with no datum as before', () => {
    const svg = facadeToSvg(house(), { side: 'south' })
    expect(tags(svg, 'datum-line')).toHaveLength(0)
    expect(svg).not.toContain('facade-datums')
  })
})

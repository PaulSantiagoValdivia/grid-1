import { describe, expect, it } from 'vitest'
import { computeBounds, type FloorPlan } from '@ongrid/floorplan/geometry'
import { door, exterior, room, wall } from '@ongrid/floorplan/test-support/plans'
import { footprintsShown, planPicture, planToSvg } from '../planSvg'

/**
 * VEW-108: a site-sized floor's flats, each drawn as one footprint with its name and type, tinted
 * by type with a key, its rooms unlabelled and only the overall sizes drawn, titled a site plan.
 */

/** A villa of two rooms, 8 by 6 m, its corner at (x, y): a bedroom and a living room, a door in its south wall. */
function villa(id: string, x: number, y: number): Pick<FloorPlan, 'walls' | 'rooms' | 'openings'> {
  const p = (dx: number, dy: number): [number, number] => [x + dx, y + dy]
  return {
    walls: [
      exterior(`${id}-s1`, p(0, 0), p(4, 0)),
      exterior(`${id}-s2`, p(4, 0), p(8, 0)),
      exterior(`${id}-e`, p(8, 0), p(8, 6)),
      exterior(`${id}-n1`, p(8, 6), p(4, 6)),
      exterior(`${id}-n2`, p(4, 6), p(0, 6)),
      exterior(`${id}-w`, p(0, 6), p(0, 0)),
      wall(`${id}-mid`, p(4, 0), p(4, 6)),
    ],
    rooms: [room(`${id}-bed`, 'Bedroom', [`${id}-s1`, `${id}-mid`, `${id}-n2`, `${id}-w`]), room(`${id}-living`, 'Living room', [`${id}-s2`, `${id}-e`, `${id}-n1`, `${id}-mid`])],
    openings: [door(`${id}-door`, `${id}-s1`, 1.5), door(`${id}-inner`, `${id}-mid`, 2.5)],
  }
}

/** `count` villas in rows of four, `spacing` metres apart, every other one a pool villa, and a reception in no flat. */
function resort(count: number, spacing: number): FloorPlan {
  const villas = Array.from({ length: count }, (_, i) => villa(`v${i + 1}`, (i % 4) * spacing, Math.floor(i / 4) * spacing))
  const reception = villa('rc', -spacing, 0)
  return {
    version: '1',
    units: 'm',
    walls: [...villas.flatMap((v) => v.walls), ...reception.walls],
    rooms: [...villas.flatMap((v) => v.rooms), { ...reception.rooms[0]!, name: 'Reception' }, { ...reception.rooms[1]!, name: 'Office' }],
    openings: [...villas.flatMap((v) => v.openings), ...reception.openings],
    flatTypes: [{ id: 'garden', name: 'Garden villa' }, { id: 'pool', name: 'Pool villa' }],
    flats: villas.map((_, i) => ({ id: `v${i + 1}`, name: `Villa ${i + 1}`, type: i % 2 === 0 ? 'garden' : 'pool', rooms: [`v${i + 1}-bed`, `v${i + 1}-living`] })),
  }
}

const parts = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])
const texts = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`data-part="${part}"[^>]*>([^<]*)<`, 'g'))].map((m) => m[1]!)

describe('a site of small flats (VEW-108)', () => {
  const site = resort(12, 60)

  it('draws each flat as one footprint with its name and type, and no room label or size inside it', () => {
    const svg = planToSvg(site)
    const footprints = parts(svg, 'footprint')
    expect(footprints).toHaveLength(12)
    expect(texts(svg, 'footprint-name')).toEqual(Array.from({ length: 12 }, (_, i) => `Villa ${i + 1}`))
    expect(texts(svg, 'footprint-type')).toContain('Pool villa')
    // Two rooms are labelled: the reception's, in no flat, keyed by number under the drawing.
    expect(texts(svg, 'label')).toHaveLength(2)
    const key = JSON.stringify(planPicture(site).key?.nodes)
    expect(key).toContain('Reception')
    expect(key).not.toContain('Bedroom')
    expect(parts(svg, 'dimension').filter((d) => d.includes('data-kind="room"') || d.includes('data-kind="opening"'))).toEqual([])
    expect(parts(svg, 'flat')).toEqual([])
  })

  it('tints each footprint by its type, and keys the types under a site plan title', () => {
    const picture = planPicture(site)
    const svg = planToSvg(site)
    const fills = new Map(parts(svg, 'footprint').map((f) => [/data-type="([^"]+)"/.exec(f)![1], /fill="([^"]+)"/.exec(f)![1]]))
    expect(fills.size).toBe(2)
    expect(fills.get('garden')).not.toBe(fills.get('pool'))
    const band = JSON.stringify(picture.key?.nodes)
    expect(band).toContain('Garden villa')
    expect(band).toContain('Pool villa')
    expect(band).toContain('Site plan')
    expect(picture.title).toBe('Site plan, 12 flats each drawn as its footprint')
    expect(footprintsShown(site)).toBe(true)
  })

  it('draws the footprints over the walls and under the labels', () => {
    const svg = planToSvg(site)
    expect(svg.indexOf('data-part="footprints"')).toBeGreaterThan(svg.lastIndexOf('data-part="wall"'))
    expect(svg.indexOf('data-part="footprints"')).toBeLessThan(svg.indexOf('data-part="label"'))
  })

  it('draws a picture framed onto one flat room by room', () => {
    const svg = planToSvg(site, { frame: computeBounds([{ x: -2, y: -2 }, { x: 10, y: 8 }]) })
    expect(parts(svg, 'footprint')).toEqual([])
    expect(texts(svg, 'label').some((label) => label.includes('Bedroom'))).toBe(true)
  })

  it('draws flats large against the drawing room by room, unless footprints are asked for', () => {
    const block = resort(2, 9)
    expect(parts(planToSvg(block), 'footprint')).toEqual([])
    expect(footprintsShown(block)).toBe(false)
    expect(parts(planToSvg(block, { show: { footprints: true } }), 'footprint')).toHaveLength(2)
    expect(parts(planToSvg(site, { show: { footprints: false } }), 'footprint')).toEqual([])
    expect(texts(planToSvg(site, { show: { footprints: false } }), 'label').length).toBeGreaterThan(20)
  })

  it('leaves a type out of overlapping words before the name', () => {
    const tight = resort(8, 9.5)
    const svg = planToSvg(tight, { show: { footprints: true }, width: 400 })
    expect(parts(svg, 'footprint')).toHaveLength(8)
    expect(texts(svg, 'footprint-type').length).toBeLessThan(8)
  })
})

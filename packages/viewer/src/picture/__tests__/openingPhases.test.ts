import { describe, expect, it } from 'vitest'
import { refurbishment, withShed } from '@ongrid/floorplan/test-support/phases'
import { flat } from '@ongrid/floorplan/test-support/plans'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planToSvg } from '../planSvg'
import { LOOKS, LOOK_NAMES } from '../look'

/**
 * VEW-104: a new opening made through a wall that stands before the work draws the stretch it
 * takes out as to be demolished and carries a mark the key lists; a room to be demolished that no
 * room stands on after the work is named where it stood.
 */
const parts = (svg: string, part: string): string[] =>
  [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])
const attr = (tag: string, name: string): string | undefined => new RegExp(`${name}="([^"]*)"`).exec(tag)?.[1]
const ids = (svg: string, part: string): string[] => parts(svg, part).map((p) => attr(p, 'data-id')!).sort()

describe('openings by phase in the 2D picture', () => {
  for (const name of LOOK_NAMES) {
    const look = LOOKS[name]
    it(`draws the stretch taken out of an old wall dashed and marks the new opening in the ${name} look`, () => {
      const svg = planToSvg(refurbishment(), { look: name })
      // The widened bathroom door and the new living-room window are in existing walls; the
      // study's door is in the new partition, new by its wall.
      expect(ids(svg, 'opening-cut')).toEqual(['d-bath', 'win-living'])
      for (const cut of parts(svg, 'opening-cut')) {
        expect(attr(cut, 'fill')).toBe('none')
        expect(attr(cut, 'stroke')).toBe(look.phases.demolished)
        expect(attr(cut, 'stroke-dasharray')).toMatch(/^[\d.]+ [\d.]+$/)
      }
      expect(ids(svg, 'new-opening')).toEqual(['d-bath', 'win-living'])
      for (const mark of parts(svg, 'new-opening')) expect(attr(mark, 'fill')).toBe(look.phases.newOpening)
      expect(svg).toContain('New opening in an existing wall')
    })
  }

  it('puts the mark on the side a door does not swing to, off the wall', () => {
    const svg = planToSvg(refurbishment(), { look: 'working' })
    const mark = parts(svg, 'new-opening').find((p) => attr(p, 'data-id') === 'd-bath')!
    const points = [...attr(mark, 'd')!.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: -Number(m[2]) }))
    expect(points).toHaveLength(3)
    // The bathroom wall runs along x = 7.5 between the bathroom and the hall; every point of the
    // mark lies clear of its 0.1 m thickness, all on one side.
    const plan = refurbishment()
    const wall = plan.walls.find((w) => w.id === 'wb')!
    const door = plan.openings.find((o) => o.id === 'd-bath')!
    expect(wall).toBeDefined()
    expect(door).toBeDefined()
    const vertical = wall.start[0] === wall.end[0]
    const across = (p: { x: number; y: number }): number => (vertical ? p.x - wall.start[0] : p.y - wall.start[1])
    const sides = points.map((p) => Math.sign(across(p)))
    expect(new Set(sides).size).toBe(1)
    for (const p of points) expect(Math.abs(across(p))).toBeGreaterThan(wall.thickness / 2)
  })

  it('names a room to be demolished that no room stands on after the work, and no room knocked into another', () => {
    const svg = planToSvg(withShed(), { look: 'technical' })
    expect(svg).toContain('Shed, to be demolished')
    expect(svg).not.toContain('Kitchen, to be demolished')
    expect(planToSvg(refurbishment(), { look: 'technical' })).not.toContain(', to be demolished')
  })

  it('draws a plan with no phases as before', () => {
    const svg = planToSvg(parseFloorPlan(flat()), { look: 'working' })
    expect(parts(svg, 'opening-cut')).toEqual([])
    expect(parts(svg, 'new-opening')).toEqual([])
    expect(svg).not.toContain('New opening in an existing wall')
  })
})

/**
 * VEW-91: a pond on the site drawn as water: on the site plan its water, the shelf's edge and the
 * top of its bank, with its name and water level, and in a section through it its water down to
 * its bed. The site is the invented one of the site plan's tests.
 */
import { describe, expect, it } from 'vitest'
import { sitePlanFixture } from '@ongrid/floorplan/test-support/sitePlan'
import type { FloorPlan, WaterBody } from '@ongrid/floorplan/types/floorplan'
import { pictureToSvg } from '../planSvg'
import { sectionPicture } from '../section'
import { sitePlanPicture } from '../sitePlan'

const POND: WaterBody = { id: 'pond', label: 'Pond', points: [[31, 12], [38, 12], [38, 18], [31, 18]], level: -0.5, bank: 0, bottom: -2, slope: 2, shelf: { width: 1, depth: 0.3 } }

function withPond(): FloorPlan {
  const plan = sitePlanFixture()
  return { ...plan, site: { ...plan.site, water: [POND] } }
}

describe('VEW-91 a pond drawn as water', () => {
  it('draws its water, the shelf edge and the bank top on the site plan, with its name, level and key', () => {
    const svg = pictureToSvg(sitePlanPicture(withPond()))
    for (const part of ['site-water', 'water-surface', 'water-shelf', 'water-bank', 'site-water-level']) expect(svg, part).toContain(`data-part="${part}"`)
    expect(svg).toContain('>Pond')
    expect(svg).toContain('>water level -0.50 m')
    expect(svg).toContain('Water, the top of its bank dashed round it')
  })

  it('draws a site with no water as before', () => {
    expect(pictureToSvg(sitePlanPicture(sitePlanFixture()))).not.toContain('site-water')
  })

  it('draws its water down to its bed in a section through it', () => {
    const svg = pictureToSvg(sectionPicture(withPond(), { from: { x: 29, y: 15 }, to: { x: 39.5, y: 15 }, toward: 'left' }))
    expect(svg).toContain('data-part="section-water-body"')
    expect(svg).toContain('data-part="section-water-level"')
  })
})

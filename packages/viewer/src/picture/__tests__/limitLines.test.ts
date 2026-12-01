/**
 * ARE-100: the person's height limit drawn on an elevation and a section: a dashed line at the
 * level it reaches over the floors it is for, its words with it, and the frame reaching it.
 */
import { describe, expect, it } from 'vitest'
import { FloorPlanSchema, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { facadePicture } from '../facade'
import { sectionPicture } from '../section'
import { pictureToSvg } from '../planSvg'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, height: 2.7 })

/** A house 12 m by 6 m, one storey: its roof slab's top at 2.95 m. */
const HOUSE: FloorPlan = FloorPlanSchema.parse({
  version: '1',
  units: 'm',
  walls: [wall('s', [0, 0], [12, 0]), wall('e', [12, 0], [12, 6]), wall('n', [12, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
  rooms: [{ id: 'r', name: 'Living', use: 'living', boundary: ['s', 'e', 'n', 'w'] }],
  openings: [],
})

const LIMIT = { level: 9, words: 'Height limit 9.00 m from the ground at 0.00 m', floors: ['ground'] }
const CUT = { from: { x: 6, y: -2 }, to: { x: 6, y: 8 }, toward: 'east' as const }

describe('a height limit on an elevation and a section', () => {
  it('draws the limit dashed with its words on an elevation, over the floors it is for, framed to reach it', () => {
    const plain = facadePicture(HOUSE, { side: 'south' })
    const drawn = facadePicture(HOUSE, { side: 'south', limits: [LIMIT] })
    const svg = pictureToSvg(drawn)
    expect(svg).toContain('data-part="height-limit-line"')
    expect(svg).toContain('stroke-dasharray')
    expect(svg).toContain(LIMIT.words)
    expect(pictureToSvg(plain)).not.toContain('height-limit')
    // The frame reaches up past the limit, well above the house's own top.
    expect(-drawn.view.y).toBeGreaterThan(LIMIT.level)
    expect(-plain.view.y).toBeLessThan(LIMIT.level)
    // A limit for floors this drawing does not show is left out.
    expect(pictureToSvg(facadePicture(HOUSE, { side: 'south', limits: [{ ...LIMIT, floors: ['elsewhere'] }] }))).not.toContain('height-limit-line')
  })

  it('draws the limit on a section, framed to reach it', () => {
    const drawn = sectionPicture(HOUSE, CUT, { limits: [LIMIT] })
    const svg = pictureToSvg(drawn)
    expect(svg).toContain('data-part="section-height-limits"')
    expect(svg).toContain(LIMIT.words)
    expect(-drawn.view.y).toBeGreaterThan(LIMIT.level)
    expect(pictureToSvg(sectionPicture(HOUSE, CUT))).not.toContain('height-limit')
  })
})

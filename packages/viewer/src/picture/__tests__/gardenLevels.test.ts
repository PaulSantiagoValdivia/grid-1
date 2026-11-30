/**
 * ARE-90: the garden's levels drawn: a spot level and each thing's level marked on the ground
 * floor's plan, and a section through a sunken terrace naming it with its level.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { pictureToSvg, planPicture } from '../planSvg'
import { sectionPicture } from '../section'

const tagsOf = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])

function garden(): FloorPlan {
  const plan = compileRoomsText('walls outside 0.3 inside 0.1 height 2.7\nroom living "Living room" living 8 x 6 at 0.15,0.15\ndoor front in living north, 1 from west, 0.9 wide').plan as FloorPlan
  return { ...plan, site: { spotLevels: [{ at: [-6, 8], level: 0.45 }], things: [{ id: 'terrace', kind: 'paving', label: 'Terrace', points: [[0, -6], [8, -6], [8, -2], [0, -2]], level: -0.6 }] } }
}

describe('ARE-90 the garden\'s levels drawn', () => {
  it('marks the spot level and the terrace\'s level on the plan', () => {
    const svg = pictureToSvg(planPicture(garden(), { marks: { levels: true } }))
    expect(tagsOf(svg, 'spot-level').map((tag) => /data-level="([^"]+)"/.exec(tag)![1])).toEqual(['0.45', '-0.6'])
    expect(svg).toContain('>−0.600<')
  })

  it('names the terrace with its level in a section through it', () => {
    const svg = pictureToSvg(sectionPicture(garden(), { from: { x: 4, y: -10 }, to: { x: 4, y: 10 }, toward: 'left' }))
    expect(tagsOf(svg, 'section-thing')).toHaveLength(1)
    expect(svg).toContain('>Terrace −0.600<')
  })
})

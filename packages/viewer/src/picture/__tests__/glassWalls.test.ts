/** WRT-104: a glazed wall is drawn in plan as glass, filled as a window's opening is, with its glass line. */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planToSvg } from '../planSvg'

const written = compileRoomsText([
  'walls outside 0.3 inside 0.1 height 4',
  'room lounge "Lounge" - 40 x 12 at 0,0',
  'wall lounge north curve radius 45 glazed',
  'window w1 in lounge south, centred, 2 wide',
].join('\n'))

function paths(svg: string, part: string): string[] {
  return [...svg.matchAll(/<path [^>]+>/g)].map(([tag]) => tag).filter((tag) => tag.includes(`data-part="${part}"`))
}

const attr = (tag: string, name: string): string | undefined => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1]

describe('glass walls in plans (WRT-104)', () => {
  it.each(['working', 'technical'] as const)('draws the curved glass wall as glass in the %s look', (look) => {
    expect(written.problems).toEqual([])
    const svg = planToSvg(parseFloorPlan(written.plan), { look })
    const walls = paths(svg, 'wall')
    const glazed = walls.filter((tag) => attr(tag, 'data-glazed') === 'true')
    expect(glazed).toHaveLength(1)
    const solid = walls.find((tag) => attr(tag, 'data-glazed') === undefined)!
    expect(attr(glazed[0]!, 'fill')).not.toBe(attr(solid, 'fill'))
    const lines = paths(svg, 'wall-glass')
    expect(lines).toHaveLength(1)
    // One run along the curve, piece by piece.
    expect((attr(lines[0]!, 'd') ?? '').split('L').length).toBeGreaterThan(2)
  })
})

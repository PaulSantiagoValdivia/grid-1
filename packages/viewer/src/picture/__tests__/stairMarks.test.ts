import { describe, expect, it } from 'vitest'
import { stairHouse } from '@ongrid/floorplan/test-support/plans'
import { planToSvg } from '../planSvg'

/** VEW-98: UP and DN with the risers, and the guard along the opening upstairs, in the 2D picture. */
const parts = (svg: string, part: string): string[] =>
  [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>(?:[^<]*</text>)?`, 'g'))].map((m) => m[0])

describe('a stair marked UP and DN', () => {
  it('says UP and its risers on its lower floor and draws no guard', () => {
    const svg = planToSvg(stairHouse(), { floor: 'ground' })
    const word = parts(svg, 'stair-word')
    expect(word).toHaveLength(1)
    expect(word[0]).toMatch(/>UP 14</)
    expect(parts(svg, 'stair-guard')).toEqual([])
  })

  it('says DN and its risers upstairs and draws the guard of its opening', () => {
    const svg = planToSvg(stairHouse(), { floor: 'first' })
    expect(parts(svg, 'stair-word')[0]).toMatch(/>DN 14</)
    expect(parts(svg, 'stair-guard')).toHaveLength(3)
  })
})

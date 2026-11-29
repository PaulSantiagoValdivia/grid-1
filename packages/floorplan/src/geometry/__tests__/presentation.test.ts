/**
 * VEW-93: what the presentation look of a 3D still asks of the core: a roofed porch on posts, the
 * soft shadow on the ground from the still's light, and paving open over the pool inside it.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../../rooms'
import { parseFloorPlan } from '../../types/floorplan'
import { flat } from '../../test-support/plans'
import type { FloorPlan } from '../plan'
import { porchWalls, withPorchPosts } from '../porchPosts'
import { groundShadow, softGroundShadow } from '../stillShadow'
import { siteScene } from '../siteScene'
import { buildScene } from '../scene3d'
import { multiArea } from '../polygons'
import { limit } from '../tolerances'

function written(lines: readonly string[]): FloorPlan {
  const result = compileRoomsText(lines.join('\n'))
  expect(result.plan, JSON.stringify(result.problems)).not.toBeNull()
  return parseFloorPlan(result.plan)
}

/** A house with a lanai along its south side, walled on its open sides, one wall down the house's west side and the lanai's. */
const VILLA = [
  'walls outside 0.3 inside 0.1 height 2.8',
  'room living "Living room" living 7.0 x 5.0 at 0,0',
  'room kitchen "Kitchen" kitchen 4.0 x 5.0 east of living',
  'room lanai "Lanai" - 6.0 x 3.5 south of living outdoor porch edge wall',
  'door front in kitchen east, centred, 0.9 wide, opens in',
  'door d-lanai between living and lanai, centred, 2.4 wide, sliding',
]

describe('a roofed porch on posts', () => {
  const plan = written(VILLA)

  it('draws its own edges as dividing lines with posts, and opens the house wall down its side', () => {
    const posted = withPorchPosts(plan)
    const own = plan.rooms.find((r) => r.id === 'lanai')!.boundary
    const walled = own.filter((id) => !posted.walls.find((w) => w.id === id)!.virtual)
    // The wall between the lanai and the house stays; the side the house shares is opened.
    expect(walled.length).toBe(2)
    const gaps = posted.openings.filter((o) => o.id.startsWith('post:'))
    expect(gaps.length).toBe(1)
    expect(gaps[0]!.sill).toBe(0)
    expect(walled).toContain(gaps[0]!.wall)
    const posts = (posted.columns ?? []).filter((c) => c.id.startsWith('post:'))
    expect(posts.length).toBeGreaterThanOrEqual(4)
    for (const post of posts) {
      expect(post.width).toBe(limit('porchPostSize'))
      // On the lanai's outline, never back at the house: the house wall carries the roof there.
      expect(post.at[1]).toBeLessThan(-0.5)
    }
    // The posts stand no farther apart than the spacing along the 6 m front.
    const front = posts.filter((p) => p.at[1] < -3.5).map((p) => p.at[0]).sort((a, b) => a - b)
    for (let i = 1; i < front.length; i++) expect(front[i]! - front[i - 1]!).toBeLessThanOrEqual(limit('porchPostSpacing') + 1e-9)
    expect(porchWalls(plan).size).toBe(3)
  })

  it('raises the posts and the opened wall in the scene, and never changes the plan given', () => {
    const before = JSON.stringify(plan)
    const scene = buildScene(withPorchPosts(plan))
    expect(JSON.stringify(plan)).toBe(before)
    expect((scene.columns ?? []).filter((c) => c.id.startsWith('post:')).length).toBeGreaterThanOrEqual(4)
    // A post stands in the opened stretch by design: a note for a drawing check, never a part left out.
    expect(scene.issues.filter((i) => i.severity === 'error' && JSON.stringify(i).includes('post:'))).toEqual([])
    // Every wall that stood still stands: only the lanai's own edges turned into dividing lines.
    expect(scene.walls.length).toBe(buildScene(plan).walls.length - 2)
  })

  it('leaves a plan with no roofed outdoor space as it is', () => {
    const open = written([...VILLA.slice(0, 3), 'room lanai "Terrace" - 6.0 x 3.5 south of living outdoor terrace unroofed edge wall'])
    expect(withPorchPosts(open)).toBe(open)
    const plain = flat()
    expect(withPorchPosts(plain)).toBe(plain)
  })
})

describe('the shadow on the ground', () => {
  const plan = flat()

  it('falls away from the light, and from a light too low falls nowhere', () => {
    const fromEast = groundShadow(plan, { toward: { x: 1, y: 0 }, elevation: 45 })
    expect(multiArea(fromEast)).toBeGreaterThan(0)
    const xs = fromEast.flat(2).map(([x]) => x)
    const walls = plan.walls.flatMap((w) => [w.start[0], w.end[0]])
    expect(Math.min(...xs)).toBeLessThan(Math.min(...walls) - 1)
    expect(Math.max(...xs)).toBeLessThanOrEqual(Math.max(...walls) + 0.5)
    expect(groundShadow(plan, { toward: { x: 1, y: 0 }, elevation: -5 })).toEqual([])
  })

  it('is laid nine times, the light turned a little each way, for a soft edge', () => {
    const layers = softGroundShadow(plan, { toward: { x: 1, y: 1 }, elevation: 40 })
    expect(layers.length).toBe(9)
    expect(layers[0]).toEqual(groundShadow(plan, { toward: { x: 1, y: 1 }, elevation: 40 }))
    expect(new Set(layers.map((l) => multiArea(l).toFixed(3))).size).toBeGreaterThan(1)
  })
})

describe('paving round a pool', () => {
  it('is open over the pool inside it, and paving with no water in it is kept as stated', () => {
    const plan: FloorPlan = {
      ...flat(),
      site: {
        things: [
          { id: 'deck', kind: 'paving', points: [[0, -12], [10, -12], [10, -4], [0, -4]] },
          { id: 'pool', kind: 'pool', points: [[2, -10], [8, -10], [8, -6], [2, -6]] },
          { id: 'path', kind: 'paving', points: [[20, -4], [24, -4], [24, 0], [20, 0]] },
        ],
      },
    }
    const blocks = siteScene(plan).blocks
    const deck = blocks.filter((b) => b.id === 'deck')
    expect(deck.length).toBe(1)
    expect(deck[0]!.holes?.length).toBe(1)
    const hole = deck[0]!.holes![0]!
    expect(Math.min(...hole.map((p) => p.x))).toBeCloseTo(2)
    expect(Math.max(...hole.map((p) => p.y))).toBeCloseTo(-6)
    const path = blocks.find((b) => b.id === 'path')!
    expect(path.holes).toBeUndefined()
    expect(path.outline).toEqual([{ x: 20, y: -4 }, { x: 24, y: -4 }, { x: 24, y: 0 }, { x: 20, y: 0 }])
  })
})

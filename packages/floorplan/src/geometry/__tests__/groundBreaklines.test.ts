/**
 * LVL-30: the ground as one surface from spot levels, breaklines and level pads: the triangles
 * follow every breakline and pad edge, a pad is flat at its level, and the sections, the 3D ground
 * and the ground-floor rule read the one surface.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../../rooms/compile'
import type { FloorPlan } from '../plan'
import { groundSurface } from '../groundSurface'
import { profileAt, spotGround, type GroundFacet } from '../groundSpots'
import { groundLevel, openingsBelowGround } from '../ground'
import { planSection, sectionGroundAt } from '../section'
import { sceneGround } from '../groundPlane'
import { pointInPolygon } from '../innerPoint'
import { SiteSchema } from '../../types/floorplan'
import type { Vec2 } from '../vec2'

const plan = (text: string): FloorPlan => {
  const result = compileRoomsText(text)
  if (result.plan === undefined || result.plan === null) throw new Error(JSON.stringify(result.problems ?? result))
  return result.plan as FloorPlan
}

const HOUSE = `plan "Hillside house"
walls outside 0.3 inside 0.1 height 2.7
windows sill 0.9 height 1.3
room living "Living room" living 8 x 6 at 0.15,0.15
window view in living south, 3 from west, 1.2 wide
door front in living north, 1 from west, 0.9 wide
`

/** A slope rising 4 m from south (y -10) to north (y 16), as spot levels at its corners. */
const HILL: NonNullable<FloorPlan['site']>['spotLevels'] = [
  { at: [-10, -10], level: -3 },
  { at: [18, -10], level: -3 },
  { at: [18, 16], level: 1 },
  { at: [-10, 16], level: 1 }
]

/** The facet a point lies in, and its level there. */
function facetLevel(facets: readonly GroundFacet[], p: Vec2): number | null {
  const facet = facets.find((f) => pointInPolygon(p, f.outline))
  return facet === undefined ? null : facet.plane.c + facet.plane.gx * p.x + facet.plane.gy * p.y
}

describe('a breakline in the ground', () => {
  // A rhombus whose short diagonal Delaunay takes; the breakline runs along the long one.
  const corners = [
    { at: { x: 0, y: 0 }, level: 0 },
    { at: { x: 10, y: 0 }, level: 0 },
    { at: { x: 5, y: 2 }, level: -2 },
    { at: { x: 5, y: -2 }, level: -2 }
  ]
  const line = [corners[0]!, corners[1]!]

  it('is an edge of the triangles: the ground runs straight along it through its levels', () => {
    expect(spotGround(corners).at({ x: 5, y: 0 })).toBeCloseTo(-2, 9)
    const ground = spotGround(corners, [line])
    expect(ground.at({ x: 5, y: 0 })).toBeCloseTo(0, 9)
    expect(ground.at({ x: 2.5, y: 0 })).toBeCloseTo(0, 9)
    expect(ground.at({ x: 5, y: 1 })).toBeCloseTo(-1, 9)
  })

  it('reads a level at each of its points and straight between them', () => {
    const ground = spotGround([{ at: { x: 0, y: 5 }, level: 2 }, { at: { x: 0, y: -5 }, level: -4 }], [[{ at: { x: -5, y: 0 }, level: 0 }, { at: { x: 0, y: 0 }, level: -1 }, { at: { x: 5, y: 0 }, level: 0 }]])
    expect(ground.at({ x: -2.5, y: 0 })).toBeCloseTo(-0.5, 9)
    expect(ground.at({ x: 0, y: 0 })).toBeCloseTo(-1, 9)
    expect(ground.at({ x: 2.5, y: 0 })).toBeCloseTo(-0.5, 9)
  })

  it('puts a corner in a profile across it', () => {
    const profile = spotGround(corners, [line]).along({ x: 5, y: -2 }, { x: 5, y: 2 })
    expect(profile.map(([x, z]) => [Number(x.toFixed(6)), Number(z.toFixed(6))])).toEqual([[0, -2], [2, 0], [4, -2]])
    expect(profileAt(profile, 1)).toBeCloseTo(-1, 9)
  })

  it('gives planar pieces that cover the plan and agree with the ground everywhere', () => {
    const ground = spotGround(corners, [line])
    const facets = ground.facets(100)
    for (let x = -30.13; x <= 40; x += 3.71) {
      for (let y = -30.07; y <= 30; y += 4.13) {
        const level = facetLevel(facets, { x, y })
        expect(level, `${x},${y}`).not.toBeNull()
        expect(level!).toBeCloseTo(ground.at({ x, y }), 6)
      }
    }
  })

  it('gives planar pieces for a line of levels alone, and for one level', () => {
    const along = spotGround([{ at: { x: 0, y: 0 }, level: 0 }, { at: { x: 10, y: 0 }, level: -2 }])
    for (const p of [{ x: -4, y: 3 }, { x: 5, y: -7 }, { x: 14, y: 2 }]) expect(facetLevel(along.facets(50), p)!).toBeCloseTo(along.at(p), 9)
    expect(facetLevel(spotGround([{ at: { x: 1, y: 1 }, level: -0.4 }]).facets(20), { x: 9, y: -9 })).toBeCloseTo(-0.4, 9)
  })
})

describe('a level pad', () => {
  const site: NonNullable<FloorPlan['site']> = {
    spotLevels: [{ at: [0, 0], level: -4 }, { at: [20, 0], level: -4 }, { at: [20, 20], level: 0 }, { at: [0, 20], level: 0 }, { at: [10, 10], level: -2 }],
    pads: [{ points: [[6, 6], [14, 6], [14, 14], [6, 14]], level: -1 }]
  }
  const surface = groundSurface({ walls: [], openings: [], rooms: [], site } as unknown as FloorPlan)!

  it('is flat at its level inside, and the ground falls or rises from its edge to the levels round it', () => {
    for (const p of [{ x: 10, y: 10 }, { x: 7, y: 13 }, { x: 13.9, y: 6.1 }]) expect(surface.at(p)).toBeCloseTo(-1, 9)
    expect(surface.at({ x: 10, y: 3 })).toBeLessThan(-1)
    expect(surface.at({ x: 10, y: 17 })).toBeGreaterThan(-1)
  })

  it('says how far it is off a level stated inside it', () => {
    expect(surface.offBy).toBeCloseTo(1, 9)
    expect(surface.worst?.from).toEqual({ kind: 'spot', spot: 5 })
    expect(surface.controls.filter((c) => c.from.kind === 'pad')).toHaveLength(4)
  })
})

describe('the site schema', () => {
  it('takes breaklines and pads, and refuses crossing lines, a fall beside them and a pad with no area', () => {
    expect(SiteSchema.safeParse({ breaklines: [{ points: [[0, 0, 0], [10, 0, -1]], label: 'top of bank' }], pads: [{ points: [[0, 2], [4, 2], [4, 6]], level: 0 }] }).success).toBe(true)
    expect(SiteSchema.safeParse({ breaklines: [{ points: [[0, 0, 0], [10, 0, -1]] }, { points: [[5, -5, 0], [5, 5, 0]] }] }).success).toBe(false)
    expect(SiteSchema.safeParse({ breaklines: [{ points: [[0, 0, 0], [10, 0, -1]] }], pads: [{ points: [[4, -2], [6, -2], [6, 2], [4, 2]], level: 0 }] }).success).toBe(false)
    expect(SiteSchema.safeParse({ breaklines: [{ points: [[0, 0, 0], [10, 0, 0]] }, { points: [[10, 0, 0], [10, 5, 0]] }] }).success).toBe(true)
    expect(SiteSchema.safeParse({ pads: [{ points: [[0, 0], [4, 0], [4, 4]], level: 0 }], fall: { slope: 10, toward: 'south' } }).success).toBe(false)
    expect(SiteSchema.safeParse({ pads: [{ points: [[0, 0], [4, 0], [8, 0]], level: 0 }] }).success).toBe(false)
    expect(SiteSchema.safeParse({ breaklines: [{ points: [[0, 0, 0]] }] }).success).toBe(false)
  })
})

describe('a house on its pad on a hillside', () => {
  const base = plan(HOUSE)
  const onHill = { ...base, site: { spotLevels: HILL } }
  const onPad = { ...base, site: { spotLevels: HILL, pads: [{ points: [[-1, -1], [9.3, -1], [9.3, 7.3], [-1, 7.3]] as [number, number][], level: -0.15, label: 'house pad' }] } }

  it('stands on the ground on its pad, where the bare hill would bury its north side', () => {
    const bare = groundLevel(onHill)
    const floor = bare.groundFloors[0]!.id
    expect(bare.under.get(floor)!.high - bare.under.get(floor)!.low).toBeGreaterThan(0.5)
    const padded = groundLevel(onPad)
    expect(padded.under.get(floor)!.low).toBeCloseTo(-0.15, 9)
    expect(padded.under.get(floor)!.high).toBeCloseTo(-0.15, 9)
    expect(padded.groundFloors.map((f) => f.id)).toEqual([floor])
    expect(openingsBelowGround(onPad)).toEqual([])
  })

  it('draws a section through it with the pad flat and the hill rising and falling from its edges', () => {
    const section = planSection(onPad, { from: { x: 4, y: -10 }, to: { x: 4, y: 16 }, toward: 'right' })
    const g = section.ground
    expect(g.profile).toBeDefined()
    const yAt = (y: number): number => (section.start.y === -10 ? y + 10 : 16 - y)
    for (const y of [-0.5, 3, 7]) expect(sectionGroundAt(g, yAt(y))).toBeCloseTo(-0.15, 6)
    expect(sectionGroundAt(g, yAt(-8))).toBeLessThan(-2)
    expect(sectionGroundAt(g, yAt(14))).toBeGreaterThan(0.5)
  })

  it('gives the 3D ground as planar pieces, each lifted to the ground as it lies', () => {
    const ground = sceneGround(onPad, 6)
    expect(ground.facets).toBeDefined()
    expect(ground.facets!.length).toBeGreaterThan(3)
    const surface = groundSurface(onPad)!
    for (const facet of ground.facets!) {
      for (const [x, y] of facet.pieces.flat(2)) {
        expect(ground.level + facet.tilt.at + facet.tilt.x * x + facet.tilt.y * y).toBeCloseTo(surface.at({ x, y }), 4)
      }
    }
    // One even slope has no facets: the one tilted sheet, as before.
    expect(sceneGround({ ...base, site: { groundSides: { north: 1, south: -3 } } }, 6).facets).toBeUndefined()
  })
})

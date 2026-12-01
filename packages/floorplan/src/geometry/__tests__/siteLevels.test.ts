/**
 * ARE-90: the garden's levels. A site thing that states its level is part of the ground; steps
 * and a ramp join two outdoor levels, the steps' risers worked out as a stair's are; a retaining
 * wall steps the ground down across it; a pool is a hollow in the section; the plan marks each
 * level; and a plan that states none of it reads as before.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../../rooms/compile'
import type { FloorPlan } from '../plan'
import { groundSurface } from '../groundSurface'
import { planSection, sectionGroundAt } from '../section'
import { outdoorRisers, outdoorSteps, poolHollows, retainingWalls, thingGround } from '../siteLevels'
import { drawingMarks } from '../drawingMarks'
import { buildFloorPlan } from '../floorplan'
import { SiteThingSchema } from '../../types/floorplan'

const HOUSE = `plan "Garden house"
walls outside 0.3 inside 0.1 height 2.7
room living "Living room" living 8 x 6 at 0.15,0.15
door front in living north, 1 from west, 0.9 wide
`

const house = (): FloorPlan => {
  const result = compileRoomsText(HOUSE)
  if (result.plan === undefined || result.plan === null) throw new Error(JSON.stringify(result.problems ?? result))
  return result.plan as FloorPlan
}

type Thing = NonNullable<NonNullable<FloorPlan['site']>['things']>[number]
const withThings = (things: Thing[], site: Partial<NonNullable<FloorPlan['site']>> = {}): FloorPlan => ({ ...house(), site: { ...site, things } })

/** A terrace south of the house, sunk 0.6 m. */
const TERRACE: Thing = { id: 'terrace', kind: 'paving', points: [[0, -6], [8, -6], [8, -2], [0, -2]], level: -0.6, label: 'Terrace' }

describe('a site thing with a level', () => {
  it('is flat at its level, a pad in the ground, while the house stands on the site\'s ground', () => {
    const plan = withThings([TERRACE])
    expect(thingGround(plan.site).parts).toHaveLength(1)
    const surface = groundSurface(plan)!
    expect(surface.at({ x: 4, y: -4 })).toBeCloseTo(-0.6, 6)
    expect(surface.at({ x: 2, y: -3 })).toBeCloseTo(-0.6, 6)
    expect(surface.at({ x: 8.45, y: 6.45 })).toBeCloseTo(0, 6)
  })

  it('is drawn in the section at its level, and named there with it', () => {
    const section = planSection(withThings([TERRACE]), { from: { x: 4, y: -10 }, to: { x: 4, y: 10 }, toward: 'left' })
    const along = (y: number): number => y + 10
    expect(sectionGroundAt(section.ground, along(-4))).toBeCloseTo(-0.6, 6)
    expect(section.things).toEqual([{ id: 'terrace', kind: 'paving', label: 'Terrace', from: along(-6), to: along(-2), level: -0.6, stated: true }])
  })

  it('is marked on the ground floor\'s plan, with every spot level', () => {
    const plan = withThings([TERRACE, { id: 'oak', kind: 'tree', at: [12, 2], level: 0.35 }], { spotLevels: [{ at: [-8, 8], level: 0.5 }] })
    const drawing = buildFloorPlan(plan)
    const marks = drawingMarks(plan, plan.floors?.[0]?.id ?? 'ground', drawing, drawing.bounds, { levels: true })
    expect(marks.spots).toEqual([
      { at: { x: -8, y: 8 }, level: 0.5, thing: null },
      { at: { x: 4, y: -4 }, level: -0.6, thing: 'terrace' },
      { at: { x: 12, y: 2 }, level: 0.35, thing: 'oak' }
    ])
  })

  it('is left out of the ground when a line of it crosses a breakline the site states, and named', () => {
    const plan = withThings([{ id: 'kerb', kind: 'kerb', points: [[-4, -8], [-4, 4]], level: 0.1 }], { breaklines: [{ points: [[-8, -2, 0], [0, -2, 0]] }] })
    expect(thingGround(plan.site)).toEqual({ parts: [], setAside: ['kerb'] })
  })

  it('adds nothing to a plan that states no level: it has no surface', () => {
    expect(groundSurface(withThings([{ ...TERRACE, level: undefined } as Thing]))).toBeNull()
    expect(groundSurface(house())).toBeNull()
  })
})

describe('a retaining wall with the ground either side', () => {
  const wall: Thing = { id: 'rw', kind: 'retaining-wall', points: [[-5, -8], [13, -8]], sides: { left: 0.4, right: -0.6 }, label: 'Bank wall' }

  it('steps the ground down across its thickness, each face at its side\'s level', () => {
    const surface = groundSurface(withThings([wall]))!
    expect(surface.at({ x: 4, y: -7.875 })).toBeCloseTo(0.4, 6)
    expect(surface.at({ x: 4, y: -8.125 })).toBeCloseTo(-0.6, 6)
  })

  it('holds back the difference between its sides', () => {
    expect(retainingWalls(withThings([wall]).site)).toEqual([{ id: 'rw', label: 'Bank wall', left: 0.4, right: -0.6, held: 1, high: 'left', length: 18 }])
  })
})

describe('outdoor steps and a ramp between two levels', () => {
  it('climbs in risers worked out as a stair\'s are', () => {
    // 1.2 m over 2.4 m: eight risers of 0.15 m bring twice the riser and the going nearest a stride.
    expect(outdoorRisers(1.2, 2.4)).toBe(8)
    const [steps] = outdoorSteps(withThings([{ id: 'st', kind: 'steps', points: [[9, 0], [9, 2.4]], width: 1.2, levels: [-1.2, 0] }]).site)
    expect(steps).toMatchObject({ kind: 'steps', low: -1.2, high: 0, risers: 8, risersStated: false })
    expect(steps!.rise).toBeCloseTo(1.2, 9)
    expect(steps!.riser).toBeCloseTo(0.15, 9)
    expect(steps!.going).toBeCloseTo(2.4 / 7, 9)
  })

  it('keeps the risers the plan states', () => {
    const [steps] = outdoorSteps(withThings([{ id: 'st', kind: 'steps', points: [[9, 0], [10, 0], [10, 2], [9, 2]], levels: [0, 0.6], risers: 4 }]).site)
    expect(steps).toMatchObject({ risers: 4, risersStated: true, run: 2 })
    expect(steps!.riser).toBeCloseTo(0.15, 9)
  })

  it('gives a path between two levels its slope, as a ramp', () => {
    const [ramp] = outdoorSteps(withThings([{ id: 'r', kind: 'path', points: [[9, -10], [9, 0]], width: 1.5, levels: [-0.5, 0] }]).site)
    expect(ramp).toMatchObject({ kind: 'ramp', risers: null, run: 10 })
    expect(ramp!.slope).toBeCloseTo(5, 9)
  })

  it('lays the ground along the ramp from one level to the other', () => {
    const surface = groundSurface(withThings([{ id: 'r', kind: 'path', points: [[12, -10], [12, 0]], width: 1.5, levels: [-0.5, 0] }]))!
    expect(surface.at({ x: 12.75, y: -5 })).toBeCloseTo(-0.25, 6)
  })
})

describe('a pool', () => {
  const pool: Thing = { id: 'pool', kind: 'pool', points: [[0, -12], [8, -12], [8, -8], [0, -8]], level: -0.1, depth: 1.5 }

  it('is a hollow under its level, its depth deep', () => {
    expect(poolHollows(withThings([pool]).site, () => 0)).toEqual([{ id: 'pool', points: [[0, -12], [8, -12], [8, -8], [0, -8]], level: -0.1, bottom: -1.6 }])
  })

  it('is drawn in the section as water over its bed', () => {
    const section = planSection(withThings([pool]), { from: { x: 4, y: -14 }, to: { x: 4, y: 10 }, toward: 'left' })
    const water = section.water!.find((w) => w.id === 'pool')!
    expect(water.level).toBeCloseTo(-0.1, 9)
    expect(Math.min(...water.bed.map(([, y]) => y))).toBeCloseTo(-1.6, 9)
    expect(water.x0).toBeCloseTo(2, 6)
    expect(water.x1).toBeCloseTo(6, 6)
  })

  it('with no level stands at the ground', () => {
    expect(poolHollows(withThings([{ ...pool, level: undefined, depth: undefined } as Thing]).site, () => 0.2)[0]).toMatchObject({ level: 0.2 })
  })
})

describe('the schema of a thing\'s levels', () => {
  const refused = (thing: Record<string, unknown>): string[] => {
    const read = SiteThingSchema.safeParse(thing)
    return read.success ? [] : read.error.issues.map((i) => `${i.path.join('.')} ${i.message}`)
  }

  it('takes steps by their walking line, with a width', () => {
    expect(refused({ id: 's', kind: 'steps', points: [[0, 0], [0, 2]], width: 1.2, levels: [0, 0.6] })).toEqual([])
    expect(refused({ id: 's', kind: 'steps', points: [[0, 0], [0, 2]] })).toEqual(['points a steps needs points, three or more, round its edge'])
  })

  it('refuses a field on a kind it is not for, and a level beside levels', () => {
    expect(refused({ id: 'f', kind: 'fence', points: [[0, 0], [2, 0]], sides: { left: 0, right: 1 } })).toEqual(['sides is for retaining-wall only, not a fence'])
    expect(refused({ id: 'l', kind: 'lawn', points: [[0, 0], [2, 0], [2, 2]], depth: 1 })).toEqual(['depth is for pool only, not a lawn'])
    expect(refused({ id: 'p', kind: 'path', points: [[0, 0], [2, 0]], width: 1, level: 0, levels: [0, 1] })).toEqual(['level is stated with levels: give one level, or the two it joins'])
  })
})

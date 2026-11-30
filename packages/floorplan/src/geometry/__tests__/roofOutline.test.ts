/**
 * LVL-36: a roof follows the walls it stands on. A round pavilion's hip is laid and rises from its
 * curve; an oval's frame holds its bulges; a hip over an L or a T closes, with its eaves on every
 * outside wall and a valley at each inside corner; a rectangle reads as before; and a stated roof
 * that is not drawn is named by the check.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { compileRoomsText } from '../../rooms/compile'
import { planEnvelope } from '../envelope'
import { floorRoofShape, roofHeightAt, wallTopProfile, type RoofShapeOverFloor } from '../roofs'
import { eavesRing, isConvexRing, roofWings } from '../roofOutline'
import { validatePlan } from '../validate'

const WALLS = 'walls outside 0.3 inside 0.1 height 3'

function written(...lines: string[]): FloorPlan {
  const result = compileRoomsText([WALLS, ...lines].join('\n'))
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

const shapeOf = (plan: FloorPlan): RoofShapeOverFloor => {
  const shape = floorRoofShape(plan, plan.floors![0]!.id)
  expect(shape).not.toBeNull()
  return shape!
}

const roofOf = (plan: FloorPlan) => {
  const roof = planEnvelope(plan).floors[0]!.roof
  expect(roof).not.toBeNull()
  return roof!
}

const codes = (plan: FloorPlan): string[] => validatePlan(plan).issues.map((issue) => issue.code)

/** The facets' areas on plan add up to the roof's: they cover it once, with no gap and no overlap. */
const facetsCover = (plan: FloorPlan): void => {
  const roof = roofOf(plan)
  expect(roof.facets.reduce((sum, facet) => sum + facet.area, 0)).toBeCloseTo(roof.area, 4)
}

describe('a round pavilion', () => {
  const plan = written('room pav "Pavilion" - circle 12 at 20,6', 'roof hip pitch 30 eaves 3')

  it('has its hip laid, rising from the curve to a point over the middle', () => {
    const shape = shapeOf(plan)
    expect(shape.roof.shape).toBe('hip')
    // One plane per straight piece the curve is traced by, not the four sides of a rectangle.
    expect(shape.planes.length).toBeGreaterThan(8)
    const radius = 6 + 0.15
    expect(shape.top).toBeCloseTo(3 + Math.tan(Math.PI / 6) * radius, 2)
    expect(roofHeightAt(shape, { x: 20, y: 6 })).toBeCloseTo(shape.top, 6)
    // On the wall's line, at the eaves, all round.
    for (const angle of [0, 1, 2, 3, 4, 5]) {
      expect(roofHeightAt(shape, { x: 20 + radius * Math.cos(angle), y: 6 + radius * Math.sin(angle) })).toBeCloseTo(3, 2)
    }
    const roof = roofOf(plan)
    expect(roof.shape).toBe('hip')
    expect(roof.slopeArea).toBeCloseTo(roof.area / Math.cos(Math.PI / 6), 1)
    facetsCover(plan)
    expect(codes(plan)).not.toContain('floor/roof-not-drawn')
  })
})

describe('an oval', () => {
  it('frames its roof on its curves, bulges and all', () => {
    const plan = written('room pav "Pavilion" - oval 16 x 10 at 0,0', 'roof hip pitch 30 eaves 3')
    const shape = shapeOf(plan)
    expect(shape.frame.eastEdge - shape.frame.west).toBeGreaterThan(16)
    expect(shape.frame.northEdge - shape.frame.south).toBeGreaterThan(10)
    expect(roofHeightAt(shape, { x: 0, y: 0 })).toBeCloseTo(shape.top, 6)
    expect(roofHeightAt(shape, { x: shape.frame.eastEdge, y: 0 })).toBeCloseTo(3, 2)
    expect(roofHeightAt(shape, { x: 0, y: shape.frame.northEdge })).toBeCloseTo(3, 2)
    facetsCover(plan)
  })
})

describe('a hip over an L', () => {
  const plan = written('room a "A" living 10 x 4 at 0,0', 'room b "B" bedroom 4 x 6 at 0,4 open a', 'roof hip pitch 45 eaves 3')

  it('closes: two wings, its eaves on every outside wall and a valley at the inside corner', () => {
    const shape = shapeOf(plan)
    expect(shape.wings).toHaveLength(2)
    // The wings are 4.3 m wide on the walls' lines, so each ridge is 2.15 m over the eaves.
    expect(shape.top).toBeCloseTo(3 + 2.15, 6)
    for (const corner of shape.eavesRings[0]!) expect(roofHeightAt(shape, corner)).toBeCloseTo(3, 6)
    // The inside corner is at (4.15, 4.15): a metre in along the valley the roof has risen a metre.
    expect(roofHeightAt(shape, { x: 3.15, y: 3.15 })).toBeCloseTo(4, 6)
    // Along each wing's ridge.
    expect(roofHeightAt(shape, { x: 7, y: 2 })).toBeCloseTo(5.15, 6)
    expect(roofHeightAt(shape, { x: 2, y: 7 })).toBeCloseTo(5.15, 6)
    // No outside wall is cut or raised: the roof meets each at its eaves.
    for (const wall of plan.walls.filter((w) => w.kind === 'exterior')) expect(wallTopProfile(plan, wall)).toBeNull()
    const roof = roofOf(plan)
    expect(roof.slopeArea).toBeCloseTo(roof.area * Math.SQRT2, 4)
    facetsCover(plan)
    expect(codes(plan)).toEqual([])
  })

  it('crosses two gables where a gable is stated, each with its gable ends on the outside walls', () => {
    const gabled = written('room a "A" living 10 x 4 at 0,0', 'room b "B" bedroom 4 x 6 at 0,4 open a', 'roof gable pitch 45 eaves 3')
    const shape = shapeOf(gabled)
    expect(shape.wings).toHaveLength(2)
    expect(roofHeightAt(shape, { x: 7, y: 2 })).toBeCloseTo(5.15, 6)
    expect(roofHeightAt(shape, { x: 2, y: 7 })).toBeCloseTo(5.15, 6)
    // The long wing's far end is a gable end, and the inside corner's walls stay at the eaves.
    const east = gabled.walls.find((w) => w.kind === 'exterior' && w.start[0] === 10.15 && w.end[0] === 10.15)!
    expect(Math.max(...wallTopProfile(gabled, east)!.map((p) => p.z))).toBeCloseTo(5.15, 6)
    const inside = gabled.walls.filter((w) => w.kind === 'exterior' && (w.start[0] === 4.15 || w.start[1] === 4.15) && (w.end[0] === 4.15 || w.end[1] === 4.15))
    expect(inside).toHaveLength(2)
    for (const wall of inside) expect(wallTopProfile(gabled, wall)).toBeNull()
    facetsCover(gabled)
  })
})

describe('a hip over a T', () => {
  it('closes with a valley at both inside corners', () => {
    const plan = written('room bar "Bar" living 12 x 4 at 0,6', 'room stem "Stem" living 4 x 6 at 4,0 open bar', 'roof hip pitch 45 eaves 3')
    const shape = shapeOf(plan)
    expect(shape.wings).toHaveLength(2)
    for (const corner of shape.eavesRings[0]!) expect(roofHeightAt(shape, corner)).toBeCloseTo(3, 6)
    for (const wall of plan.walls.filter((w) => w.kind === 'exterior')) expect(wallTopProfile(plan, wall)).toBeNull()
    facetsCover(plan)
  })
})

describe('a rectangle', () => {
  it('reads as before: four planes from the rectangle, no wings', () => {
    const plan = written('room a "A" living 10 x 4 at 0,0', 'roof hip pitch 45 eaves 3')
    const shape = shapeOf(plan)
    expect(shape.wings).toEqual([])
    expect(shape.planes).toHaveLength(4)
    expect(shape.top).toBeCloseTo(5.15, 6)
  })
})

describe('the eaves line', () => {
  it('is one ring of the lines joined end to end, or none', () => {
    const square = (x: number): { start: [number, number]; end: [number, number] }[] => [
      { start: [x, 0], end: [x + 4, 0] },
      { start: [x + 4, 0], end: [x + 4, 4] },
      { start: [x + 4, 4], end: [x, 4] },
      { start: [x, 4], end: [x, 0] }
    ]
    expect(eavesRing(square(0))).toHaveLength(4)
    expect(isConvexRing(eavesRing(square(0))!)).toBe(true)
    // Two blocks apart, or a wall standing off a corner, make no one ring.
    expect(eavesRing([...square(0), ...square(10)])).toBeNull()
    expect(eavesRing([...square(0), { start: [4, 4], end: [8, 8] }])).toBeNull()
  })

  it('gives an L its two largest rectangles', () => {
    const ring = eavesRing([
      { start: [0, 0], end: [10, 0] },
      { start: [10, 0], end: [10, 4] },
      { start: [10, 4], end: [4, 4] },
      { start: [4, 4], end: [4, 10] },
      { start: [4, 10], end: [0, 10] },
      { start: [0, 10], end: [0, 0] }
    ])!
    expect(isConvexRing(ring)).toBe(false)
    const frame = { east: { x: 1, y: 0 }, north: { x: 0, y: 1 }, west: 0, eastEdge: 10, south: 0, northEdge: 10 }
    expect(roofWings(ring, frame)).toEqual([
      { west: 0, eastEdge: 4, south: 0, northEdge: 10 },
      { west: 0, eastEdge: 10, south: 0, northEdge: 4 }
    ])
  })
})

describe('a stated roof that is not drawn', () => {
  it('is named by the check, with why', () => {
    const house = written('room a "A" living 10 x 4 at 0,0', 'roof hip pitch 45 eaves 3')
    const covered: FloorPlan = { ...house, floors: house.floors!.map((floor) => ({ ...floor, above: 'common' as const })) }
    const found = validatePlan(covered).issues.find((issue) => issue.code === 'floor/roof-not-drawn')
    expect(found?.message).toMatch(/^The hip roof floor "Ground floor" states is not drawn: the floor says what lies above it is "common"/)

    // A floor whose one wall holds no area has no eaves to rise from.
    const wall = house.walls[0]!
    const yard: FloorPlan = {
      ...house,
      floors: [...house.floors!, { id: 'yard', name: 'Yard', level: 1, roof: { shape: 'flat', eaves: 3 } }],
      walls: [...house.walls, { ...wall, id: 'yard-wall', floor: 'yard' }]
    }
    const lone = validatePlan(yard).issues.find((issue) => issue.code === 'floor/roof-not-drawn' && issue.id === 'yard')
    expect(lone?.message).toMatch(/the walls it stands on hold no area/)
  })
})

describe('separate blocks on one floor', () => {
  const blocks = (roof?: string): FloorPlan => written('room low "Low" living 6 x 4 at 0,0', 'room hall "Hall" living 8 x 8 at 20,0', ...(roof === undefined ? [] : [roof]))

  it('each have their own stated roof, rising from their own walls', () => {
    const plan = blocks('roof hip pitch 45 eaves 3')
    const shape = shapeOf(plan)
    expect(shape.eavesRings).toHaveLength(2)
    expect(shape.wings).toHaveLength(2)
    // Each hip's ridge is half its own width over the eaves: 2.15 m over the low block, 4.15 m over the hall.
    expect(roofHeightAt(shape, { x: 3, y: 2 })).toBeCloseTo(3 + 2.15, 6)
    expect(roofHeightAt(shape, { x: 24, y: 4 })).toBeCloseTo(3 + 4.15, 6)
    for (const ring of shape.eavesRings) for (const corner of ring) expect(roofHeightAt(shape, corner)).toBeCloseTo(3, 6)
    for (const wall of plan.walls.filter((w) => w.kind === 'exterior')) expect(wallTopProfile(plan, wall)).toBeNull()
    facetsCover(plan)
  })

  it("take Grid's flat roof each on its own walls, not on the tallest wall of the floor", () => {
    const plan = blocks()
    const hall = new Set(plan.rooms.find((room) => room.id === 'hall')!.boundary)
    const tall: FloorPlan = { ...plan, walls: plan.walls.map((wall) => (hall.has(wall.id) ? { ...wall, height: 7 } : wall)) }
    const roof = roofOf(tall)
    const levels = roof.facets.map((facet) => [facet.plane.z0, Math.round(facet.area)])
    expect(levels).toEqual([
      [7, 74],
      [3, 30]
    ])
  })
})

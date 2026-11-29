/**
 * LVL-31: a roof over part of a floor (`roof.over`).
 *
 * The house: a ground floor 10 × 8 m on its walls' lines (x 0 to 10, y 0 to 8), with a
 * single-storey extension 6 × 4 m on its back (x 0 to 6, y 8 to 12), 0.3 m walls, the floor 2.7 m
 * high. A first floor stands over the house, not over the extension. The ground floor's roof is a
 * mono-pitch at 15°, from eaves 2.4 m on the extension's back, rising to the house.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { validatePlan } from '../validate'
import { planEnvelope } from '../envelope'
import { floorRoofShape, roomHeadroom, wallTopProfile } from '../roofs'
import { roofCover } from '../roofCover'
import { cutOutline, multiArea } from '../polygons'

type Raw = Record<string, unknown>

const wall = (id: string, start: number[], end: number[], kind = 'exterior', floor = 'ground'): Raw => ({ id, start, end, thickness: 0.3, kind, floor })

const ROOF = { shape: 'mono-pitch', eaves: 2.4, pitch: 15, highSide: 'south' }
const RISE = Math.tan((15 * Math.PI) / 180)

function house(over: unknown, options: { upper?: boolean } = {}): FloorPlan {
  const upper = options.upper ?? true
  return parseFloorPlan({
    floors: [
      { id: 'ground', name: 'Ground', level: 0, height: 2.7, roof: over === undefined ? ROOF : { ...ROOF, over } },
      ...(upper ? [{ id: 'first', name: 'First', level: 1, height: 2.6 }] : []),
    ],
    walls: [
      wall('s', [0, 0], [10, 0]),
      wall('e', [10, 0], [10, 8]),
      wall('n1', [10, 8], [6, 8]),
      wall('n2', [6, 8], [0, 8], 'interior'),
      wall('w', [0, 8], [0, 0]),
      wall('ee', [6, 8], [6, 12]),
      wall('en', [6, 12], [0, 12]),
      wall('ew', [0, 12], [0, 8]),
      ...(upper ? [wall('fs', [0, 0], [10, 0], 'exterior', 'first'), wall('fe', [10, 0], [10, 8], 'exterior', 'first'), wall('fn', [10, 8], [0, 8], 'exterior', 'first'), wall('fw', [0, 8], [0, 0], 'exterior', 'first')] : []),
    ],
    rooms: [
      { id: 'living', name: 'Living', boundary: ['s', 'e', 'n1', 'n2', 'w'], use: 'living' },
      { id: 'kitchen', name: 'Kitchen', boundary: ['n2', 'ee', 'en', 'ew'], use: 'kitchen' },
      ...(upper ? [{ id: 'bed', name: 'Bedroom', floor: 'first', boundary: ['fs', 'fe', 'fn', 'fw'], use: 'bedroom' }] : []),
    ],
    openings: [{ id: 'd', wall: 's', type: 'door', offset: 4, width: 0.9, height: 2.0 }],
  })
}

const wallOf = (plan: FloorPlan, id: string) => plan.walls.find((w) => w.id === id)!

describe('a roof over part of its floor', () => {
  it('without over, stands on the whole floor, so the extension roof spans the house too', () => {
    const plan = house(undefined)
    const shape = floorRoofShape(plan, 'ground')!
    expect(shape.cover).toBeNull()
    expect(shape.frame.northEdge - shape.frame.south).toBeCloseTo(12, 6)
    // Every ground wall that states no height takes the 12 m slope's top.
    expect(wallOf(plan, 's').height).toBeCloseTo(2.4 + RISE * 12, 6)
  })

  it('over the open part stands on the extension alone', () => {
    const plan = house('open')
    const shape = floorRoofShape(plan, 'ground')!
    expect(shape.cover).not.toBeNull()
    expect(shape.frame.west).toBeCloseTo(0, 6)
    expect(shape.frame.eastEdge).toBeCloseTo(6, 6)
    expect(shape.frame.south).toBeCloseTo(8, 6)
    expect(shape.frame.northEdge).toBeCloseTo(12, 6)
    expect(shape.top).toBeCloseTo(2.4 + RISE * 4, 6)
    // The house's walls under the first floor keep their floor's height and are not cut.
    expect(wallOf(plan, 's').height).toBeCloseTo(2.7, 6)
    expect(wallTopProfile(plan, wallOf(plan, 's'))).toBeNull()
    expect(wallTopProfile(plan, wallOf(plan, 'e'))).toBeNull()
    expect(wallTopProfile(plan, wallOf(plan, 'n2'))).toBeNull()
    // The extension's sides rise to the slope, from the eaves at its back to the top at the house.
    const side = wallTopProfile(plan, wallOf(plan, 'ee'))!
    expect(side[0]!.z).toBeCloseTo(2.4 + RISE * 4, 6)
    expect(side[side.length - 1]!.z).toBeCloseTo(2.4, 6)
    // The living room under the first floor keeps its storey's height; the kitchen is under the roof.
    expect(roomHeadroom(plan, 'living')!.underRoof).toBe(false)
    expect(roomHeadroom(plan, 'living')!.highest).toBeCloseTo(2.7, 6)
    expect(roomHeadroom(plan, 'kitchen')!.underRoof).toBe(true)
    // The roof is laid over the extension only, from the first floor's outer face, as one slope.
    const roof = planEnvelope(plan).floors.find((f) => f.floor === 'ground')!.roof!
    expect(roof.facets).toHaveLength(1)
    expect(roof.area).toBeCloseTo(6.3 * 4, 6)
    expect(roof.pitch).toBeCloseTo(15, 6)
  })

  it('over listed rooms, or an outline, stands on their rectangle', () => {
    for (const over of [{ rooms: ['kitchen'] }, { outline: [[0, 8], [6, 8], [6, 12], [0, 12]] }]) {
      const plan = house(over)
      const shape = floorRoofShape(plan, 'ground')!
      expect([shape.frame.west, shape.frame.eastEdge, shape.frame.south, shape.frame.northEdge].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0, 6, 8, 12])
      expect(wallOf(plan, 's').height).toBeCloseTo(2.7, 6)
      // The extension's walls that state no height take the roof's top, as a roof over the whole floor gives it.
      expect(wallOf(plan, 'en').height).toBeCloseTo(2.4 + RISE * 4, 6)
      expect(wallTopProfile(plan, wallOf(plan, 'w'))).toBeNull()
      expect(roomHeadroom(plan, 'living')!.underRoof).toBe(false)
      expect(roomHeadroom(plan, 'kitchen')!.underRoof).toBe(true)
    }
  })

  it('on a single-storey house over the extension alone, lays a flat roof over the rest', () => {
    const plan = house({ rooms: ['kitchen'] }, { upper: false })
    const roof = planEnvelope(plan).floors[0]!.roof!
    const sloped = roof.facets.filter((f) => f.plane.gx !== 0 || f.plane.gy !== 0)
    const flat = roof.facets.filter((f) => f.plane.gx === 0 && f.plane.gy === 0 && Math.abs(f.plane.z0 - 2.7) < 1e-9)
    expect(sloped).toHaveLength(1)
    expect(flat).toHaveLength(1)
    // The slope runs over the extension and the wall it leans on; the flat roof over the rest of the house.
    expect(flat[0]!.area).toBeCloseTo(10.3 * 8.3 - 6.3 * 0.3, 6)
    expect(roof.area).toBeCloseTo(10.3 * 8.3 + 6.3 * 4, 6)
  })

  it('keeps an overhang of the roof over the extension off the flat roof beside it', () => {
    const plan = parseFloorPlan({ ...JSON.parse(JSON.stringify(house({ rooms: ['kitchen'] }, { upper: false }))), floors: [{ id: 'ground', name: 'Ground', level: 0, height: 2.7, roof: { ...ROOF, over: { rooms: ['kitchen'] }, overhang: 0.5 } }] })
    const roof = planEnvelope(plan).floors[0]!.roof!
    const sloped = roof.facets.filter((f) => f.plane.gx !== 0 || f.plane.gy !== 0)
    expect(roof.overhangArea!).toBeGreaterThan(0)
    expect(multiArea(cutOutline('intersection', sloped[0]!.pieces, [roof.flat!.pieces]) ?? [])).toBeLessThan(1e-6)
  })

  it('refuses an over that names neither rooms nor an outline, or both', () => {
    const refused = (over: unknown): string[] => {
      try {
        house(over)
        return []
      } catch (error) {
        return (error as { issues: { path: (string | number)[] }[] }).issues.map((i) => i.path.join('.'))
      }
    }
    for (const over of ['everywhere', {}, { rooms: [] }, { outline: [[0, 8], [6, 8]] }, { rooms: ['kitchen'], outline: [[0, 8], [6, 8], [6, 12]] }]) {
      const paths = refused(over)
      expect(paths.length).toBeGreaterThan(0)
      expect(paths.every((path) => path.startsWith('floors.0.roof.over'))).toBe(true)
    }
  })

  it('names a room over lists that is not on the floor, and a roof that covers none of it', () => {
    const plan = house({ rooms: ['kitchen', 'bed'] })
    expect(roofCover(plan, 'ground', { rooms: ['kitchen', 'bed'] })!.left).toEqual(['bed'])
    const issues = validatePlan(plan).issues.filter((i) => i.code === 'floor/roof-over-misplaced')
    expect(issues).toHaveLength(1)
    expect(issues[0]!.message).toContain('bed')
    const none = validatePlan(house({ rooms: ['bed'] })).issues.filter((i) => i.code === 'floor/roof-over-misplaced')
    expect(none).toHaveLength(2)
    expect(floorRoofShape(house({ rooms: ['bed'] }), 'ground')).toBeNull()
  })
})

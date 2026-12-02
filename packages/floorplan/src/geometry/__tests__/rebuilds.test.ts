import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { buildFloorPlan } from '../floorplan'
import { phaseClashes, phaseReading, planInState } from '../phases'
import { rebuildsInPlace, wallRebuilds } from '../rebuilds'
import { validatePlan } from '../validate'

type Raw = Record<string, unknown>

const wall = (id: string, start: [number, number], end: [number, number], thickness: number, extra: Raw = {}): Raw => ({ id, start, end, thickness, height: 2.7, kind: 'exterior', ...extra })

/** Three rooms in a row against a rear wall, all standing, with a window in the rear wall. */
function terrace(): Raw {
  return {
    version: '1',
    units: 'm',
    walls: [
      wall('ws', [0, 0], [10, 0], 0.2, { phase: 'existing' }),
      wall('we', [10, 0], [10, 6], 0.2, { phase: 'existing' }),
      wall('wn', [10, 6], [0, 6], 0.2, { phase: 'existing' }),
      wall('ww', [0, 6], [0, 0], 0.2, { phase: 'existing' }),
      wall('wx', [4, 0], [4, 6], 0.1, { kind: 'interior', phase: 'existing' }),
      wall('wy', [7, 0], [7, 6], 0.1, { kind: 'interior', phase: 'existing' }),
    ],
    rooms: [
      { id: 'a', name: 'Living', use: 'living', boundary: ['ws', 'wx', 'wn', 'ww'], phase: 'existing' },
      { id: 'b', name: 'Kitchen', use: 'kitchen', boundary: ['ws', 'wy', 'wn', 'wx'], phase: 'existing' },
      { id: 'c', name: 'Bedroom', use: 'bedroom', boundary: ['ws', 'we', 'wn', 'wy'], phase: 'existing' },
    ],
    openings: [
      { id: 'd-front', wall: 'ws', type: 'door', offset: 1, width: 1, height: 2.1, phase: 'existing' },
      { id: 'win-rear', wall: 'wn', type: 'window', offset: 1, width: 1.2, sill: 0.9, height: 1.2, phase: 'existing' },
    ],
  }
}

/** The terrace with its rear wall taken down and rebuilt 0.3 m thick, its inside face kept. */
function rebuilt(newWall: Raw = wall('wn', [10, 6.05], [0, 6.05], 0.3, { phase: 'new' })): FloorPlan {
  const raw = terrace()
  const walls = (raw['walls'] as Raw[]).map((w) => (w['id'] === 'wn' ? newWall : w))
  walls.push(wall('wn-before', [10, 6], [0, 6], 0.2, { phase: 'demolished' }))
  return parseFloorPlan({ ...raw, walls })
}

describe('a wall rebuilt in its place (CMD-88)', () => {
  it('pairs a wall to be demolished with the new wall in its place', () => {
    const plan = rebuilt()
    expect(wallRebuilds(plan.walls, phaseReading(plan).wall)).toEqual([{ old: 'wn-before', wall: 'wn', reversed: false }])
  })

  it('pairs either way round, and not a wall off its line, shorter, curved or on another floor', () => {
    const old = { start: [0, 0], end: [5, 0], thickness: 0.2 }
    expect(rebuildsInPlace(old, { start: [0, 0], end: [5, 0], thickness: 0.3 })).toEqual({ reversed: false })
    expect(rebuildsInPlace(old, { start: [5, 0.05], end: [0, 0.05], thickness: 0.3 })).toEqual({ reversed: true })
    expect(rebuildsInPlace(old, { start: [0, 0.4], end: [5, 0.4], thickness: 0.3 })).toBeNull()
    expect(rebuildsInPlace(old, { start: [0, 0], end: [4, 0], thickness: 0.3 })).toBeNull()
    expect(rebuildsInPlace(old, { start: [0, 0], end: [5, 0], thickness: 0.3, arc: { centre: [2.5, -5], sweep: 30 } })).toBeNull()
    expect(rebuildsInPlace(old, { start: [0, 0], end: [5, 0], thickness: 0.3, floor: 'first' })).toBeNull()
    expect(rebuildsInPlace(old, { start: [0, 0], end: [5, 0], thickness: 0.3, virtual: true })).toBeNull()
  })

  it('keeps the rooms on it standing before and after the work, with no clash', () => {
    const plan = rebuilt()
    expect(phaseClashes(plan)).toEqual([])
    expect(validatePlan(plan).issues.filter((i) => i.severity === 'error')).toEqual([])
    const before = planInState(plan, 'before')
    const after = planInState(plan, 'after')
    expect(before.rooms.map((r) => [r.id, r.boundary])).toEqual([
      ['a', ['ws', 'wx', 'wn-before', 'ww']],
      ['b', ['ws', 'wy', 'wn-before', 'wx']],
      ['c', ['ws', 'we', 'wn-before', 'wy']],
    ])
    expect(after.rooms.map((r) => [r.id, r.boundary[2]])).toEqual([['a', 'wn'], ['b', 'wn'], ['c', 'wn']])
    expect(before.openings.find((o) => o.id === 'win-rear')?.wall).toBe('wn-before')
    expect(after.openings.find((o) => o.id === 'win-rear')?.wall).toBe('wn')
  })

  it('moves a door onto the old wall measured from its other end when the two run opposite ways', () => {
    const plan = rebuilt(wall('wn', [0, 6], [10, 6], 0.3, { phase: 'new' }))
    const raw = terrace()
    const openings = (raw['openings'] as Raw[]).map((o) => (o['id'] === 'win-rear' ? { ...o, offset: 7.8 } : o))
    const flipped = parseFloorPlan({ ...raw, walls: plan.walls, openings })
    const window = planInState(flipped, 'before').openings.find((o) => o.id === 'win-rear')!
    expect(window.wall).toBe('wn-before')
    expect(window.offset).toBeCloseTo(1, 9)
  })

  it('draws the new wall over the old one\'s faces, dashed as every demolished wall', () => {
    const drawing = buildFloorPlan(rebuilt())
    const walls = drawing.walls.filter((w) => w.id === 'wn' || w.id === 'wn-before').map((w) => [w.id, w.phase])
    expect(walls).toEqual([['wn-before', 'demolished'], ['wn', 'new']])
    expect(drawing.rooms.map((r) => r.id).sort()).toEqual(['a', 'b', 'c'])
  })

  it('still says a room round a wall that is gone when nothing is built in its place', () => {
    const raw = terrace()
    const walls = (raw['walls'] as Raw[]).map((w) => (w['id'] === 'wn' ? { ...w, phase: 'demolished' } : w))
    const plan = parseFloorPlan({ ...raw, walls })
    expect(phaseClashes(plan).map((c) => c.id).sort()).toEqual(['a', 'b', 'c', 'win-rear'])
  })
})

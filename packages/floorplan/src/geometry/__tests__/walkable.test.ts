/**
 * ARE-117: the walkable floor of a storey: the rooms joined through the ways a person passes,
 * less the walls and what stands on the floor.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan, Opening } from '../plan'
import type { Item } from '../../types/floorplan'
import { planWalkable, walkableFloor } from '../walkable'

const wall = (id: string, start: [number, number], end: [number, number], kind: 'exterior' | 'interior') => ({ id, start, end, thickness: 0.2, height: 2.7, kind })
const door = (id: string, onWall: string, offset = 1, width = 0.9): Opening => ({ id, wall: onWall, type: 'door', offset, width, height: 2.1, sill: 0 })

/** A hall and a bedroom, each 3.0 m square inside, behind one dividing wall 0.2 m thick; the front door into the hall. */
function house(options: { items?: Item[]; bedDoor?: Opening | null; columns?: FloorPlan['columns']; floorOffset?: number } = {}): FloorPlan {
  const bedDoor = options.bedDoor === undefined ? door('bed-door', 'mid') : options.bedDoor
  return {
    version: '1',
    units: 'm',
    walls: [
      wall('s', [0, 0], [6.4, 0], 'exterior'),
      wall('e', [6.4, 0], [6.4, 3.2], 'exterior'),
      wall('n', [6.4, 3.2], [0, 3.2], 'exterior'),
      wall('w', [0, 3.2], [0, 0], 'exterior'),
      wall('mid', [3.2, 0], [3.2, 3.2], 'interior')
    ],
    rooms: [
      { id: 'hall', name: 'Hall', boundary: ['s', 'mid', 'n', 'w'], use: 'living' },
      { id: 'bed', name: 'Bedroom', boundary: ['s', 'e', 'n', 'mid'], use: 'bedroom', ...(options.floorOffset === undefined ? {} : { floorOffset: options.floorOffset }) }
    ],
    openings: [door('front', 's', 1), ...(bedDoor === null ? [] : [bedDoor])],
    ...(options.items === undefined ? {} : { items: options.items }),
    ...(options.columns === undefined ? {} : { columns: options.columns })
  }
}

const ground = (plan: FloorPlan) => walkableFloor(plan, 'ground')

describe('the walkable floor (ARE-117)', () => {
  it('joins two rooms through their door into one piece: both floors and the doorway', () => {
    const found = ground(house())
    expect(found.failed).toBe(false)
    expect(found.pieces).toHaveLength(1)
    // 3.0 × 3.0 twice, and the door's 0.9 m across the 0.2 m wall.
    expect(found.area).toBeCloseTo(18.18, 6)
    expect(found.pieces[0]!.rooms).toEqual(['hall', 'bed'])
    expect(found.joins).toEqual(['bed-door'])
    // The front door leads outside: nothing past the wall's face is walkable.
    const ys = found.pieces[0]!.outline.map((p) => p.y)
    expect(Math.min(...ys)).toBeCloseTo(0.1, 6)
  })

  it('keeps two rooms with no way between them as two pieces, each with its room', () => {
    const found = ground(house({ bedDoor: null }))
    expect(found.pieces).toHaveLength(2)
    expect(found.area).toBeCloseTo(18, 6)
    expect(found.pieces.map((p) => p.rooms)).toEqual([['hall'], ['bed']])
    expect(found.joins).toEqual([])
  })

  it('joins nothing through a door no person fits through', () => {
    const found = ground(house({ bedDoor: door('hatch', 'mid', 1, 0.3) }))
    expect(found.pieces).toHaveLength(2)
    expect(found.area).toBeCloseTo(18, 6)
  })

  it('takes off a fixture, a piece of furniture and a column standing on the floor', () => {
    const items: Item[] = [
      { id: 'run', kind: 'kitchen-run', at: [1.6, 2.5], size: [1.2, 0.6], turn: 0, height: 0.9 },
      { id: 'sofa', kind: 'sofa', at: [4.8, 1.6], size: [2, 0.9], turn: 0, height: 0.8 }
    ]
    const found = ground(house({ items, columns: [{ id: 'c1', shape: 'square', width: 0.4, at: [1.6, 1.2] }] }))
    expect(found.takenOff.items).toEqual(['run', 'sofa'])
    expect(found.takenOff.columns).toEqual(['c1'])
    expect(found.takenOff.area).toBeCloseTo(0.72 + 1.8 + 0.16, 6)
    expect(found.area).toBeCloseTo(18.18 - 0.72 - 1.8 - 0.16, 6)
    // Standing clear of the walls, each is a hole in the one piece.
    expect(found.pieces).toHaveLength(1)
    expect(found.pieces[0]!.holes).toHaveLength(3)
  })

  it('takes nothing for a rug, a point or a cabinet hung above the floor', () => {
    const items: Item[] = [
      { id: 'rug', kind: 'rug', at: [1.6, 1.6], size: [2, 1.4], turn: 0, height: 0.01 },
      { id: 'cabinet', kind: 'storage', at: [4.8, 2.9], size: [1, 0.35], turn: 0, height: 0.7, elevation: 1.5 }
    ]
    const found = ground(house({ items }))
    expect(found.takenOff.items).toEqual([])
    expect(found.area).toBeCloseTo(18.18, 6)
  })

  it('splits the floor into patches at each room\'s level, the doorway at the lower', () => {
    const found = ground(house({ floorOffset: 0.15 }))
    const levels = new Map(found.patches.map((p) => [p.of, p.level]))
    expect(levels.get('hall')).toBe(0)
    expect(levels.get('bed')).toBe(0.15)
    expect(levels.get('bed-door')).toBe(0)
    const area = (pieces: (typeof found.patches)[number]['pieces']) => pieces.reduce((sum, polygon) => sum + Math.abs(polygon[0]!.reduce((s, [x, y], i, ring) => s + x * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * y, 0) / 2), 0)
    expect(found.patches.reduce((sum, p) => sum + area(p.pieces), 0)).toBeCloseTo(18.18, 6)
  })

  it('gives every floor of the plan', () => {
    expect(planWalkable(house()).map((f) => f.floor)).toEqual(['ground'])
  })
})

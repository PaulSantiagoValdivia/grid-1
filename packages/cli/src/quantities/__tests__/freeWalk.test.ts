/**
 * ARE-99: a route walked on the free floor: round racks, fixtures and walls standing in a room,
 * door to door, the nearest way out by the walk, the line itself and every step on it.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { freeWalk, type FreeWalk } from '../freeWalk'
import { surveyPlan } from '../survey'

const wall = (id: string, start: [number, number], end: [number, number], thickness = 0.2): Record<string, unknown> => ({ id, start, end, thickness, height: 3, kind: thickness >= 0.2 ? 'exterior' : 'interior' })
const door = (id: string, on: string, offset: number, width = 0.9, sill = 0): Record<string, unknown> => ({ id, wall: on, type: 'door', offset, width, sill, height: 2.1, hinge: 'start', swing: 'left' })

/** A hall 20 m by 10 m, a door in the middle of its west and east walls, and whatever is added. */
function hall(extra: { walls?: unknown[]; openings?: unknown[]; items?: unknown[] } = {}): ReturnType<typeof surveyPlan> {
  return surveyPlan(
    parseFloorPlan({
      version: '1',
      units: 'm',
      walls: [wall('s', [0, 0], [20, 0]), wall('e', [20, 0], [20, 10]), wall('n', [20, 10], [0, 10]), wall('w', [0, 10], [0, 0]), ...(extra.walls ?? [])],
      rooms: [{ id: 'hall', name: 'Hall', use: 'storage', boundary: ['s', 'e', 'n', 'w'] }],
      openings: [door('d-west', 'w', 4.55), door('d-east', 'e', 4.55), ...(extra.openings ?? [])],
      ...(extra.items === undefined ? {} : { items: extra.items }),
    }),
  )
}

const walked = (answer: ReturnType<typeof freeWalk>): FreeWalk => {
  expect(answer.refused).toBeNull()
  return answer.walk!
}

/** The length of a line through the points. */
const lineLength = (points: readonly { x: number; y: number }[]): number => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y), 0)

describe('a route on the free floor (ARE-99)', () => {
  it('walks straight from door to door across an empty hall, the line as long as the answer', () => {
    const w = walked(freeWalk(hall(), { via: 'd-west' }, { via: 'd-east' }))
    expect(w.length).toBeCloseTo(20, 6)
    expect(lineLength(w.path)).toBeCloseTo(w.length, 6)
    expect(w.path[0]).toEqual({ x: 0, y: 5 })
    expect(w.path.at(-1)).toEqual({ x: 20, y: 5 })
    expect(w.legs).toEqual([{ room: 'hall', length: expect.closeTo(19.8, 6) }])
    expect(w.around).toEqual([])
  })

  it('walks round a rack between the doors, never through it', () => {
    const rack = { id: 'rack-1', kind: 'rack', at: [10, 5], size: [1, 8], height: 2 }
    const w = walked(freeWalk(hall({ items: [rack] }), { via: 'd-west' }, { via: 'd-east' }))
    expect(w.around).toEqual(['rack-1'])
    expect(w.length).toBeGreaterThan(21)
    expect(lineLength(w.path)).toBeCloseTo(w.length, 6)
    // Every corner it turns at keeps half Grid's own body width (0.2 m) clear of the rack.
    for (const p of w.path) expect(p.x <= 10 - 0.5 - 0.2 + 1e-6 || p.x >= 10 + 0.5 + 0.2 - 1e-6 || Math.abs(p.y - 5) >= 4 + 0.2 - 1e-6).toBe(true)
  })

  it('walks round a wall standing in the hall, and through the door in it', () => {
    const standing = wall('stand', [10, 0], [10, 7], 0.1)
    const round = walked(freeWalk(hall({ walls: [standing] }), { via: 'd-west' }, { via: 'd-east' }))
    expect(round.around).toEqual(['stand'])
    expect(Math.max(...round.path.map((p) => p.y))).toBeGreaterThan(7)
    const withDoor = walked(freeWalk(hall({ walls: [standing], openings: [door('d-stand', 'stand', 4.55)] }), { via: 'd-west' }, { via: 'd-east' }))
    expect(withDoor.length).toBeCloseTo(20, 6)
  })

  it('a wall across the hall with no doorway is a barrier', () => {
    const across = wall('across', [10, 0], [10, 10], 0.1)
    const answer = freeWalk(hall({ walls: [across] }), { via: 'd-west' }, { via: 'd-east' })
    expect(answer.walk).toBeNull()
    expect(answer.refused?.why).toBe('no way')
  })

  it('from a point and to a point, and a point inside a rack is refused', () => {
    const rack = { id: 'rack-1', kind: 'rack', at: [10, 5], size: [1, 8], height: 2 }
    const w = walked(freeWalk(hall({ items: [rack] }), { point: { x: 2, y: 0.5 } }, { point: { x: 18, y: 0.5 } }))
    expect(w.length).toBeCloseTo(16, 6)
    expect(freeWalk(hall({ items: [rack] }), { point: { x: 10, y: 5 } }, { via: 'd-east' }).refused).toEqual({ why: 'in the way', point: { x: 10, y: 5 }, by: ['rack-1'] })
  })
})

/**
 * A long store with a back room to the west: the far door out at the east end is one room away,
 * the near one two rooms away; and a door with a sill between them, beside a doorless opening.
 */
function store(sill = 0): ReturnType<typeof surveyPlan> {
  return surveyPlan(
    parseFloorPlan({
      version: '1',
      units: 'm',
      walls: [
        wall('bs', [0, 0], [30, 0]),
        wall('be', [30, 0], [30, 10]),
        wall('bn', [30, 10], [0, 10]),
        wall('mid', [0, 0], [0, 10], 0.1),
        wall('ss', [-4, 0], [0, 0]),
        wall('sn', [0, 10], [-4, 10]),
        wall('sw', [-4, 10], [-4, 0]),
      ],
      rooms: [
        { id: 'store', name: 'Store', use: 'storage', boundary: ['bs', 'be', 'bn', 'mid'] },
        { id: 'back', name: 'Back room', use: 'storage', boundary: ['ss', 'mid', 'sn', 'sw'] },
      ],
      openings: [door('dm', 'mid', 4.55, 0.9, sill), { id: 'om', wall: 'mid', type: 'opening', offset: 8, width: 1, sill: 0, height: 2.1 }, door('z-near', 'sw', 4.55), door('a-far', 'be', 4.55)],
    }),
  )
}

describe('the nearest way out by the walk (ARE-99)', () => {
  it('takes the near door two rooms away and lists the far one with its own walk', () => {
    const w = walked(freeWalk(store(), { point: { x: 1, y: 5 } }, { outside: true }))
    expect(w.exit).toBe('z-near')
    expect(w.doorways.map((d) => d.via)).toEqual(['dm', 'z-near'])
    expect(w.others).toEqual([{ at: 'a-far', length: expect.closeTo(29.1, 6) }])
    expect(w.length).toBeLessThan(6)
    expect(w.to.at).toBe('outside face of the door')
  })

  it('lists a sill as a step, and with a step limit walks round it by the opening', () => {
    const plain = walked(freeWalk(store(0.05), { point: { x: 1, y: 5 } }, { outside: true }))
    expect(plain.steps).toEqual([{ at: 'dm', kind: 'sill', height: 0.05, up: null }])
    const limited = walked(freeWalk(store(0.05), { point: { x: 1, y: 5 } }, { outside: true }, { stepLimit: 0.02 }))
    expect(limited.doorways.map((d) => d.via)).toEqual(['om', 'z-near'])
    expect(limited.steps).toEqual([])
    expect(limited.unused).toEqual([{ via: 'dm', why: 'step', figure: 0.05 }])
    expect(limited.length).toBeGreaterThan(plain.length)
  })
})

describe('a warehouse of racks (ARE-99)', () => {
  it('walks a 200-rack floor down an aisle, never through a row', () => {
    const racks = []
    for (let row = 0; row < 8; row++) for (let i = 0; i < 25; i++) racks.push({ id: `r-${row}-${i}`, kind: 'rack', at: [2 + row * 2.2, 0.8 + i * 0.35], size: [1, 0.35], height: 2 })
    const survey = hall({ items: racks })
    const w = walked(freeWalk(survey, { point: { x: 3.1, y: 9.8 } }, { point: { x: 16.3, y: 0.3 } }))
    expect(lineLength(w.path)).toBeCloseTo(w.length, 6)
    // Along the top, down between two rows and along the bottom.
    expect(w.path).toHaveLength(4)
    expect(w.length).toBeCloseTo(21.59, 2)
  })
})

describe('a floor of racks standing apart (ARE-99)', () => {
  it('is walked through the gaps between them', () => {
    const racks = []
    for (let row = 0; row < 8; row++) for (let i = 0; i < 12; i++) racks.push({ id: `r-${row}-${i}`, kind: 'rack', at: [2 + row * 2.2, 0.9 + i * 0.75], size: [1, 0.3], height: 2 })
    const survey = hall({ items: racks })
    const w = walked(freeWalk(survey, { point: { x: 3.1, y: 9.8 } }, { point: { x: 16.3, y: 0.3 } }))
    expect(w.around.length).toBeGreaterThan(0)
    expect(lineLength(w.path)).toBeCloseTo(w.length, 6)
  })
})

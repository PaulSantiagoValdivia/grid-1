/**
 * BRF-5: the sun table's geometry. A window wall's way comes from `planFacing`; the window area
 * is each hole's width by height; the depth from a window wall is the farthest point of the
 * room's floor, square to the wall's inside face, so an L-shaped room is as deep as its far leg.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { planSunTable } from '../sun'

/** An L-shaped room 6 m by 6 m with a 3 m by 3 m bite out of its north-east corner. */
function lShaped(extra: Record<string, unknown> = {}) {
  const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.2, height: 2.7 })
  return parseFloorPlan({
    walls: [
      wall('a', [0, 0], [6, 0]),
      wall('b', [6, 0], [6, 3]),
      wall('c', [6, 3], [3, 3]),
      wall('d', [3, 3], [3, 6]),
      wall('e', [3, 6], [0, 6]),
      wall('f', [0, 6], [0, 0]),
    ],
    rooms: [{ id: 'l', name: 'L room', boundary: ['a', 'b', 'c', 'd', 'e', 'f'] }],
    openings: [
      { id: 'south-1', wall: 'a', type: 'window', offset: 1, width: 1.2, height: 1.5, sill: 0.9 },
      { id: 'south-2', wall: 'a', type: 'window', offset: 4, width: 1, height: 1, sill: 0.9 },
      { id: 'leg', wall: 'd', type: 'window', offset: 1, width: 1, height: 1.2, sill: 0.9 },
      { id: 'entry', wall: 'e', type: 'door', offset: 1, width: 0.9, height: 2.1 },
    ],
    ...extra,
  })
}

describe('the sun table (planSunTable)', () => {
  it('groups the windows by window wall, adds their areas and sets them against the net floor area', () => {
    const [room] = planSunTable(lShaped()).rooms
    expect(room!.floorArea).toBeCloseTo(5.8 * 2.8 + 2.8 * 3, 9)
    expect(room!.windowArea).toBeCloseTo(1.8 + 1 + 1.2, 9)
    expect(room!.windowToFloor).toBeCloseTo(4 / 24.64, 9)
    // Clockwise from north: the leg's east wall (90°), then the south wall (180°). The door is no window.
    expect(room!.walls.map((w) => [w.wall, w.faces, w.bearing, w.windows.map((o) => o.id)])).toEqual([
      ['d', 'east', 90, ['leg']],
      ['a', 'south', 180, ['south-1', 'south-2']],
    ])
  })

  it('measures the depth from each window wall square to its inside face, to the farthest point of the floor', () => {
    const [room] = planSunTable(lShaped()).rooms
    const depth = new Map(room!.walls.map((w) => [w.wall, w.depth]))
    // From the south wall's face at y 0.1 to the far end of the west leg at y 5.9.
    expect(depth.get('a')).toBeCloseTo(5.8, 9)
    // From the leg's east face at x 2.9 back to the west wall's face at x 0.1.
    expect(depth.get('d')).toBeCloseTo(2.8, 9)
  })

  it('turns the ways by the stated north, and keeps the depth and the areas', () => {
    const [plain] = planSunTable(lShaped()).rooms
    const [turned] = planSunTable(lShaped({ north: 90 })).rooms
    const table = planSunTable(lShaped({ north: 90 }))
    expect(table.facing.northStated).toBe(true)
    expect(turned!.walls.map((w) => [w.wall, w.faces])).toEqual([['d', 'south'], ['a', 'west']])
    expect(turned!.walls.find((w) => w.wall === 'a')!.depth).toBeCloseTo(plain!.walls.find((w) => w.wall === 'a')!.depth, 9)
    expect(turned!.windowArea).toBeCloseTo(plain!.windowArea, 9)
  })

  it('gives a room with no window to the outside an empty row', () => {
    const plan = lShaped()
    const [room] = planSunTable({ ...plan, openings: plan.openings.filter((o) => o.type !== 'window') }).rooms
    expect(room).toMatchObject({ room: 'l', windowArea: 0, windowToFloor: 0, walls: [] })
  })
})

describe('VEW-78: a glazed door in the sun table', () => {
  it('counts a door whose type is glazed with the windows, marked as a door, and no other door', () => {
    const glazed = lShaped({
      types: { doors: [{ id: 'slider', name: 'Glazed slider', kind: 'sliding', glazed: true }] },
      openings: [
        { id: 'south-1', wall: 'a', type: 'window', offset: 1, width: 1.2, height: 1.5, sill: 0.9 },
        { id: 'patio', wall: 'a', type: 'door', offset: 3, width: 2.4, height: 2.1, doorType: 'slider' },
        { id: 'entry', wall: 'e', type: 'door', offset: 1, width: 0.9, height: 2.1 },
      ],
    })
    const [room] = planSunTable(glazed).rooms
    const south = room!.walls.find((w) => w.wall === 'a')!
    expect(south.windows.map((o) => [o.id, o.door === true])).toEqual([['south-1', false], ['patio', true]])
    expect(room!.windowArea).toBeCloseTo(1.8 + 2.4 * 2.1, 9)
    expect(room!.walls.some((w) => w.windows.some((o) => o.id === 'entry'))).toBe(false)
  })

  it('counts a door whose type is made of glass, and leaves out a window whose type says it is not glazed', () => {
    const plan = lShaped({
      types: {
        doors: [{ id: 'glass', name: 'Frameless', material: 'Toughened glass' }],
        windows: [{ id: 'panel', name: 'Solid panel', glazed: false }],
      },
      openings: [
        { id: 'south-1', wall: 'a', type: 'window', offset: 1, width: 1.2, height: 1.5, sill: 0.9, windowType: 'panel' },
        { id: 'patio', wall: 'a', type: 'door', offset: 3, width: 1, height: 2.1, doorType: 'glass' },
      ],
    })
    const [room] = planSunTable(plan).rooms
    expect(room!.walls.flatMap((w) => w.windows.map((o) => o.id))).toEqual(['patio'])
  })

  describe('roof lights (CMD-103)', () => {
    /** Two rooms of 4 m by 6 m under one east-west gable, a roof light on each slope over the west room and one over the east. */
    function gabled(rooflights: Record<string, unknown>[], extra: Record<string, unknown> = {}) {
      const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, kind: 'exterior' })
      return parseFloorPlan({
        floors: [{ id: 'ground', name: 'Ground', level: 0, roof: { shape: 'gable', eaves: 1, ridge: 3.6, ridgeRuns: 'east-west', rooflights } }],
        walls: [wall('s1', [0, 0], [4, 0]), wall('s2', [4, 0], [8, 0]), wall('e', [8, 0], [8, 6]), wall('n2', [8, 6], [4, 6]), wall('n1', [4, 6], [0, 6]), wall('w', [0, 6], [0, 0]), wall('m', [4, 0], [4, 6])],
        rooms: [
          { id: 'west', name: 'West', boundary: ['s1', 'm', 'n1', 'w'], use: 'living' },
          { id: 'east', name: 'East', boundary: ['s2', 'e', 'n2', 'm'], use: 'bedroom' },
        ],
        openings: [{ id: 'win', wall: 's2', type: 'window', offset: 1, width: 1, height: 1, sill: 0.9 }],
        ...extra,
      })
    }
    const lights = [
      { id: 'rl-south', at: [2, 1.5], width: 0.78, length: 1.18 },
      { id: 'rl-north', at: [2, 4.5], width: 0.5, length: 1 },
      { id: 'rl-east', at: [6, 4.5], width: 0.78, length: 1.18 },
    ]

    it('gives each room the roof lights over it, their area against its floor, the way each slope falls, and leaves the windows alone', () => {
      const [west, east] = planSunTable(gabled(lights)).rooms
      expect(west!.rooflights.map((l) => [l.id, l.area, l.faces])).toEqual([
        ['rl-south', 0.78 * 1.18, 'south'],
        ['rl-north', 0.5, 'north'],
      ])
      expect(west!.rooflightArea).toBeCloseTo(0.78 * 1.18 + 0.5, 9)
      expect(west!.rooflightToFloor).toBeCloseTo(west!.rooflightArea / west!.floorArea, 9)
      expect(west!.walls).toEqual([])
      expect(west!.windowArea).toBe(0)
      expect(east!.rooflights.map((l) => l.id)).toEqual(['rl-east'])
      expect(east!.windowArea).toBe(1)
      expect(east!.windowToFloor).toBeCloseTo(1 / east!.floorArea, 9)
    })

    it('turns the way a slope falls by the stated north, and counts none for a plan with no roof light', () => {
      const [west] = planSunTable(gabled(lights, { north: 90 })).rooms
      expect(west!.rooflights.map((l) => l.faces)).toEqual(['west', 'east'])
      const [none] = planSunTable(gabled([])).rooms
      expect(none!.rooflights).toEqual([])
      expect(none!.rooflightArea).toBe(0)
    })

    it('leaves out a roof light that lies across a ridge', () => {
      const across = { id: 'rl-ridge', at: [2, 3], width: 0.78, length: 1.18 }
      const [west, east] = planSunTable(gabled([across])).rooms
      expect(west!.rooflights).toEqual([])
      expect(east!.rooflights).toEqual([])
    })
  })
})

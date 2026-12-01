/**
 * ARE-114: the volume of each room and each floor: its floor times the clear height over it, up to
 * its ceiling or the underside of the roof, less the solid under a raised floor.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { deepFreeze } from '../kept'
import { planVolumes, type RoomVolume } from '../volumes'

type Point = [number, number]
const wall = (id: string, start: Point, end: Point, extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.2, height: 3, kind: 'exterior', ...extra })

/** A hall 10 x 6 m on its walls' centre lines (9.8 x 5.8 m inside), on a floor 3 m high. */
function hall(options: { roof?: Record<string, unknown>; room?: Record<string, unknown>; extraWalls?: unknown[]; extraRooms?: unknown[] } = {}): FloorPlan {
  return parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [wall('s', [0, 0], [10, 0]), wall('e', [10, 0], [10, 6]), wall('n', [10, 6], [0, 6]), wall('w', [0, 6], [0, 0]), ...(options.extraWalls ?? [])],
    rooms: [{ id: 'hall', name: 'Hall', use: 'living', boundary: ['s', 'e', 'n', 'w'], ...options.room }, ...(options.extraRooms ?? [])],
    openings: [],
    floors: [{ id: 'ground', name: 'Ground', level: 0, height: 3, ...(options.roof === undefined ? {} : { roof: options.roof }) }],
  })
}

const INSIDE = 9.8 * 5.8
const only = (plan: FloorPlan, id = 'hall'): RoomVolume => planVolumes(plan).floors.flatMap((f) => f.rooms).find((r) => r.room === id)!

describe('the volume of a room (ARE-114)', () => {
  it('is its floor times its storey\'s clear height under a flat ceiling', () => {
    const plan = deepFreeze(hall())
    const text = JSON.stringify(plan)
    const room = only(plan)
    expect(room.area).toBeCloseTo(INSIDE, 6)
    expect(room.volume).toBeCloseTo(INSIDE * 3, 6)
    expect([room.lowest, room.highest]).toEqual([3, 3])
    expect(room.underRoof).toBe(false)
    expect(JSON.stringify(plan)).toBe(text)
  })

  it('reads the room\'s own height before its storey\'s', () => {
    expect(only(hall({ room: { height: 2.4 } })).volume).toBeCloseTo(INSIDE * 2.4, 6)
  })

  it('runs up to the underside of a gable roof, plane by plane, to its ridge', () => {
    // Eaves 2.5 m on the walls' lines, ridge 4.5 m along the middle (y = 3): the underside over a
    // point y metres in is 2.5 + 2/3 · min(y, 6 - y), integrated over the floor from 0.1 to 5.9.
    const room = only(hall({ roof: { shape: 'gable', eaves: 2.5, ridge: 4.5 } }))
    const byHand = 9.8 * (2.5 * 5.8 + (4 / 3) * ((3 * 3 - 0.1 * 0.1) / 2))
    expect(room.volume).toBeCloseTo(byHand, 4)
    expect(room.highest).toBeCloseTo(4.5, 6)
    expect(room.lowest).toBeCloseTo(2.5 + (2 / 3) * 0.1, 6)
    expect(room.underRoof).toBe(true)
  })

  it('stops at a flat roof lower than its storey', () => {
    const room = only(hall({ roof: { shape: 'flat', eaves: 2.6 } }))
    expect(room.volume).toBeCloseTo(INSIDE * 2.6, 6)
  })

  it('takes off the air over a lowered zone of its ceiling', () => {
    const zone = { points: [[1, 1], [3, 1], [3, 3], [1, 3]], height: 2.4 }
    const room = only(hall({ room: { ceiling: { lowered: [zone] } } }))
    expect(room.lowered).toBeCloseTo(4 * 0.6, 6)
    expect(room.volume).toBeCloseTo(INSIDE * 3 - 4 * 0.6, 6)
    expect(room.lowest).toBe(2.4)
  })

  it('runs from a sunk floor down below its storey\'s', () => {
    const room = only(hall({ room: { floorOffset: -0.5 } }))
    expect(room.volume).toBeCloseTo(INSIDE * 3.5, 6)
    expect(room.solid).toBe(0)
  })
})

describe('the volume of a floor (ARE-114)', () => {
  // A stage 1 m high drawn as a room inside the hall, edged by dividing lines.
  const line = (id: string, a: Point, b: Point) => ({ id, start: a, end: b, thickness: 0.1, height: 3, kind: 'partition', virtual: true })
  const stagePlan = hall({
    extraWalls: [line('k1', [1, 1], [5, 1]), line('k2', [5, 1], [5, 4]), line('k3', [5, 4], [1, 4]), line('k4', [1, 4], [1, 1])],
    extraRooms: [{ id: 'stage', name: 'Stage', use: 'living', boundary: ['k1', 'k2', 'k3', 'k4'], inside: true, floorOffset: 1 }],
  })

  it('takes the solid under a raised floor off, and says how much', () => {
    const volumes = planVolumes(stagePlan)
    const [floor] = volumes.floors
    const host = floor!.rooms.find((r) => r.room === 'hall')!
    const stage = floor!.rooms.find((r) => r.room === 'stage')!
    expect(stage.inside).toBe('hall')
    expect(stage.raised).toBe(1)
    expect(stage.solid).toBeCloseTo(stage.area, 6)
    expect(stage.volume).toBeCloseTo(stage.area * 2, 6)
    // The hall's floor is its outline less the stage's.
    expect(host.area).toBeLessThan(INSIDE - stage.area + 1e-6)
    expect(host.volume).toBeCloseTo(host.area * 3, 6)
    expect(floor!.solids).toBeCloseTo(stage.area, 6)
    expect(floor!.volume).toBeCloseTo(host.volume + stage.volume, 6)
    expect(volumes.volume).toBeCloseTo(floor!.volume, 6)
    expect(volumes.area).toBeCloseTo(host.area + stage.area, 6)
  })

  it('leaves outdoor space, voids and zones out of every figure, and names them', () => {
    const plan = hall({
      extraWalls: [wall('t1', [10, 0], [14, 0]), wall('t2', [14, 0], [14, 6]), wall('t3', [14, 6], [10, 6])],
      extraRooms: [
        { id: 'terrace', name: 'Terrace', use: 'living', boundary: ['t1', 't2', 't3', 'e'], outdoor: 'terrace' },
        { id: 'nook', name: 'Nook', use: 'living', boundary: ['s', 'e', 'n', 'w'], partOf: 'hall' },
        { id: 'well', name: 'Well', use: 'living', boundary: ['t1', 't2', 't3', 'e'], void: true },
      ],
    })
    const volumes = planVolumes(plan)
    expect(volumes.floors.flatMap((f) => f.rooms.map((r) => r.room))).toEqual(['hall'])
    expect(volumes.left.map((l) => [l.room, l.why])).toEqual([['terrace', 'outdoor'], ['nook', 'zone'], ['well', 'void']])
    expect(volumes.volume).toBeCloseTo(INSIDE * 3, 6)
  })
})

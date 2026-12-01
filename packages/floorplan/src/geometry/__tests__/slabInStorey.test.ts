/**
 * LVL-40: a floor's slab that lies inside the storey of a floor below it. The check names both
 * floors, the rooms under it and the clear height left; a section draws those rooms up to it.
 */
import { describe, expect, it } from 'vitest'
import { exterior, room } from '../../test-support/plans'
import type { Floor, FloorPlan, Wall } from '../plan'
import { indexPlan } from '../plan'
import { planSection, type SectionLine } from '../section'
import { validatePlan } from '../validate'

/** Four outside walls round a box from (x0, 0) to (x1, 6) on a floor, `height` m high, and one room in it. */
function box(prefix: string, name: string, floor: string, x0: number, x1: number, height: number, roomHeight?: number): { walls: Wall[]; room: ReturnType<typeof room> } {
  const walls = [
    exterior(`${prefix}-s`, [x0, 0], [x1, 0], { floor, height }),
    exterior(`${prefix}-e`, [x1, 0], [x1, 6], { floor, height }),
    exterior(`${prefix}-n`, [x1, 6], [x0, 6], { floor, height }),
    exterior(`${prefix}-w`, [x0, 6], [x0, 0], { floor, height })
  ]
  const r = room(`${prefix}-room`, name, walls.map((w) => w.id), floor)
  return { walls, room: roomHeight === undefined ? r : { ...r, height: roomHeight } }
}

/**
 * A split-level chalet on a slope: the garage at 0.00, 2.60 m high, from x 0 to 8; the living
 * floor at `living` m, from x 4 to 12, so over half of the garage.
 */
function chalet(options: { living?: number; garageWalls?: number; garageRoom?: number; livingFrom?: number } = {}): FloorPlan {
  const garage = box('g', 'Garage', 'garage', 0, 8, options.garageWalls ?? 2.6, options.garageRoom)
  const living = box('l', 'Living room', 'living', options.livingFrom ?? 4, 12, 2.6)
  const floors: Floor[] = [
    { id: 'garage', name: 'Garage level', level: 0, elevation: 0 },
    { id: 'living', name: 'Living level', level: 1, elevation: options.living ?? 1.35 }
  ]
  return { version: '1', units: 'm', openings: [], floors, walls: [...garage.walls, ...living.walls], rooms: [garage.room, living.room] }
}

const found = (plan: FloorPlan) => validatePlan(plan, indexPlan(plan)).issues.filter((i) => i.code === 'floor/slab-in-storey')

/** Along the chalet, west to east through both floors, looking north. */
const ALONG: SectionLine = { from: { x: -2, y: 3 }, to: { x: 14, y: 3 }, toward: 'left' }

describe('a living floor whose slab lies inside the garage under it', () => {
  it('names both floors, the garage and the clear height left, once, on the living floor', () => {
    const issues = found(chalet())
    expect(issues.map((i) => [i.code, i.id, i.severity])).toEqual([['floor/slab-in-storey', 'living', 'warning']])
    expect(issues[0]!.message).toContain('The slab of floor "Living level", at 1.35 m with its underside at 1.10 m, lies inside the storey of "Garage level" below it')
    expect(issues[0]!.message).toContain('"Garage" has 1.10 m clear under it, not 2.60 m')
  })

  it('says it where the garage room states its own height and its walls stop under the slab', () => {
    const plan = chalet({ garageWalls: 1.1, garageRoom: 2.6 })
    const issues = found(plan)
    expect(issues).toHaveLength(1)
    expect(issues[0]!.message).toContain('"Garage" has 1.10 m clear under it, not 2.60 m')
  })

  it('draws the garage in a section up to the slab, and lists it', () => {
    const section = planSection(chalet(), ALONG)
    const garage = section.rooms.find((r) => r.room === 'g-room')!
    expect(garage.height).toBeCloseTo(1.1, 6)
    expect(garage.slab).toEqual({ floor: 'living', height: 2.6 })
    const living = section.rooms.find((r) => r.room === 'l-room')!
    expect(living.height).toBeCloseTo(2.6, 6)
    expect(living.slab).toBeUndefined()
    const note = section.assumed.find((a) => a.kind === 'room-height' && a.ids.includes('g-room') && a.words.includes('slab'))!
    expect(note.words).toBe('A room cut stands under the slab of a floor that lies inside its storey, so it is drawn up to that slab: "Garage".')
  })
})

describe('floors that stand on each other', () => {
  it('says nothing for a living floor on top of the garage, its walls stated floor to floor into the slab', () => {
    // The garage's walls 2.60 m; the living floor at 2.60 m, on a 0.25 m slab that stops in them.
    const plan = chalet({ living: 2.6 })
    expect(found(plan)).toEqual([])
    const garage = planSection(plan, ALONG).rooms.find((r) => r.room === 'g-room')!
    expect(garage.slab).toBeUndefined()
  })

  it('says nothing for two halves of a split level that only share a wall', () => {
    expect(found(chalet({ livingFrom: 8 }))).toEqual([])
  })

  it('says nothing for a plan that states no elevation', () => {
    const plan = chalet()
    const byLevel: FloorPlan = { ...plan, floors: plan.floors!.map((f) => ({ id: f.id, name: f.name, level: f.level })) }
    expect(found(byLevel)).toEqual([])
  })
})

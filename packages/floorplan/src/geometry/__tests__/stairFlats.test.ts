/**
 * LVL-44: a stair's pieces may be in different flats, or in the common parts, floor by floor. A
 * stair room is counted with the one below only when both have one owner; a room of another owner
 * is a stair of its own, counted on its own floor, in its own flat.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan, Opening, Room, Wall } from '../plan'
import { door, exterior, room, wall } from '../../test-support/plans'
import { FLAT_AREA_RULE, planAreaFigures, type FloorAreaFigures } from '../areas'

/**
 * A house of three floors of 8 × 4 m, each with a stair room 2 m wide between two partitions at
 * x 3 to 5, one over the other. Outside walls 0.2 m, partitions 0.1 m: each stair room is
 * 1.9 × 3.8 m inside, each room beside it 2.85 × 3.8 m.
 */
function house(flats?: FloorPlan['flats'], use: 'stair' | 'lift' = 'stair'): FloorPlan {
  const floors = [0, 1, 2].map((i) => ({ id: `f${i}`, name: `Level ${i}`, level: 2.8 * i }))
  const walls: Wall[] = []
  const rooms: Room[] = []
  const openings: Opening[] = []
  for (const { id: f } of floors) {
    const on = { floor: f }
    walls.push(
      exterior(`${f}-s1`, [0, 0], [3, 0], on),
      exterior(`${f}-s2`, [3, 0], [5, 0], on),
      exterior(`${f}-s3`, [5, 0], [8, 0], on),
      exterior(`${f}-e`, [8, 0], [8, 4], on),
      exterior(`${f}-n3`, [8, 4], [5, 4], on),
      exterior(`${f}-n2`, [5, 4], [3, 4], on),
      exterior(`${f}-n1`, [3, 4], [0, 4], on),
      exterior(`${f}-w`, [0, 4], [0, 0], on),
      wall(`${f}-pa`, [3, 0], [3, 4], on),
      wall(`${f}-pb`, [5, 0], [5, 4], on)
    )
    rooms.push(
      { ...room(`${f}-west`, 'West room', [`${f}-s1`, `${f}-pa`, `${f}-n1`, `${f}-w`], f), use: 'living' },
      { ...room(`${f}-stair`, 'Stair', [`${f}-s2`, `${f}-pb`, `${f}-n2`, `${f}-pa`], f), use },
      { ...room(`${f}-east`, 'East room', [`${f}-s3`, `${f}-e`, `${f}-n3`, `${f}-pb`], f), use: 'bedroom' }
    )
    openings.push(door(`${f}-da`, `${f}-pa`, 1.5), door(`${f}-db`, `${f}-pb`, 1.5))
  }
  openings.push(door('front', 'f0-s1', 1))
  return { version: '1', units: 'm', floors, walls, rooms, openings, ...(flats === undefined ? {} : { flats }) }
}

const STAIR = 1.9 * 3.8
const ROOM = 2.85 * 3.8
const stairOf = (f: FloorAreaFigures) => f.rooms.find((r) => r.id === `${f.floor}-stair`)!

/** A flat on the ground floor, and a duplex over it that holds its own stair rooms; the ground floor's stair is common. */
const SPLIT: FloorPlan['flats'] = [
  { id: 'ground', name: 'Ground flat', rooms: ['f0-west', 'f0-east'] },
  { id: 'duplex', name: 'Duplex', rooms: ['f1-west', 'f1-stair', 'f1-east', 'f2-west', 'f2-stair', 'f2-east'] },
]

describe('LVL-44 a stair whose flights are in different flats', () => {
  const areas = planAreaFigures(house(SPLIT))
  const [f0, f1, f2] = areas.floors

  it('counts the duplex\'s own flight in the duplex, on the floor it rises from', () => {
    expect(stairOf(f0!).countedWith).toBeUndefined()
    expect(stairOf(f1!).countedWith).toBeUndefined()
    expect(stairOf(f1!).ownStair).toEqual({ floor: 'f0', room: 'f0-stair', owner: 'duplex', belowOwner: null })
    // The top stair room is in the duplex too, so it is counted with the duplex's stair below it.
    expect(stairOf(f2!).countedWith).toEqual({ floor: 'f1', room: 'f1-stair' })
    expect(stairOf(f2!).ownStair).toBeUndefined()
    expect(f1!.byUse['stair']).toBeCloseTo(STAIR, 9)
    expect(f2!.overStairs).toBeCloseTo(STAIR, 9)
    const duplex = areas.flats.find((flat) => flat.id === 'duplex')!
    expect(duplex.rooms).toContain('f1-stair')
    expect(duplex.byFloor['f1']).toBeCloseTo(2 * ROOM + STAIR, 9)
    expect(duplex.notCounted).toEqual([{ id: 'f2-stair', why: 'stair-below' }])
    // The common stair stays in the common parts; flats and common parts add up to the net.
    expect(areas.notInFlats).toBeCloseTo(STAIR, 9)
    expect(areas.net.area).toBeCloseTo(6 * ROOM + 2 * STAIR, 9)
    expect(sumFlats(areas) + areas.notInFlats).toBeCloseTo(areas.net.area!, 9)
  })

  it('says why, naming both stair rooms and who each is in', () => {
    expect(areas.notes).toContain(
      `"Stair" on "Level 1" is in the flat "Duplex" and the stair "Stair" under it on "Level 0" is in the common parts: they are two stairs, ` +
        `so its ${STAIR.toFixed(2)} m² counts in the net on "Level 1", in the flat "Duplex", and the stair below counts on its own floor.`
    )
    // The duplex's top stair room rises from its own stair room on Level 1, not from the common one.
    expect(areas.notes.filter((note) => note.includes('rises through'))).toEqual([
      `"Stair" on "Level 1" is a stair that rises through the stair room over it ("Level 2"): its floor is counted once, there, so ${STAIR.toFixed(2)} m² over it is in no net figure; the gross figures still hold it.`,
    ])
    expect(FLAT_AREA_RULE).toContain('a stair room in another flat than the stair room below it')
  })

  it('lists each stair room with its flat and the room the net counts it in', () => {
    expect(areas.stairs).toEqual([
      { kind: 'room', id: 'f0-stair', name: 'Stair', floor: 'f0', flat: null, area: expect.closeTo(STAIR, 9), countedIn: { floor: 'f0', room: 'f0-stair', flat: null } },
      { kind: 'room', id: 'f1-stair', name: 'Stair', floor: 'f1', flat: 'duplex', area: expect.closeTo(STAIR, 9), countedIn: { floor: 'f1', room: 'f1-stair', flat: 'duplex' } },
      { kind: 'room', id: 'f2-stair', name: 'Stair', floor: 'f2', flat: 'duplex', area: expect.closeTo(STAIR, 9), countedIn: { floor: 'f1', room: 'f1-stair', flat: 'duplex' } },
    ])
  })

  it('gives each stair the plan states the flat of the room it leaves from', () => {
    const plan: FloorPlan = {
      ...house(SPLIT),
      stairs: [
        { id: 'common-flight', from: 'f0', to: 'f1', width: 0.9, run: [[4, 0.3], [4, 3.7]] },
        { id: 'duplex-flight', from: 'f1', to: 'f2', width: 0.9, run: [[4, 0.3], [4, 3.7]] },
      ],
    }
    const flights = (planAreaFigures(plan).stairs ?? []).filter((piece) => piece.kind === 'flight')
    expect(flights.map(({ id, floor, room, flat, countedIn }) => ({ id, floor, room, flat, countedIn }))).toEqual([
      { id: 'common-flight', floor: 'f0', room: 'f0-stair', flat: null, countedIn: { floor: 'f0', room: 'f0-stair', flat: null } },
      { id: 'duplex-flight', floor: 'f1', room: 'f1-stair', flat: 'duplex', countedIn: { floor: 'f1', room: 'f1-stair', flat: 'duplex' } },
    ])
    for (const flight of flights) expect(flight.area).toBeGreaterThan(0)
  })

  it('reads a lift shaft of two owners as two shafts the same way', () => {
    const lift = planAreaFigures(house(SPLIT, 'lift'))
    expect(stairOf(lift.floors[1]!).countedWith).toBeUndefined()
    expect(lift.notes.some((note) => note.includes('they are two shafts'))).toBe(true)
    // Lift rooms are counted by the same rule, but only stairs are listed.
    expect(lift.stairs).toBeUndefined()
  })
})

describe('LVL-44 a stair of one owner is still counted once', () => {
  it('counts the stack on the floor it rises from when every stair room is in the common parts', () => {
    const areas = planAreaFigures(house([
      { id: 'ground', rooms: ['f0-west', 'f0-east'] },
      { id: 'upper', rooms: ['f1-west', 'f1-east', 'f2-west', 'f2-east'] },
    ]))
    for (const f of areas.floors.slice(1)) {
      expect(stairOf(f).countedWith).toEqual({ floor: 'f0', room: 'f0-stair' })
      expect(stairOf(f).ownStair).toBeUndefined()
    }
    expect(areas.notInFlats).toBeCloseTo(STAIR, 9)
    expect(areas.notes.some((note) => note.includes('two stairs'))).toBe(false)
  })

  it('counts the stack once in a house whose every stair room is in one flat', () => {
    const areas = planAreaFigures(house([{ id: 'house', rooms: house().rooms.map((r) => r.id) }]))
    expect(stairOf(areas.floors[2]!).countedWith).toEqual({ floor: 'f0', room: 'f0-stair' })
    expect(areas.flats[0]!.net).toBeCloseTo(6 * ROOM + STAIR, 9)
  })

  it('measures a plan with no flats as before, and lists no stairs', () => {
    const areas = planAreaFigures(house())
    expect(stairOf(areas.floors[1]!).countedWith).toEqual({ floor: 'f0', room: 'f0-stair' })
    expect(areas.stairs).toBeUndefined()
  })
})

function sumFlats(areas: ReturnType<typeof planAreaFigures>): number {
  return areas.flats.reduce((a, flat) => a + flat.net, 0)
}

/**
 * CNT-65: seat rows laid out along a room's edge, with aisles. The counts are worked out by hand
 * for a hall 20 × 12 m inside (walls 0.2 m thick on the lines x 0 and 20.2, y 0 and 12.2).
 */
import { describe, expect, it } from 'vitest'
import { itemFootprint, validatePlan, type Item } from '@ongrid/floorplan/geometry'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planSeating } from '../../quantities/seats'
import { surveyPlan } from '../../quantities/survey'
import { readingAfter } from '../edits'
import { EditRefused } from '../refused'
import { laySeats, type SeatRowsRequest } from '../seatRows'

interface Extra {
  seats: number
  group: string
  first: string
  last: string
  rows: number
  perRow: number[]
  blocks: number
  removed: number
  leftOut: { door: number; column: number; item: number }
  counts: { room: { id: string; seats: number }; floor: { id: string; seats: number }; plan: number }
}

type Wall = Record<string, unknown>
const wall = (id: string, start: number[], end: number[], more: Record<string, unknown> = {}): Wall => ({ id, start, end, thickness: 0.2, height: 4, kind: 'exterior', ...more })

function hall(extra: Record<string, unknown> = {}, north: Wall = wall('n', [20.2, 12.2], [0, 12.2])): FloorPlan {
  return parseFloorPlan({
    version: '1',
    walls: [wall('s', [0, 0], [20.2, 0]), wall('e', [20.2, 0], [20.2, 12.2]), north, wall('w', [0, 12.2], [0, 0])],
    rooms: [{ id: 'hall', name: 'Hall', boundary: ['s', 'e', 'n', 'w'], use: 'assembly' }],
    openings: [],
    ...extra,
  })
}

/** The worked-out set-out: 0.5 × 0.6 m seats, rows 1 m apart, one 1 m aisle, 0.5 m from the walls, 2 m from the front. */
const SET_OUT: Partial<SeatRowsRequest> = { seatWidth: 0.5, seatDepth: 0.6, rowSpacing: 1, aisles: 1, aisle: 1, sideClear: 0.5, frontClear: 2 }

function lay(plan: FloorPlan, request: Partial<SeatRowsRequest>) {
  const patch = laySeats(surveyPlan(plan), { room: 'hall', ...request })
  return { patch, extra: patch.extra as unknown as Extra, after: readingAfter(plan, patch) }
}

const seatsOf = (plan: FloorPlan): Item[] => (plan.items ?? []).filter((item) => item.kind === 'seat')
const seatIssues = (plan: FloorPlan) => {
  const ids = new Set(seatsOf(plan).map((s) => s.id))
  return validatePlan(plan).issues.filter((issue) => ids.has(issue.id))
}

describe('seat rows along a straight edge', () => {
  it('fits the count worked out by hand, in blocks either side of the aisle, numbered from the front and the left', () => {
    const { patch, extra, after } = lay(hall(), { front: 'north', ...SET_OUT })
    // Along 20 m less 0.5 m each end: two blocks of 9.5 m less half the aisle, 18 seats each.
    // Away from the north wall: the first row's back 2.6 m in, rows 1 m apart, the last back 0.5 m off the south wall: 9 rows.
    expect(extra).toMatchObject({ seats: 324, rows: 9, blocks: 2, group: 'hall-seat', first: 'hall-seat-1-1', last: 'hall-seat-9-36' })
    expect(extra.perRow).toEqual(Array(9).fill(36))
    const seats = seatsOf(after)
    expect(seats).toHaveLength(324)
    // Every seat faces north, the first row's front 2 m from the north wall's face, the west seat first.
    expect(seats.every((s) => (s.turn ?? 0) === 0 && s.size[0] === 0.5 && s.size[1] === 0.6)).toBe(true)
    const first = seats.find((s) => s.id === 'hall-seat-1-1')!
    expect(first.at[0]).toBeCloseTo(0.85)
    expect(first.at[1] + 0.3).toBeCloseTo(10.1)
    // The aisle: 1 m between the 18th and the 19th seat of every row, lined up row behind row.
    for (let row = 1; row <= 9; row++) {
      const a = seats.find((s) => s.id === `hall-seat-${row}-18`)!
      const b = seats.find((s) => s.id === `hall-seat-${row}-19`)!
      expect(b.at[0] - 0.25 - (a.at[0] + 0.25)).toBeCloseTo(1)
      expect(a.at[0]).toBeCloseTo(9.35)
    }
    expect(patch.said.join('\n')).toContain('Laid out 324 seats in room "Hall", facing north: 9 rows, 36 to 36 a row, 1 aisle across them (2 blocks a row)')
    expect(patch.said.join('\n')).toContain('Seats now: 324 in room "Hall", 324 on floor "ground", 324 in the plan')
    expect(extra.counts).toEqual({ room: { id: 'hall', seats: 324 }, floor: { id: 'ground', seats: 324 }, plan: 324 })
    expect(seatIssues(after)).toEqual([])
  })

  it('counts the same as grid_measure what=seats, per room and per floor', () => {
    const { extra, after } = lay(hall(), { front: 'south', ...SET_OUT })
    const counted = planSeating(surveyPlan(after))
    expect(counted.rooms.get('hall')?.seats).toBe(extra.counts.room.seats)
    expect(counted.floors.get('ground')?.seats).toBe(extra.counts.floor.seats)
    expect(counted.plan.seats).toBe(extra.counts.plan)
    // Facing south, the seats are turned round.
    expect(seatsOf(after).every((s) => s.turn === 180)).toBe(true)
  })

  it('lays the rows along a wall the same as along the side it stands on', () => {
    const side = lay(hall(), { front: 'north', ...SET_OUT }).extra
    const byWall = lay(hall(), { wall: 'n', ...SET_OUT }).extra
    expect(byWall.seats).toBe(side.seats)
    expect(byWall.perRow).toEqual(side.perRow)
  })

  it('says each figure it chose as Grid\'s own, not a code\'s', () => {
    const { patch, extra, after } = lay(hall(), { front: 'west' })
    const guessed = (patch.guessed ?? []).join(' ')
    expect(guessed).toContain('rows 0.90 m apart, back to back, Grid\'s own figure, not a code\'s')
    expect(guessed).toContain('1.20 m kept clear between the seats and the walls, Grid\'s own figure')
    expect(guessed).toContain('the first row\'s front 2.00 m from the edge, Grid\'s own figure')
    expect(guessed).toContain('seats 0.50 × 0.60 m, the library\'s "seat"')
    expect(extra.seats).toBeGreaterThan(0)
    expect(seatsOf(after).every((s) => s.turn === 90)).toBe(true)
    expect(seatIssues(after)).toEqual([])
  })

  it('keeps clear of a door\'s floor and a column, and says what it left out', () => {
    const plan = hall({
      openings: [{ id: 'd1', wall: 'w', type: 'door', offset: 5, width: 1, height: 2.1 }],
      columns: [{ id: 'c1', shape: 'square', width: 0.6, at: [10.1, 6] }],
    })
    const { extra, after, patch } = lay(plan, { front: 'north', ...SET_OUT, aisles: 0 })
    expect(extra.leftOut.door).toBeGreaterThan(0)
    expect(extra.leftOut.column).toBeGreaterThan(0)
    expect(patch.said.join('\n')).toMatch(/Left out: \d+ for the floor kept clear in front of a door, \d+ for a column\./)
    expect(seatIssues(after)).toEqual([])
  })

  it('stops at the rows and the seats asked for', () => {
    expect(lay(hall(), { front: 'north', ...SET_OUT, rows: 3 }).extra).toMatchObject({ rows: 3, seats: 108 })
    expect(lay(hall(), { front: 'north', ...SET_OUT, count: 50 }).extra).toMatchObject({ seats: 50, last: 'hall-seat-2-14' })
  })

  it('replaces the group laid out again, and the counts leave the old seats out', () => {
    const once = lay(hall(), { front: 'north', ...SET_OUT }).after
    const { extra, after, patch } = lay(once, { front: 'north', ...SET_OUT, rowSpacing: 1.2 })
    expect(extra.removed).toBe(324)
    expect(seatsOf(after)).toHaveLength(extra.seats)
    expect(extra.counts.plan).toBe(extra.seats)
    expect(patch.said[0]).toMatch(/^Laid out again \(replacing 324\)/)
  })
})

describe('seat rows round a centre', () => {
  it('curves the rows round a point outside the room, every seat facing it and none standing in another', () => {
    const centre = [10.1, 16] as const
    const { extra, after } = lay(hall(), { centre, radius: 5, seatWidth: 0.5, seatDepth: 0.6, rowSpacing: 0.9, aisles: 2, aisle: 1.2, sideClear: 0.5 })
    expect(extra.seats).toBeGreaterThan(100)
    expect(extra.blocks).toBe(3)
    const seats = seatsOf(after)
    for (const seat of seats) {
      const t = ((seat.turn ?? 0) * Math.PI) / 180
      const facing = { x: -Math.sin(t), y: Math.cos(t) }
      const to = { x: centre[0] - seat.at[0], y: centre[1] - seat.at[1] }
      expect((facing.x * to.x + facing.y * to.y) / Math.hypot(to.x, to.y)).toBeCloseTo(1, 6)
    }
    // A row further out holds more seats than the first, until the room's sides cut it.
    expect(Math.max(...extra.perRow)).toBeGreaterThan(extra.perRow[0]!)
    expect(seatIssues(after)).toEqual([])
  })

  it('rings a point inside the room with rows all round it', () => {
    const { extra, after } = lay(hall(), { centre: [10.1, 6.1], radius: 2, rows: 3, seatWidth: 0.5, seatDepth: 0.6, rowSpacing: 0.9, sideClear: 0.5 })
    // Each ring holds the seats whose front corners touch round it: 2π over twice atan(0.25 / r).
    const ring = (r: number) => Math.floor((2 * Math.PI) / (2 * Math.atan(0.25 / r)) + 1e-9)
    expect(extra.perRow).toEqual([ring(2), ring(2.9), ring(3.8)])
    expect(seatIssues(after)).toEqual([])
  })

  it('follows a curved wall, round its centre', () => {
    const half = (Math.atan2(7.8, 10.1) * 180) / Math.PI
    const curved = wall('n', [20.2, 12.2], [0, 12.2], { arc: { centre: [10.1, 20], sweep: -(180 - 2 * half) } })
    const { extra, after, patch } = lay(hall({}, curved), { wall: 'n', ...SET_OUT })
    expect(extra.seats).toBeGreaterThan(100)
    expect(patch.said[0]).toContain('round wall "n"\'s curve')
    // Every seat's front stands at least 2 m from the wall's face, 12.76 m + 0.1 m from its centre.
    const radius = Math.hypot(10.1, 7.8) + 0.1 + 2
    for (const seat of seatsOf(after)) {
      for (const p of itemFootprint(seat)) expect(Math.hypot(p.x - 10.1, p.y - 20)).toBeGreaterThan(radius - 1e-6)
    }
    expect(seatIssues(after)).toEqual([])
  })
})

describe('what it refuses', () => {
  const refused = (request: Partial<SeatRowsRequest>, plan = hall()) => {
    try {
      laySeats(surveyPlan(plan), { room: 'hall', ...request })
    } catch (error) {
      expect(error).toBeInstanceOf(EditRefused)
      return (error as Error).message
    }
    throw new Error('not refused')
  }

  it('asks for one edge', () => {
    expect(refused({})).toContain('Give the edge the rows follow and face')
    expect(refused({ front: 'north', centre: [1, 1] })).toContain('Give one edge for the rows')
    expect(refused({ front: 'north', radius: 3 })).toContain('give centre too')
  })

  it('names a room, a wall or a spacing that cannot be', () => {
    expect(() => laySeats(surveyPlan(hall()), { room: 'hal', front: 'north' })).toThrow('Did you mean "hall"?')
    expect(refused({ wall: 'nn' })).toContain('The plan has no wall "nn"')
    expect(refused({ front: 'north', rowSpacing: 0.5 })).toContain('closer than a seat is deep')
    expect(refused({ front: 'north', sideClear: 7 })).toContain('No seat fits in room "Hall"')
  })

  it('refuses a group whose ids another part has', () => {
    const plan = hall({ items: [{ id: 'hall-seat-1-1', kind: 'chair', at: [1, 1], size: [0.5, 0.5], height: 0.9 }] })
    // The chair is not the group's own (it is no seat of a layout), but its id is the group's: replaced, as a group laid again is.
    expect(lay(plan, { front: 'north', ...SET_OUT }).extra.removed).toBe(1)
    const walled = parseFloorPlan({ ...hall(), walls: [...hall().walls.map((w) => (w.id === 's' ? { ...w, id: 'hall-seat-1-1' } : w))], rooms: [{ id: 'hall', name: 'Hall', boundary: ['hall-seat-1-1', 'e', 'n', 'w'], use: 'assembly' }] })
    expect(refused({ front: 'north', ...SET_OUT }, walled)).toContain('is taken by')
  })
})

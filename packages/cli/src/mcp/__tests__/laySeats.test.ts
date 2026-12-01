/**
 * CNT-65: "fill the hall with seats facing the stage, two aisles" in one call: two thousand seats
 * written as one group, counted per room and per floor, and laid out again in curved rows.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

/** A hall 40 × 30 m inside, its stage end the north wall. */
function hall(): unknown {
  const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.2, height: 12, kind: 'exterior' })
  return {
    version: '1',
    walls: [wall('s', [0, 0], [40.2, 0]), wall('e', [40.2, 0], [40.2, 30.2]), wall('n', [40.2, 30.2], [0, 30.2]), wall('w', [0, 30.2], [0, 0])],
    rooms: [{ id: 'stalls', name: 'Stalls', boundary: ['s', 'e', 'n', 'w'], use: 'auditorium' }],
    openings: [],
  }
}

let b: Bench
beforeAll(() => {
  b = bench({ 'plan.json': hall() })
})
afterAll(() => b.close())

async function ok(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_lay_seats', args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

interface Data {
  seats: number
  rows: number
  blocks: number
  first: string
  last: string
  counts: { room: { id: string; seats: number }; floor: { id: string; seats: number }; plan: number }
}

describe('grid_lay_seats', () => {
  it('lays out over two thousand seats in one call, in blocks between two aisles, and counts them per room and floor', async () => {
    const reply = await ok({ room: 'stalls', front: 'north', aisles: 2, out: 'straight.json' })
    const data = reply.data as unknown as Data
    // Across 40 m less 1.2 m each end, three blocks of 12.53 m between two 1.2 m aisles: 23, 22 and 23 seats of 0.5 m.
    // From 2 m off the stage to 1.2 m off the back wall at 0.9 m a row: 30 rows.
    expect(data).toMatchObject({ seats: 2040, rows: 30, blocks: 3, first: 'stalls-seat-1-1', last: 'stalls-seat-30-68' })
    expect(data.counts).toEqual({ room: { id: 'stalls', seats: 2040 }, floor: { id: 'ground', seats: 2040 }, plan: 2040 })
    expect(reply.text).toContain('Laid out 2040 seats in room "Stalls", facing north: 30 rows')
    const seats = await b.call('grid_measure', { plan: 'straight.json', what: 'seats' })
    expect(seats.text).toContain('2040 seats')
  }, 120_000)

  it('lays the rows out again curved round the stage, replacing the group', async () => {
    const reply = await ok({ plan: 'straight.json', room: 'stalls', centre: '20.1,36', radius: 8, aisles: 2, out: 'curved.json' })
    const data = reply.data as unknown as Data & { removed: number }
    expect(data.removed).toBe(2040)
    expect(data.seats).toBeGreaterThan(1000)
    expect(data.counts.plan).toBe(data.seats)
    expect(reply.text).toContain('round 20.10,36.00')
  }, 120_000)

  it('refuses a centre that is no point, and a call with no edge', async () => {
    const bad = await b.call('grid_lay_seats', { room: 'stalls', centre: 'stage' })
    expect(bad.isError).toBe(true)
    expect(bad.text).toContain('centre takes a point written x,y')
    const none = await b.call('grid_lay_seats', { room: 'stalls' })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('Give the edge the rows follow and face')
  })
})

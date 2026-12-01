/**
 * ARE-118: grid_fields, grid_find and grid_count ask of the plan's parking bays, and grid_measure
 * what=between measures from one, and grid_check names a bay in a wall or in front of a doorway.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const wall = (id: string, start: [number, number], end: [number, number], kind = 'exterior') => ({ id, start, end, thickness: 0.3, height: 3, kind, floor: 'B1' })

/** A car park 20 m by 12 m with a store in its south-east corner, four bays and one across the north wall. */
const PLAN = {
  floors: [{ id: 'B1', name: 'Basement', level: -1, elevation: -3 }],
  walls: [
    wall('s1', [0, 0], [15, 0]),
    wall('s2', [15, 0], [20, 0]),
    wall('e1', [20, 0], [20, 4]),
    wall('e2', [20, 4], [20, 12]),
    wall('n', [20, 12], [0, 12]),
    wall('w', [0, 12], [0, 0]),
    wall('store-w', [15, 0], [15, 4], 'interior'),
    wall('store-n', [15, 4], [20, 4], 'interior'),
  ],
  rooms: [
    { id: 'park', name: 'Car park', use: 'parking', floor: 'B1', boundary: ['s1', 'store-w', 'store-n', 'e2', 'n', 'w'] },
    { id: 'store', name: 'Store', use: 'storage', floor: 'B1', boundary: ['s2', 'e1', 'store-n', 'store-w'] },
  ],
  openings: [{ id: 'd-store', wall: 'store-n', type: 'door', offset: 2, width: 1, height: 2.1, sill: 0 }],
  bays: [
    { id: 'p1', number: '1', at: [1.5, 2.7], width: 2.5, length: 5, floor: 'B1', kind: 'ev' },
    { id: 'p2', number: '2', at: [4, 2.7], width: 2.5, length: 5, floor: 'B1', kind: 'ev' },
    { id: 'p3', number: '3', at: [6.5, 2.7], width: 2.5, length: 5, floor: 'B1', kind: 'accessible' },
    { id: 'p4', at: [9, 2.7], width: 2.5, length: 5, floor: 'B1' },
    { id: 'p5', number: '5', at: [10, 11], width: 2.5, length: 5, floor: 'B1' },
  ],
}

let b: Bench
type Rec = Record<string, unknown>
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
const counts = (reply: Reply): Record<string, number> =>
  Object.fromEntries((reply.data as { groups: { value: unknown; count: number }[] }).groups.map((g) => [String(g.value), g.count]))

beforeAll(() => {
  b = bench({ 'car.json': PLAN })
})
afterAll(() => b.close())

describe('bays asked of as parts (ARE-118)', () => {
  it('lists the bays and their fields in grid_fields', async () => {
    const reply = await ok('grid_fields', { plan: 'car.json', kind: ['bay'] })
    const data = reply.data as { kinds: { kind: string; count: number }[]; fields: { name: string }[] }
    expect(data.kinds).toEqual([{ kind: 'bay', count: 5 }])
    expect(data.fields.map((f) => f.name)).toEqual(expect.arrayContaining(['number', 'bay kind', 'width', 'length', 'turn', 'room', 'rooms', 'room use', 'room name']))
  })

  it('finds the EV bays, with their numbers and room', async () => {
    const reply = await ok('grid_find', { plan: 'car.json', kind: ['bay'], where: ['bay kind = ev'], fields: ['number', 'room name', 'width'] })
    expect((reply.data as { rows: Rec[] }).rows).toEqual([
      { id: 'p1', number: '1', 'room name': 'Car park', width: 2.5 },
      { id: 'p2', number: '2', 'room name': 'Car park', width: 2.5 },
    ])
    expect(reply.text).toContain('Found 2 bays')
  })

  it('counts the bays by kind, a bay that states none as standard, and finds those in a room', async () => {
    expect(counts(await ok('grid_count', { plan: 'car.json', kind: ['bay'], by: 'bay kind' }))).toEqual({ ev: 2, standard: 2, accessible: 1 })
    const inPark = await ok('grid_find', { plan: 'car.json', kind: ['bay'], room: 'park' })
    expect((inPark.data as { ids: string[] }).ids).toEqual(['p1', 'p2', 'p3', 'p4', 'p5'])
    const unnumbered = await ok('grid_find', { plan: 'car.json', kind: ['bay'], where: ['number is missing'] })
    expect((unnumbered.data as { ids: string[] }).ids).toEqual(['p4'])
  })

  it('leaves the bays out of a question about other kinds', async () => {
    const reply = await ok('grid_count', { plan: 'car.json', kind: ['room'] })
    expect((reply.data as { total: { count: number } }).total.count).toBe(2)
  })
})

describe('a bay measured from (ARE-118)', () => {
  it('measures from a bay to a wall between their edges', async () => {
    const reply = await ok('grid_measure', { plan: 'car.json', what: 'between', from: 'p4', to: 'store-w' })
    // p4 runs to x = 10.25; the store's wall's face is at x = 14.85.
    expect((reply.data as { answer: { distance: number; from: Rec } }).answer.distance).toBeCloseTo(4.6, 6)
    expect((reply.data as { answer: { from: Rec } }).answer.from).toEqual({ kind: 'bay', id: 'p4' })
    expect(reply.text).toContain('From bay "p4" to wall "store-w"')
  })

  it('names a bay by its number, and measures between two bays', async () => {
    const reply = await ok('grid_measure', { plan: 'car.json', what: 'between', from: 'p1', to: 'p3' })
    expect((reply.data as { answer: { distance: number } }).answer.distance).toBeCloseTo(2.5, 6)
    expect(reply.text).toContain('bay "1" ("p1")')
  })
})

describe('a bay in a wall in the check (ARE-118)', () => {
  it('names the bay across the north wall', async () => {
    const reply = await ok('grid_check', { plan: 'car.json', full: true })
    const data = JSON.stringify(reply.data)
    expect(data).toContain('"plan/bay-in-wall"')
    expect(data).toContain('Bay \\"5\\" (\\"p5\\") reaches 0.30 m into wall \\"n\\"')
  })
})

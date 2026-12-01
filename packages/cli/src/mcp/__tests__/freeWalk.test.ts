/**
 * ARE-99: grid_measure's free-floor route, its walk along a room's walls and its map of the ways,
 * through the tool server.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

const wall = (id: string, start: [number, number], end: [number, number], thickness = 0.2): Record<string, unknown> => ({ id, start, end, thickness, height: 3, kind: thickness >= 0.2 ? 'exterior' : 'interior' })
const door = (id: string, on: string, offset: number, sill = 0): Record<string, unknown> => ({ id, wall: on, type: 'door', offset, width: 0.9, sill, height: 2.1, hinge: 'start', swing: 'left' })

/** A store 20 m by 10 m with a rack between its two doors, and an office off it to the west. */
const STORE = {
  version: '1',
  units: 'm',
  walls: [wall('s', [0, 0], [20, 0]), wall('e', [20, 0], [20, 10]), wall('n', [20, 10], [0, 10]), wall('w', [0, 10], [0, 0], 0.1), wall('os', [-4, 0], [0, 0]), wall('on', [0, 10], [-4, 10]), wall('ow', [-4, 10], [-4, 0])],
  rooms: [
    { id: 'store', name: 'Store', use: 'storage', boundary: ['s', 'e', 'n', 'w'] },
    { id: 'office', name: 'Office', use: 'office', boundary: ['os', 'w', 'on', 'ow'] },
  ],
  openings: [door('d-office', 'w', 4.55, 0.03), door('d-dock', 'e', 4.55)],
  items: [{ id: 'rack-1', kind: 'rack', at: [10, 5], size: [1, 8], height: 2 }],
}

describe('grid_measure with walk "free floor" (ARE-99)', () => {
  let b: Bench
  afterEach(() => b?.close())

  it('walks from a door to a door round the rack, with the line, the doorways and the sill', async () => {
    b = bench({ 'store.json': STORE })
    const reply = await b.call('grid_measure', { plan: 'store.json', what: 'route', walk: 'free floor', from: 'office', to: 'd-dock' })
    expect(reply.isError).toBe(false)
    const answer = reply.data!['answer'] as { found: boolean; length: number; path: unknown[]; around: string[]; doorways: { via: string }[]; steps: { at: string; kind: string; height: number }[] }
    expect(answer.found).toBe(true)
    expect(answer.around).toEqual(['rack-1'])
    expect(answer.doorways.map((d) => d.via)).toEqual(['d-office'])
    expect(answer.steps).toEqual([{ at: 'd-office', kind: 'sill', height: 0.03, up: null }])
    expect(answer.path.length).toBeGreaterThan(3)
    expect(reply.text).toContain('Round: "rack-1"')
    expect(reply.text).toContain('a sill of')
    expect(reply.text).toContain('The line walked:')
  })

  it('with a step limit the office door is not used and there is no way, said so', async () => {
    b = bench({ 'store.json': STORE })
    const reply = await b.call('grid_measure', { plan: 'store.json', what: 'route', walk: 'free floor', from: 'office', to: 'outside', step_limit: 0.02 })
    expect(reply.isError).toBe(false)
    expect((reply.data!['answer'] as { found: boolean }).found).toBe(false)
    expect(reply.text).toContain('Not used: "d-office"')
  })

  it('to a point, and the nearest way out by the walk', async () => {
    b = bench({ 'store.json': STORE })
    const toPoint = await b.call('grid_measure', { plan: 'store.json', what: 'route', walk: 'free floor', x: 2, y: 0.5, to_x: 18, to_y: 0.5 })
    expect((toPoint.data!['answer'] as { length: number }).length).toBeCloseTo(16, 6)
    const out = await b.call('grid_measure', { plan: 'store.json', what: 'route', walk: 'free floor', x: 18, y: 5, to: 'outside' })
    expect((out.data!['answer'] as { exit: string }).exit).toBe('d-dock')
  })

  it('refuses its arguments without walk "free floor", and on another measure', async () => {
    b = bench({ 'store.json': STORE })
    const plain = await b.call('grid_measure', { plan: 'store.json', what: 'route', room: 'office', to: 'outside', step_limit: 0.02 })
    expect(plain.isError).toBe(true)
    expect(plain.text).toContain('walk "free floor"')
    const other = await b.call('grid_measure', { plan: 'store.json', what: 'room', room: 'office', to_x: 1, to_y: 1 })
    expect(other.isError).toBe(true)
  })

  it('the route without walk answers as it always did', async () => {
    b = bench({ 'store.json': STORE })
    const reply = await b.call('grid_measure', { plan: 'store.json', what: 'route', room: 'office', to: 'store' })
    expect(reply.isError).toBe(false)
    expect((reply.data!['answer'] as { walk?: string }).walk).toBeUndefined()
  })
})

describe('grid_measure along_walls (ARE-99)', () => {
  let b: Bench
  afterEach(() => b?.close())

  it('walks the office round at 0.5 m from its walls', async () => {
    b = bench({ 'store.json': STORE })
    const reply = await b.call('grid_measure', { plan: 'store.json', what: 'route', room: 'office', along_walls: 0.5 })
    expect(reply.isError).toBe(false)
    const answer = reply.data!['answer'] as { loops: { length: number; path: unknown[] }[] }
    // The office's floor is 3.85 m by 9.8 m: set in 0.5 m all round, 2.85 by 8.8.
    expect(answer.loops).toHaveLength(1)
    expect(answer.loops[0]!.length).toBeCloseTo(2 * (2.85 + 8.8), 3)
    expect(answer.loops[0]!.path).toHaveLength(4)
  })

  it('keeps clear of the rack too: 0.9 m past its ends is too narrow at 0.5 m, so the store is two loops', async () => {
    b = bench({ 'store.json': STORE })
    const reply = await b.call('grid_measure', { plan: 'store.json', what: 'route', room: 'store', along_walls: 0.5 })
    const answer = reply.data!['answer'] as { loops: { length: number }[]; around: string[] }
    expect(answer.around).toEqual(['rack-1'])
    expect(answer.loops).toHaveLength(2)
    expect(reply.text).toContain('2 loops')
  })
})

describe('grid_measure what=graph (ARE-99)', () => {
  let b: Bench
  afterEach(() => b?.close())

  it('gives every room and every way between them and out in one call', async () => {
    b = bench({ 'store.json': STORE })
    const reply = await b.call('grid_measure', { plan: 'store.json', what: 'graph' })
    expect(reply.isError).toBe(false)
    const map = reply.data!['answer'] as { rooms: { id: string }[]; doorways: { via: string; rooms: string[]; sill: number }[] }
    expect(map.rooms.map((r) => r.id).sort()).toEqual(['office', 'store'])
    expect(map.doorways.map((d) => [d.via, [...d.rooms].sort()])).toEqual(expect.arrayContaining([['d-office', ['office', 'store']], ['d-dock', ['outside', 'store']]]))
    expect(map.doorways.find((d) => d.via === 'd-office')!.sill).toBe(0.03)
    // The store's middle is clear of the rack standing in the middle of it.
    const middle = (map.rooms as unknown as { id: string; middle: { x: number; y: number } }[]).find((r) => r.id === 'store')!.middle
    expect(Math.abs(middle.x - 10) > 0.5 || Math.abs(middle.y - 5) > 4).toBe(true)
    expect(reply.text).toContain('door "d-dock"')
  })
})

describe('grid_view route (ARE-99)', () => {
  let b: Bench
  afterEach(() => b?.close())

  it('draws the walked line on the plan and picks out the doorways it passes', async () => {
    b = bench({ 'store.json': STORE })
    const reply = await b.call('grid_view', { plan: 'store.json', kind: 'plan', route: ['office', 'd-dock'] })
    expect(reply.isError).toBe(false)
    expect(reply.text).toContain('The route "office" to "d-dock" is drawn with an arrow at its end')
    expect(reply.text).toContain('round "rack-1"')
    expect(JSON.stringify(reply.data!['painted'])).toContain('d-office')
  })

  it('refuses a route on any picture but a plan, and an end the plan does not have', async () => {
    b = bench({ 'store.json': STORE })
    expect((await b.call('grid_view', { plan: 'store.json', kind: '3d', route: ['office', 'outside'] })).isError).toBe(true)
    const unknown = await b.call('grid_view', { plan: 'store.json', kind: 'plan', route: ['offce', 'outside'] })
    expect(unknown.isError).toBe(true)
    expect(unknown.text).toContain('"office"')
  })
})

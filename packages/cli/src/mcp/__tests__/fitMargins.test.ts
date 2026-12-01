import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

/** CMD-104: what=fit gives the margins, the largest shape and the doors on the way out. */

/** A 6 × 4 m room with 0.2 m walls (inside faces 0.1 m in) and a door in its south wall. */
function room(door: number, fixtures = false): unknown {
  const corners = [[0, 0], [6, 0], [6, 4], [0, 4]] as const
  const ids = ['w-s', 'w-e', 'w-n', 'w-w']
  return {
    version: '1',
    units: 'm',
    walls: corners.map((start, i) => ({ id: ids[i], start, end: corners[(i + 1) % 4], thickness: 0.2, height: 2.7, kind: 'exterior' })),
    rooms: [{ id: 'bay', name: 'Bay', boundary: ids }],
    openings: [{ id: 'door', type: 'door', wall: 'w-s', offset: 2.5, width: door, height: 2.1 }],
    ...(fixtures ? { items: [{ id: 'bench', kind: 'kitchen-run', at: [5.4, 2], size: [1, 0.6], turn: 90, height: 0.9 }] } : {}),
  }
}

let b: Bench
beforeAll(() => {
  b = bench({ 'wide.json': room(3), 'narrow.json': room(0.9), 'benched.json': room(3, true) })
})
afterAll(() => b.close())

async function fit(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_measure', { what: 'fit', room: 'bay', ...args })
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const answer = (r: Reply): any => (r.data as { answer: unknown }).answer

describe('what=fit gives margins, the largest shape and the doors out', () => {
  it('gives the margin on each side of a box in the middle of the room', async () => {
    const r = await fit({ plan: 'wide.json', width: 2.5, depth: 1 })
    const m = answer(r).margins
    // The inside is 5.8 × 3.8 m: 1.65 m each side of a 2.5 m box, 1.4 m each side of a 1 m one.
    expect(m.east).toBeCloseTo(1.65, 3)
    expect(m.west).toBeCloseTo(1.65, 3)
    expect(m.north).toBeCloseTo(1.4, 3)
    expect(m.south).toBeCloseTo(1.4, 3)
    expect(r.text).toContain('Margin on each side')
  })

  it('gives the largest box of the same proportions', async () => {
    const a = answer(await fit({ plan: 'wide.json', width: 2.5, depth: 1 }))
    expect(a.largest.scale).toBeCloseTo(2.32, 2)
    expect(a.largest.width).toBeCloseTo(5.8, 2)
    expect(a.largest.depth).toBeCloseTo(2.32, 2)
  })

  it('gives the clear width at each doorway on the way out for a body that wide', async () => {
    const wide = answer(await fit({ plan: 'wide.json', width: 2.5, depth: 1 })).out
    expect(wide.body).toBeCloseTo(1, 6)
    expect(wide.found).toBe(true)
    expect(wide.doors).toHaveLength(1)
    expect(wide.doors[0].via).toBe('door')
    expect(wide.doors[0].passes).toBe(true)
    const narrow = answer(await fit({ plan: 'narrow.json', width: 2.5, depth: 1 })).out
    expect(narrow.doors[0].passes).toBe(false)
    expect(narrow.doors[0].clear).toBeLessThan(0.9)
  })

  it('gives no margins when the shape does not fit, and the largest that does', async () => {
    const a = answer(await fit({ plan: 'wide.json', width: 7, depth: 5 }))
    expect(a.fits).toBe(false)
    expect(a.margins).toBeNull()
    expect(a.largest.scale).toBeLessThan(1)
  })

  it('works for a circle', async () => {
    const a = answer(await fit({ plan: 'wide.json', diameter: 1.5 }))
    expect(a.margins.east).toBeCloseTo(2.15, 3)
    expect(a.margins.north).toBeCloseTo(1.15, 3)
    expect(a.largest.diameter).toBeCloseTo(3.8, 3)
    expect(a.out.body).toBe(1.5)
  })

  it('stops a margin at a fixture', async () => {
    const free = answer(await fit({ plan: 'wide.json', width: 2.5, depth: 1 })).margins
    const benched = answer(await fit({ plan: 'benched.json', width: 2.5, depth: 1 })).margins
    expect(Math.min(benched.east, benched.west)).toBeLessThan(Math.max(free.east, free.west))
  })
})

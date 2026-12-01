/**
 * ARE-100: through the tools, the person's height limit against every building, from the road
 * crown the limit states, and drawn on an elevation and a section.
 *
 * Three massing buildings, no ground stated, each floor 3 m high under a 0.25 m slab: A one floor
 * (top 3.25 m), B and C two (top 6.50 m). The limit is 6 m from the road crown at -0.40 m: A has
 * 2.35 m to spare, B and C are each 0.90 m over, and the limit reaches 5.60 m.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { approvalWords } from '@ongrid/rules'
import { bench, type Bench, type Reply } from './replay/harness'

const square = (x: number): [number, number][] => [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]]
const PLAN = {
  version: '1',
  units: 'm',
  floors: [
    { id: 'a0', name: 'A ground', level: 0, height: 3, outline: square(0) },
    { id: 'b0', name: 'B ground', level: 0, height: 3, outline: square(20) },
    { id: 'b1', name: 'B first', level: 1, height: 3, outline: square(20) },
    { id: 'c0', name: 'C ground', level: 0, height: 3, outline: square(40) },
    { id: 'c1', name: 'C first', level: 1, height: 3, outline: square(40) },
  ],
  buildings: [{ id: 'A', name: 'Block A', floors: ['a0'] }, { id: 'B', name: 'Block B', floors: ['b0', 'b1'] }, { id: 'C', name: 'Block C', floors: ['c0', 'c1'] }],
  walls: [],
  rooms: [],
  openings: [],
}
const BRIEF = { version: '1', figures: { building_height: { value: 6, datum: { from: 'road', level: -0.4 }, level: 'must', source: 'given', quote: 'six metres from the road' } } }

let b: Bench
beforeAll(() => {
  b = bench({ 'blocks.json': PLAN, 'blocks.brief.json': BRIEF, 'bare.json': PLAN })
})
afterAll(() => b.close())

async function call(name: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(name, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

describe('a height limit per building, from the road crown', () => {
  it('measures every building on the site, each over named with its margin (grid_measure what=site)', async () => {
    const reply = await call('grid_measure', { what: 'site', plan: 'blocks.json' })
    expect(reply.text).toContain('Building height of "Block B": used 6.90 m, your limit at most 6.00 m: not met, 0.90 m over.')
    expect(reply.text).toContain('Building height of "Block C": used 6.90 m, your limit at most 6.00 m: not met, 0.90 m over.')
    expect(reply.text).toContain("from the road crown you state, at -0.40 m from the plan's 0")
    const data = reply.data as { answer: { limits: { limit: string; building?: string | null; margin?: number; datum?: unknown; top?: number }[] } }
    expect(data.answer.limits.filter((l) => l.limit === 'building_height').map((l) => [l.building, l.margin, l.top])).toEqual([['A', 2.35, 3.25], ['B', -0.9, 6.5], ['C', -0.9, 6.5]])
    expect(data.answer.limits[1]!.datum).toEqual({ from: 'road', level: -0.4 })
    expect(approvalWords(reply.text)).toEqual([])
  })

  it('takes the datum in grid_write_brief and writes the lines a building each', async () => {
    const reply = await call('grid_write_brief', { plan: 'bare.json', brief: { figures: { building_height: { value: 6, datum: { from: 'road', level: -0.4 }, level: 'must', source: 'given', quote: 'six metres from the road' } } } })
    expect(reply.text).toContain('missed (must): Building height of "Block B"')
    expect(reply.text).toContain('missed (must): Building height of "Block C"')
    expect(reply.text).toContain('met (must): Building height of "Block A"')
  })

  it('draws the limit on an elevation and a section, and says so', async () => {
    const facade = await call('grid_view', { kind: 'facade', side: 'south', plan: 'blocks.json' })
    expect(facade.text).toContain('Your height limit from the brief is drawn dashed over the buildings it is for: Height limit 6.00 m from the road crown at -0.40 m: Block A, Block B, Block C, at +5.600.')
    expect((facade.data as { facade: { heightLimits: unknown[] } }).facade.heightLimits).toEqual([{ level: 5.6, floors: ['a0', 'b0', 'b1', 'c0', 'c1'], words: 'Height limit 6.00 m from the road crown at -0.40 m: Block A, Block B, Block C' }])
    const section = await call('grid_view', { kind: 'section', cut: { from: [-2, 5], to: [52, 5] }, plan: 'blocks.json' })
    expect(section.text).toContain('Your height limit from the brief is drawn dashed')
    // With no brief, nothing is drawn or said.
    b.write('nobrief.json', PLAN)
    const plain = await call('grid_view', { kind: 'facade', side: 'south', plan: 'nobrief.json' })
    expect(plain.text).not.toContain('height limit')
  })
})

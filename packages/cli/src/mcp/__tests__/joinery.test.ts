/**
 * CNT-62: counters and joinery through `grid_add_item`: a curved bar with its stools, counted as
 * seats, and a pass bench standing in the opening between a kitchen and a dining room without
 * blocking it.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const CAFE = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'room k "Kitchen" kitchen 4 x 3 at 0,0',
  'room d "Dining" dining 6 x 5 east of k',
  'door d1 in d south, centred, 0.9 wide',
  'opening ps in k east, 1 from south, 1.2 wide',
]

let b: Bench
type Rec = Record<string, unknown>
const itemIn = (name: string, id: string): Rec => ((JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Rec)['items'] as Rec[]).find((i) => i['id'] === id)!
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(tool: string, args: Record<string, unknown>): Promise<string> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'cafe.json', rooms: CAFE.join('\n') })
})
afterAll(() => b.close())

describe('grid_add_item with counters and joinery (CNT-62)', () => {
  it('places a curved bar with its stools, and counts them as seats', async () => {
    const reply = await ok('grid_add_item', { plan: 'cafe.json', name: 'bar-counter', id: 'bar', x: 7, y: 3, width: 3, depth: 0.6, curve: 2.5, stools: 5, out: 'bar.json' })
    expect(itemIn('bar.json', 'bar')).toMatchObject({ library: 'bar-counter', size: [3, 0.6], curve: { radius: 2.5 }, stools: 5 })
    expect(reply.text).toContain('Placed counter "bar"')
    const seats = await ok('grid_measure', { plan: 'bar.json', what: 'seats' })
    expect(seats.text).toMatch(/5 seats?/)
  })

  it('stands a pass bench in its pass without blocking it', async () => {
    // The opening's middle: the kitchen's east inside face at x 4, 1.6 m up from its south face.
    const before = await ok('grid_add_item', { plan: 'cafe.json', name: 'counter', id: 'pb', x: 4.05, y: 1.6, width: 1.1, depth: 0.7, turn: 90, out: 'blocked.json' })
    const codes = (reply: Reply): string[] => ((reply.data as { worthALook: { code: string }[] }).worthALook).map((w) => w.code)
    expect(codes(before)).toContain('item/blocks-doorway')
    const reply = await ok('grid_add_item', { plan: 'cafe.json', name: 'counter', id: 'pb', x: 4.05, y: 1.6, width: 1.1, depth: 0.7, turn: 90, pass: 'ps', out: 'pass.json' })
    expect(itemIn('pass.json', 'pb')).toMatchObject({ pass: 'ps' })
    expect(codes(reply)).toEqual([])
    expect(reply.text).toContain('It fits:')
  })

  it('refuses a curve it cannot be bent to, a pass the plan has no opening for, and curve_centre alone', async () => {
    expect(await refused('grid_add_item', { plan: 'cafe.json', name: 'counter', x: 7, y: 3, width: 2, depth: 0.6, curve: 0.2 })).toMatch(/cannot hold a depth of 0.60 m/)
    expect(await refused('grid_add_item', { plan: 'cafe.json', name: 'counter', x: 7, y: 3, pass: 'pss' })).toMatch(/no opening "pss" for a pass: did you mean "ps"\?/)
    expect(await refused('grid_add_item', { plan: 'cafe.json', name: 'counter', x: 7, y: 3, curve_centre: 'front' })).toMatch(/give curve/)
  })
})

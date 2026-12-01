/**
 * CNT-72: the garden's things through `grid_place_item`: a fountain, a pergola, planters and a
 * garden bench placed in a garden and beside it, counted as items and never as walls.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const HOUSE = ['walls outside 0.3 inside 0.1 height 2.7', 'room h "House" living 8 x 5 at 0,0', 'room g "Garden" - 8 x 6 south of h outdoor garden']

let b: Bench
type Rec = Record<string, unknown>
const fileOf = (name: string): Rec => JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Rec
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
const total = (reply: Reply): number => (reply.data as { total: { count: number } }).total.count

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'house.json', rooms: HOUSE.join('\n') })
})
afterAll(() => b.close())

describe('grid_place_item with the garden\'s things (CNT-72)', () => {
  it('places them in the garden and beside it, as items, adding no wall', async () => {
    const walls = total(await ok('grid_count', { plan: 'house.json', kind: ['wall'] }))
    const reply = await ok('grid_place_item', {
      plan: 'house.json',
      items: [
        { name: 'fountain', id: 'f1', x: 2, y: -3 },
        { name: 'pergola', id: 'p1', x: 5.5, y: -2 },
        { name: 'planter', id: 'pl1', x: 1.5, y: -5.3 },
        { name: 'garden-bench', id: 'gb1', x: 5.5, y: -5.3 },
        { name: 'planter', id: 'pl2', x: -3, y: -4 },
      ],
      out: 'garden.json',
    })
    expect((reply.data as Rec)['placed']).toEqual(['f1', 'p1', 'pl1', 'gb1', 'pl2'])
    expect(((reply.data as { worthALook?: { code: string }[] }).worthALook ?? []).map((w) => w.code)).toEqual([])
    const plan = fileOf('garden.json')
    expect(plan['walls']).toEqual(fileOf('house.json')['walls'])
    expect((plan['items'] as Rec[]).map((item) => [item['id'], item['library']])).toEqual([
      ['f1', 'fountain'],
      ['p1', 'pergola'],
      ['pl1', 'planter'],
      ['gb1', 'garden-bench'],
      ['pl2', 'planter'],
    ])
    expect(total(await ok('grid_count', { plan: 'garden.json', kind: ['wall'] }))).toBe(walls)
    expect(total(await ok('grid_count', { plan: 'garden.json', kind: ['fixture', 'furniture'] }))).toBe(5)
  })
})

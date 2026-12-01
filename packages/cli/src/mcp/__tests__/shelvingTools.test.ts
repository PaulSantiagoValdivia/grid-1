/**
 * CNT-68: shelving through `grid_add_item`, its shelves and sides stated, and its shelf metres
 * totalled by `grid_measure what=shelving` for the plan and for a room.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const LIBRARY = [
  'walls outside 0.3 inside 0.1 height 3',
  'room hall "Reading room" library 12 x 8 at 0,0',
  'room office "Office" office 4 x 8 east of hall',
  'door d1 in hall south, centred, 1.2 wide',
  'door d2 in office west, centred, 0.9 wide',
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
  await ok('grid_write_rooms', { plan: 'library.json', rooms: LIBRARY.join('\n') })
  await ok('grid_add_item', { plan: 'library.json', name: 'shelving-double', id: 'stack', x: 6, y: 4, width: 4.5, depth: 0.6, shelves: 6, double_sided: true })
  await ok('grid_add_item', { plan: 'library.json', name: 'shelving', id: 'wall-run', room: 'hall', against: 'north', width: 6, depth: 0.3, shelves: 7 })
  await ok('grid_add_item', { plan: 'library.json', name: 'bookcase', id: 'case', room: 'office', against: 'east', width: 1.8, depth: 0.35, height: 2, shelves: 5, double_sided: false })
})
afterAll(() => b.close())

describe('grid_add_item with shelving (CNT-68)', () => {
  it('writes the shelves and sides it is given on the item', () => {
    expect(itemIn('library.json', 'stack')).toMatchObject({ library: 'shelving-double', size: [4.5, 0.6], shelving: { shelves: 6, sides: 2 } })
    expect(itemIn('library.json', 'wall-run')).toMatchObject({ library: 'shelving', shelving: { shelves: 7 } })
    expect(itemIn('library.json', 'wall-run')['shelving']).not.toHaveProperty('sides')
    expect(itemIn('library.json', 'case')).toMatchObject({ shelving: { shelves: 5, sides: 1 } })
  })

  it('refuses double_sided alone and shelves that are not a whole number', async () => {
    expect(await refused('grid_add_item', { plan: 'library.json', name: 'shelving', x: 6, y: 6, double_sided: true })).toMatch(/give shelves/)
    expect(await refused('grid_add_item', { plan: 'library.json', name: 'shelving', x: 6, y: 6, shelves: 2.5 })).toMatch(/whole number/)
  })
})

describe('grid_measure what=shelving (CNT-68)', () => {
  it('totals the shelf metres for the plan and each room', async () => {
    const reply = await ok('grid_measure', { plan: 'library.json', what: 'shelving' })
    // 4.5 × 6 × 2 = 54, 6 × 7 = 42, 1.8 × 5 = 9.
    expect(reply.text).toContain('In the plan: 105.00 m of shelf on 3 runs.')
    expect(reply.text).toContain('"Reading room": 96.00 m on 2 runs.')
    expect(reply.text).toContain('"Office": 9.00 m on 1 run.')
    const answer = (reply.data as { answer: { plan: { metres: number } } }).answer
    expect(answer.plan.metres).toBeCloseTo(105, 9)
  })

  it('gives one room with its runs', async () => {
    const reply = await ok('grid_measure', { plan: 'library.json', what: 'shelving', room: 'hall' })
    expect(reply.text).toContain('"Reading room": 96.00 m of shelf on 2 runs.')
    expect(reply.text).toContain('"stack": 4.50 m long, 6 shelves high, both sides: 54.00 m.')
  })
})

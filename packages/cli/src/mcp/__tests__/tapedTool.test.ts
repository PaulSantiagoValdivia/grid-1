/**
 * WRT-97: lengths taped on site recorded through `grid_record_taped`, by the same words as a
 * rooms text `taped` line, and the answer's table of each taped against drawn. A kitchen 4.2 by
 * 3.6 m and a hall 1.2 m wide east of it.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const FLAT = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room kitchen "Kitchen" kitchen 4.2 x 3.6 at 0,0',
  'room hall "Hall" corridor 1.2 x 3.6 east of kitchen',
  'door d1 between kitchen and hall, centred, 0.9 wide',
  'door front in hall south, centred, 0.9 wide',
]

let b: Bench
const taped = (name: string): Array<Record<string, unknown>> | undefined => (JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as { taped?: Array<Record<string, unknown>> }).taped
async function ok(args: Record<string, unknown>, tool = 'grid_record_taped'): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(args: Record<string, unknown>): Promise<string> {
  const reply = await b.call('grid_record_taped', args)
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

beforeAll(async () => {
  b = bench({})
  await ok({ plan: 'flat.json', rooms: FLAT.join('\n') }, 'grid_write_rooms')
})
afterAll(() => b.close())

describe('grid_record_taped', () => {
  it('records a side by its arguments and a diagonal by a line, and answers with the table', async () => {
    const reply = await ok({ plan: 'flat.json', room: 'kitchen', side: 'north', length: '4215 mm', lines: ['taped kitchen sw to ne 5.53 within 0.01 id d1'], out: 'taped.json' })
    const list = taped('taped.json')!
    expect(list).toHaveLength(2)
    expect(list[0]).toMatchObject({ room: 'kitchen', length: 4.215 })
    expect(list[1]).toMatchObject({ id: 'd1', room: 'kitchen', length: 5.53, tolerance: 0.01 })
    expect(taped('flat.json')).toBeUndefined()
    expect(reply.text).toContain("Recorded #1 in 'kitchen': the side along wall")
    expect(reply.text).toContain("Recorded #2 in 'kitchen': corner")
    expect(reply.text).toMatch(/Taped/)
    const rows = (reply.data as { taped: Array<{ state: string }> }).taped
    expect(rows.map((r) => r.state)).toEqual(['differs', 'agrees'])
    expect((reply.data as { recorded: unknown[] }).recorded).toHaveLength(2)
  })

  it('takes entries off by id and by place, or all of them', async () => {
    await ok({ plan: 'taped.json', lines: ['taped hall east 3.6'], remove: ['d1'], out: 'fewer.json' })
    expect(taped('fewer.json')!.map((e) => e['room'])).toEqual(['kitchen', 'hall'])
    await ok({ plan: 'fewer.json', remove: ['#1'], out: 'one.json' })
    expect(taped('one.json')!.map((e) => e['room'])).toEqual(['hall'])
    const reply = await ok({ plan: 'one.json', replace: true, out: 'none.json' })
    expect(taped('none.json')).toBeUndefined()
    expect(reply.text).toContain('The plan now keeps no taped lengths.')
  })

  it('refuses what it cannot set, naming the entry, and writes nothing', async () => {
    expect(await refused({ plan: 'flat.json', room: 'kitchen', side: 'north' })).toContain('needs its length')
    expect(await refused({ plan: 'flat.json', side: 'north', length: 3 })).toContain('give its room too')
    expect(await refused({ plan: 'flat.json', lines: ['taped kitchen up 3'] })).toContain("lines[0]: room 'kitchen' has no side facing up")
    expect(await refused({ plan: 'flat.json', lines: ['taped kitchen north'] })).toContain('lines[0]: a taped line needs the length taped')
    expect(await refused({ plan: 'taped.json', remove: ['nope'] })).toContain('The plan keeps no taped length nope: its taped lengths are #1, d1.')
    expect(await refused({ plan: 'taped.json', lines: ['taped hall east 3.6 id d1'] })).toContain('lines[0]: the plan keeps the taped length d1 already')
    expect(taped('flat.json')).toBeUndefined()
  })

  it('is what grid_describe as=rooms writes back', async () => {
    const reply = await ok({ plan: 'taped.json', as: 'rooms' }, 'grid_describe')
    expect(reply.text).toContain('taped kitchen north 4.215')
    expect(reply.text).toContain('taped kitchen sw to ne 5.53 within 0.01 id d1')
  })
})

/**
 * WRT-107: where values came from set through `grid_mark_source`, by the call's arguments or by
 * rooms text's mark lines, and taken off; a plan written with mark words keeps them through
 * `grid_write_rooms`, and grid_check lists what is assumed.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const FLAT = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room living "Living" living 5 x 4 at 0,0',
  'room bed "Bedroom" bedroom 3 x 4 east of living',
  'door d1 between living and bed, centred, 0.9 wide',
]

type Marks = Array<{ part: string; id: string; value?: string; source: string; tolerance?: number }>

let b: Bench
const marksOf = (name: string): Marks | undefined => (JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as { marks?: Marks }).marks
async function ok(args: Record<string, unknown>, tool = 'grid_mark_source'): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(args: Record<string, unknown>): Promise<string> {
  const reply = await b.call('grid_mark_source', args)
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

beforeAll(async () => {
  b = bench({})
  await ok({ plan: 'flat.json', rooms: FLAT.join('\n') }, 'grid_write_rooms')
})
afterAll(() => b.close())

describe('grid_mark_source', () => {
  it('marks parts by its arguments and by mark lines, and grid_check lists what is assumed', async () => {
    const reply = await ok({ plan: 'flat.json', parts: ['bed'], source: 'assumed', lines: ['mark door d1 measured width within 0.005'], out: 'marked.json' })
    expect(marksOf('marked.json')).toEqual([
      { part: 'room', id: 'bed', source: 'assumed' },
      { part: 'opening', id: 'd1', value: 'width', source: 'measured', tolerance: 0.005 },
    ])
    expect(marksOf('flat.json')).toBeUndefined()
    expect(reply.text).toContain('Marked room bed assumed.')
    expect(reply.text).toContain('Marked the width of opening d1 measured, within 0.005 m.')
    expect(reply.text).toContain('drawn dashed in the working look')
    const check = await ok({ plan: 'marked.json', full: true }, 'grid_check')
    expect(check.text).toMatch(/assumed/i)
  })

  it('replaces a mark on the same value and takes marks off with none', async () => {
    await ok({ plan: 'marked.json', parts: ['bed'], source: 'given', out: 'given.json' })
    expect(marksOf('given.json')![1]).toEqual({ part: 'room', id: 'bed', source: 'given' })
    await ok({ plan: 'given.json', parts: ['d1'], kind: 'door', source: 'none', values: ['width'], out: 'cleared.json' })
    expect(marksOf('cleared.json')).toEqual([{ part: 'room', id: 'bed', source: 'given' }])
    await ok({ plan: 'cleared.json', parts: ['bed'], source: 'none', out: 'none.json' })
    expect(marksOf('none.json')).toBeUndefined()
  })

  it('refuses a part the plan does not have, a value the part has not, and no source', async () => {
    expect(await refused({ plan: 'flat.json', parts: ['bedd'], source: 'assumed' })).toMatch(/the plan has no part bedd\. Did you mean bed\?/)
    expect(await refused({ plan: 'flat.json', parts: ['bed'], values: ['width'], source: 'assumed' })).toMatch(/names a value a room mark cannot be on/)
    expect(await refused({ plan: 'flat.json', parts: ['bed'] })).toMatch(/Give source/)
    expect(await refused({ plan: 'flat.json', lines: ['mark room bed width assumed'] })).toMatch(/lines\[0\]: write mark/)
  })

  it('keeps the marks a rooms text writes at the end of its lines', async () => {
    await ok({ plan: 'written.json', rooms: [...FLAT.slice(0, 2), 'room bed "Bedroom" bedroom 3 x 4 east of living assumed', FLAT[3]].join('\n') }, 'grid_write_rooms')
    expect(marksOf('written.json')).toEqual([{ part: 'room', id: 'bed', source: 'assumed' }])
    const back = await ok({ plan: 'written.json', as: 'rooms' }, 'grid_describe')
    expect(back.text).toContain('assumed')
  })
})

/**
 * WRT-107: the rooms and routes that need to be accessible marked through `grid_mark_accessible`,
 * by the call's arguments or by rooms text's accessible lines, taken off, and read by
 * `grid_measure what=access`.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const HOUSE = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room hall "Hall" corridor 1.5 x 4 at 0,0',
  'room bath "Bathroom" bathroom 2.5 x 2 east of hall',
  'room bed "Bedroom" bedroom 3.5 x 4 east of bath align south',
  'door front in hall south, centred, 0.9 wide',
  'door d1 between hall and bath, centred, 0.9 wide',
  'door d2 between bath and bed, centred, 0.9 wide',
]

type Mark = { rooms?: string[]; routes?: Array<{ from?: string; to: string }> }

let b: Bench
const markOf = (name: string): Mark | undefined => (JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as { accessible?: Mark }).accessible
async function ok(args: Record<string, unknown>, tool = 'grid_mark_accessible'): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(args: Record<string, unknown>): Promise<string> {
  const reply = await b.call('grid_mark_accessible', args)
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

beforeAll(async () => {
  b = bench({})
  await ok({ plan: 'house.json', rooms: HOUSE.join('\n') }, 'grid_write_rooms')
})
afterAll(() => b.close())

describe('grid_mark_accessible', () => {
  it('marks rooms and routes by its arguments and by lines, and the access measure reads them', async () => {
    const reply = await ok({ plan: 'house.json', rooms: ['bath'], route_to: 'bed', lines: ['accessible bath hall', 'route accessible from bed to bath'], out: 'marked.json' })
    expect(markOf('marked.json')).toEqual({ rooms: ['bath', 'hall'], routes: [{ to: 'bed' }, { from: 'bed', to: 'bath' }] })
    expect(markOf('house.json')).toBeUndefined()
    expect(reply.text).toContain('Room bath is marked as needing to be accessible.')
    expect(reply.text).toContain('bath was marked already.')
    expect(reply.text).toContain('The way from bed to bath is marked as needing to be accessible.')
    const measured = await ok({ plan: 'marked.json', what: 'access' }, 'grid_measure')
    expect(measured.text).not.toMatch(/every room/i)
  })

  it('takes rooms and routes off, and everything with replace', async () => {
    await ok({ plan: 'marked.json', unmark: ['hall'], unmark_routes: ['to bed'], out: 'less.json' })
    expect(markOf('less.json')).toEqual({ rooms: ['bath'], routes: [{ from: 'bed', to: 'bath' }] })
    const none = await ok({ plan: 'less.json', replace: true, out: 'none.json' })
    expect(markOf('none.json')).toBeUndefined()
    expect(none.text).toContain('marks nothing as needing to be accessible')
  })

  it('refuses a room the plan does not have, one not marked, and nothing asked', async () => {
    expect(await refused({ plan: 'house.json', rooms: ['bathh'] })).toMatch(/rooms\[0\]: the plan has no room bathh\. Did you mean bath\?/)
    expect(await refused({ plan: 'marked.json', unmark: ['bed'] })).toMatch(/unmark\[0\]: bed is not marked/)
    expect(await refused({ plan: 'house.json', lines: ['accessible'] })).toMatch(/lines\[0\]: write accessible/)
    expect(await refused({ plan: 'house.json' })).toMatch(/Give what to mark/)
  })
})

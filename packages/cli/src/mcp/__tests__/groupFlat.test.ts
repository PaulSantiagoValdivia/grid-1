/**
 * WRT-105: rooms already written grouped into a flat through `grid_group_flat`, by the call's
 * arguments or by rooms text's flat lines, and the areas then given per flat. Two homes written
 * room by room, side by side.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const HOMES = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room living-a "Living A" living 5 x 4 at 0,0',
  'room bed-a "Bedroom A" bedroom 3 x 4 east of living-a',
  'room living-b "Living B" living 5 x 4 east of bed-a',
  'room bed-b "Bedroom B" bedroom 3 x 4 east of living-b',
  'door da between living-a and bed-a, centred, 0.8 wide',
  'door db between living-b and bed-b, centred, 0.8 wide',
]

type Flats = Array<{ id: string; name?: string; type?: string; rooms: string[] }>

let b: Bench
const onDisk = (name: string): { flats?: Flats; flatTypes?: Array<{ id: string }> } => JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as { flats?: Flats; flatTypes?: Array<{ id: string }> }
async function ok(args: Record<string, unknown>, tool = 'grid_group_flat'): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(args: Record<string, unknown>): Promise<string> {
  const reply = await b.call('grid_group_flat', args)
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

beforeAll(async () => {
  b = bench({})
  await ok({ plan: 'homes.json', rooms: HOMES.join('\n') }, 'grid_write_rooms')
})
afterAll(() => b.close())

describe('grid_group_flat', () => {
  it('groups rooms by its arguments and by flat lines, a new type added, and the areas answer per flat', async () => {
    const reply = await ok({ plan: 'homes.json', flat: 'A', name: 'Flat A', type: 'one-bed', rooms: ['living-a', 'bed-a'], lines: ['flat B "Flat B" rooms living-b bed-b'], out: 'flats.json' })
    expect(onDisk('flats.json').flats).toEqual([
      { id: 'A', name: 'Flat A', type: 'one-bed', rooms: ['living-a', 'bed-a'] },
      { id: 'B', name: 'Flat B', rooms: ['living-b', 'bed-b'] },
    ])
    expect(onDisk('flats.json').flatTypes).toEqual([{ id: 'one-bed' }])
    expect(onDisk('homes.json').flats).toBeUndefined()
    expect(reply.text).toContain('Flat A groups 2 rooms')
    expect(reply.text).toContain('Flat type one-bed is added')
    const areas = await ok({ plan: 'flats.json' }, 'grid_areas')
    expect(areas.text).toContain('Flats, as the plan lists them:')
  })

  it('moves a room from another flat, takes off a flat left empty, and takes flats off by remove', async () => {
    const moved = await ok({ plan: 'flats.json', flat: 'A', rooms: ['living-a', 'bed-a', 'living-b'], out: 'moved.json' })
    expect(onDisk('moved.json').flats!.map((f) => [f.id, f.rooms])).toEqual([['A', ['living-a', 'bed-a', 'living-b']], ['B', ['bed-b']]])
    expect(moved.text).toContain('Room living-b left flat B for flat A.')
    expect(moved.text).toContain('Flat A now groups 3 rooms')
    const emptied = await ok({ plan: 'moved.json', flat: 'A', rooms: ['bed-b'], out: 'emptied.json' })
    expect(onDisk('emptied.json').flats!.map((f) => f.id)).toEqual(['A'])
    expect(emptied.text).toContain('with no room left, is taken off')
    await ok({ plan: 'emptied.json', remove: ['A'], out: 'none.json' })
    expect(onDisk('none.json').flats).toBeUndefined()
  })

  it('refuses an unknown room with the nearest, a room named twice, a line that is no flat line and nothing to do', async () => {
    expect(await refused({ plan: 'homes.json', flat: 'A', rooms: ['livingg-a'] })).toContain('Did you mean living-a?')
    expect(await refused({ plan: 'homes.json', flat: 'A', rooms: ['living-a'], lines: ['flat B rooms living-a'] })).toContain('room living-a is named twice')
    expect(await refused({ plan: 'homes.json', lines: ['flat B living-b'] })).toContain('lines[0]:')
    expect(await refused({ plan: 'homes.json', rooms: ['living-a'] })).toContain('give its id too')
    expect(await refused({ plan: 'homes.json', remove: ['Z'] })).toContain('The plan lists no flat Z')
  })
})

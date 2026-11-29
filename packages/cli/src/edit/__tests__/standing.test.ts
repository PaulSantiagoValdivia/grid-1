/**
 * CNT-63: a merge, a split or a new use names the fixtures and furniture standing in the rooms it
 * makes, and `items` keeps them, takes them out or (a split) moves them off the new wall in the
 * same call. Two 4 × 4 m offices side by side, four desks in each and a cupboard in the first.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from '../../mcp/__tests__/replay/harness'

const wall = (id: string, a: [number, number], b: [number, number]) => ({ id, start: a, end: b, thickness: 0.1, height: 2.4, kind: 'interior' })
const desk = (id: string, x: number, y: number) => ({ id, kind: 'desk', at: [x, y], size: [1.4, 0.7], height: 0.75 })

const offices = (): Record<string, unknown> => ({
  version: '1',
  walls: [wall('s1', [0, 0], [4, 0]), wall('s2', [4, 0], [8, 0]), wall('e', [8, 0], [8, 4]), wall('n2', [8, 4], [4, 4]), wall('n1', [4, 4], [0, 4]), wall('w', [0, 4], [0, 0]), wall('p', [4, 0], [4, 4])],
  rooms: [
    { id: 'o1', name: 'Office 1', use: 'office', boundary: ['s1', 'p', 'n1', 'w'] },
    { id: 'o2', name: 'Office 2', use: 'office', boundary: ['s2', 'e', 'n2', 'p'] },
  ],
  openings: [],
  items: [
    desk('d1', 1, 1), desk('d2', 2.8, 1), desk('d3', 1, 3), desk('d4', 2.8, 3),
    desk('d5', 5.2, 1), desk('d6', 7, 1), desk('d7', 5.2, 3), desk('d8', 7, 3),
    { id: 'cupboard', kind: 'storage', at: [0.5, 2], size: [0.8, 0.5], height: 1.8, turn: 270 },
  ],
})

/** One open office 8 × 4 m: a desk at 2 m and one at 4.2 m, where a split 3.9 m off the east side puts its wall. */
const openOffice = (): Record<string, unknown> => ({
  version: '1',
  walls: [wall('s', [0, 0], [8, 0]), wall('e', [8, 0], [8, 4]), wall('n', [8, 4], [0, 4]), wall('w', [0, 4], [0, 0])],
  rooms: [{ id: 'open', name: 'Open office', use: 'office', boundary: ['s', 'e', 'n', 'w'] }],
  openings: [],
  items: [desk('a', 2, 1), desk('b', 4.2, 1)],
})

let b: Bench | undefined
afterAll(() => b?.close())
async function call(tool: string, plan: Record<string, unknown>, args: Record<string, unknown>): Promise<Reply> {
  b?.close()
  b = bench({ 'p.json': plan })
  return b.call(tool, { plan: 'p.json', ...args })
}
const written = (): { rooms: unknown[]; items?: Array<{ id: string; at: [number, number] }> } => JSON.parse(readFileSync(join(b!.folder, 'p.json'), 'utf8'))
const ok = (reply: Reply): Reply => {
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
const merge = { room: 'o1', with: 'o2', name: 'Meeting 8', use: 'meeting' }

describe('a merge names what stands in the merged room (CNT-63)', () => {
  it('keeps the desks where they stand, names them and says how to take them out', async () => {
    const reply = ok(await call('grid_merge_rooms', offices(), merge))
    expect(reply.text).toContain('In "Meeting 8": 8 × desk and 1 × storage unit, kept where they stand')
    expect(reply.text).toContain('items remove')
    expect(written().items).toHaveLength(9)
    expect(reply.data?.['standing']).toEqual([{ room: 'o1', name: 'Meeting 8', items: ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'cupboard'], kept: ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'cupboard'], removed: [], moved: [] }])
  })

  it('takes them all out with items remove', async () => {
    const reply = ok(await call('grid_merge_rooms', offices(), { ...merge, items: 'remove' }))
    expect(reply.text).toContain('Took out 8 × desk and 1 × storage unit that stood in "Meeting 8".')
    expect(written().items ?? []).toHaveLength(0)
  })

  it('takes out only the kinds item_kinds names, and says which stay', async () => {
    const reply = ok(await call('grid_merge_rooms', offices(), { ...merge, items: 'remove', item_kinds: ['desk'] }))
    expect(reply.text).toContain('Took out 8 × desk')
    expect(reply.text).toContain('Kept in "Meeting 8": 1 × storage unit, of kinds item_kinds does not name.')
    expect(written().items?.map((item) => item.id)).toEqual(['cupboard'])
  })

  it('names the items in a merge kept as zones, in the new room', async () => {
    const reply = ok(await call('grid_merge_rooms', offices(), { room: 'o1', with: 'o2', zones: true, new_room: 'suite' }))
    expect((reply.data?.['standing'] as Array<{ room: string }>).map((s) => s.room)).toEqual(['suite'])
  })

  it('refuses item_kinds without items, and a kind that stands nowhere, writing nothing', async () => {
    const alone = await call('grid_merge_rooms', offices(), { ...merge, item_kinds: ['desk'] })
    expect(alone.isError).toBe(true)
    expect(alone.text).toContain('pass items too')
    const none = await call('grid_merge_rooms', offices(), { ...merge, items: 'remove', item_kinds: ['bed'] })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('the kinds standing there: "desk" and "storage"')
    expect(written().rooms).toHaveLength(2)
  })

  it('says nothing of items in rooms that hold none', async () => {
    const plan = { ...offices(), items: undefined }
    const reply = ok(await call('grid_merge_rooms', plan, merge))
    expect(reply.text).not.toContain('kept where they stand')
    expect(reply.data?.['standing']).toBeUndefined()
  })
})

describe('a split names what stands in each part and in the new wall\'s way (CNT-63)', () => {
  const split = { room: 'open', side: 'east', size: 3.9, new_room: 'meet', new_name: 'Meeting', new_use: 'meeting' }

  it('names each part\'s items and the desk the new wall runs through', async () => {
    const reply = ok(await call('grid_split_room', openOffice(), split))
    expect(reply.text).toContain('In "Open office": 1 × desk, kept')
    expect(reply.text).toContain('In "Meeting": 1 × desk, kept')
    expect(reply.text).toContain('The new wall runs through 1 × desk ("b")')
    expect(written().items?.find((item) => item.id === 'b')?.at).toEqual([4.2, 1])
  })

  it('moves the desk off the wall, on the side of its middle, with items move', async () => {
    const reply = ok(await call('grid_split_room', openOffice(), { ...split, items: 'move' }))
    expect(reply.text).toContain('Moved "b" 0.55 m off the new wall')
    expect(reply.text).not.toContain('runs through')
    // The new wall's east face is at 4.05 m: the desk's west edge, 0.7 m from its middle, is on it.
    expect(written().items?.find((item) => item.id === 'b')?.at).toEqual([4.75, 1])
    expect(written().items?.find((item) => item.id === 'a')?.at).toEqual([2, 1])
    const standing = reply.data?.['standing'] as Array<{ room: string; moved: string[] }>
    expect(standing.find((s) => s.room === 'meet')?.moved).toEqual(['b'])
  })

  it('takes out the items of both parts with items remove', async () => {
    ok(await call('grid_split_room', openOffice(), { ...split, items: 'remove' }))
    expect(written().items ?? []).toHaveLength(0)
  })
})

describe('a new use names what stands in the room (CNT-63)', () => {
  it('names the desks of an office that is a meeting room now, and takes them out with items remove', async () => {
    const kept = ok(await call('grid_rename_room', offices(), { room: 'o2', use: 'meeting' }))
    expect(kept.text).toContain('In "Office 2": 4 × desk, kept')
    const removed = ok(await call('grid_rename_room', offices(), { room: 'o2', use: 'meeting', name: 'Meeting 4', items: 'remove' }))
    expect(removed.text).toContain('Took out 4 × desk that stood in "Meeting 4".')
    expect(written().items?.map((item) => item.id)).toEqual(['d1', 'd2', 'd3', 'd4', 'cupboard'])
  })

  it('says nothing of them for a new name only, and refuses items there', async () => {
    const renamed = ok(await call('grid_rename_room', offices(), { room: 'o2', name: 'Studio' }))
    expect(renamed.text).not.toContain('kept where they stand')
    const refused = await call('grid_rename_room', offices(), { room: 'o2', name: 'Studio', items: 'remove' })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('go with a new use')
  })
})

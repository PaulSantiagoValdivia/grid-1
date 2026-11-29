/**
 * CMD-69: a room given another use, with the rooms and doors that serve only it, in one call.
 * Two 4 × 4.5 m studios side by side on a corridor, each with a bed, a door onto the corridor and
 * an ensuite in its north-west corner (a toilet and a basin), the second with a kitchen run.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from '../../mcp/__tests__/replay/harness'

type Pair = [number, number]
const wall = (id: string, a: Pair, b: Pair, kind = 'interior') => ({ id, start: a, end: b, thickness: 0.1, height: 2.6, kind })
const door = (id: string, on: string, offset: number, width = 0.8) => ({ id, wall: on, type: 'door', offset, width, height: 2.1 })
const item = (id: string, kind: string, at: Pair, size: Pair, height: number) => ({ id, kind, at, size, height })

const studios = (): Record<string, unknown> => ({
  version: '1',
  walls: [
    wall('w-s', [0, 0], [8, 0], 'exterior'),
    wall('w-e1', [8, 0], [8, 1.5], 'exterior'),
    wall('w-e2', [8, 1.5], [8, 6], 'exterior'),
    wall('w-n1', [8, 6], [5.8, 6], 'exterior'),
    wall('w-n2', [5.8, 6], [4, 6], 'exterior'),
    wall('w-n3', [4, 6], [1.8, 6], 'exterior'),
    wall('w-n4', [1.8, 6], [0, 6], 'exterior'),
    wall('w-w1', [0, 6], [0, 4], 'exterior'),
    wall('w-w2', [0, 4], [0, 1.5], 'exterior'),
    wall('w-w3', [0, 1.5], [0, 0], 'exterior'),
    wall('c-n1', [0, 1.5], [4, 1.5]),
    wall('c-n2', [4, 1.5], [8, 1.5]),
    wall('p1', [4, 1.5], [4, 4]),
    wall('p2', [4, 4], [4, 6]),
    wall('ea-s', [0, 4], [1.8, 4]),
    wall('ea-e', [1.8, 4], [1.8, 6]),
    wall('eb-s', [4, 4], [5.8, 4]),
    wall('eb-e', [5.8, 4], [5.8, 6]),
  ],
  rooms: [
    { id: 'corridor', name: 'Corridor', use: 'corridor', boundary: ['w-s', 'w-e1', 'c-n2', 'c-n1', 'w-w3'] },
    { id: 'studio-1', name: 'Studio 1', use: 'bedroom', boundary: ['c-n1', 'p1', 'p2', 'w-n3', 'ea-e', 'ea-s', 'w-w2'] },
    { id: 'ensuite-1', name: 'Ensuite 1', use: 'bathroom', boundary: ['ea-s', 'ea-e', 'w-n4', 'w-w1'] },
    { id: 'studio-2', name: 'Studio 2', use: 'bedroom', boundary: ['c-n2', 'w-e2', 'w-n1', 'eb-e', 'eb-s', 'p1'] },
    { id: 'ensuite-2', name: 'Ensuite 2', use: 'bathroom', boundary: ['eb-s', 'eb-e', 'w-n2', 'p2'] },
  ],
  openings: [
    door('front', 'w-w3', 0.35, 0.9),
    door('d-1', 'c-n1', 2.5),
    door('d-2', 'c-n2', 0.7),
    door('de-1', 'ea-e', 0.3, 0.7),
    door('de-2', 'eb-e', 0.3, 0.7),
    { id: 'win-1', wall: 'w-n3', type: 'window', offset: 0.5, width: 1.2, height: 1.2, sill: 0.9 },
    { id: 'win-2', wall: 'w-n1', type: 'window', offset: 0.5, width: 1.2, height: 1.2, sill: 0.9 },
  ],
  items: [
    item('bed-1', 'bed', [1, 2.6], [1.4, 2], 0.5),
    item('bed-2', 'bed', [7, 2.6], [1.4, 2], 0.5),
    item('wc-1', 'toilet', [0.5, 5.5], [0.4, 0.65], 0.8),
    item('basin-1', 'basin', [1.3, 5.7], [0.5, 0.4], 0.85),
    item('wc-2', 'toilet', [4.5, 5.5], [0.4, 0.65], 0.8),
    item('basin-2', 'basin', [5.3, 5.7], [0.5, 0.4], 0.85),
    item('kitchen-2', 'kitchen-run', [7, 5.6], [1.8, 0.6], 0.9),
  ],
})

let b: Bench | undefined
afterAll(() => b?.close())
async function call(args: Record<string, unknown>): Promise<Reply> {
  b?.close()
  b = bench({ 'p.json': studios() })
  return b.call('grid_rename_room', { plan: 'p.json', ...args })
}
interface Written {
  rooms: Array<{ id: string; name: string; use?: string; boundary: string[]; properties?: Record<string, unknown> }>
  openings: Array<{ id: string }>
  items?: Array<{ id: string }>
}
const written = (): Written => JSON.parse(readFileSync(join(b!.folder, 'p.json'), 'utf8')) as Written
const ok = (reply: Reply): Reply => {
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
const converted = (reply: Reply) => reply.data?.['converted'] as { merged: string[]; ensuites: { rooms: string[]; became: string | null }; doorsRemoved: string[]; fixturesRemoved: string[]; figures: { before: Record<string, number | null>; after: Record<string, number | null> } }
const lounge = { room: 'studio-1', name: 'Lounge', use: 'living', with: ['studio-2'] }

describe('two studios made one lounge in one call (CMD-69)', () => {
  it('knocks the second studio and both ensuites in, with one door onto the corridor and the fixtures out', async () => {
    const reply = ok(await call({ ...lounge, ensuites: 'merge' }))
    const plan = written()
    expect(plan.rooms.map((r) => r.id)).toEqual(['corridor', 'studio-1'])
    expect(plan.rooms[1]).toMatchObject({ name: 'Lounge', use: 'living' })
    // No wall listed twice on the lounge's outline.
    expect(new Set(plan.rooms[1]!.boundary).size).toBe(plan.rooms[1]!.boundary.length)
    expect(plan.openings.map((o) => o.id).sort()).toEqual(['d-1', 'front', 'win-1', 'win-2'])
    expect(plan.items?.map((i) => i.id)).toEqual(['bed-1', 'bed-2'])
    expect(reply.text).toContain('Took out door "d-2": "Lounge" has door "d-1" into "Corridor" already.')
    expect(reply.text).toContain('Knocked into "Lounge" as well, as they served only it: "Ensuite 1" and "Ensuite 2".')
    expect(reply.text).toContain('Took out 1 × toilet and 1 × basin, the fixtures of "Ensuite 1" (bathroom), now part of "Lounge" (living).')
    expect(reply.text).toContain('the fixtures of "Studio 2" (bedroom)')
    expect(reply.text).toContain('In "Lounge": 2 × bed, kept where they stand.')
    expect(reply.text).toContain('The plan before and after: beds 2 → 2; bathrooms 2 → 0; beds per bathroom 1 → none;')
    expect(converted(reply)).toMatchObject({ merged: ['studio-2', 'ensuite-1', 'ensuite-2'], ensuites: { rooms: ['ensuite-1', 'ensuite-2'], became: 'merged' }, doorsRemoved: ['d-2'], fixturesRemoved: ['wc-1', 'basin-1', 'wc-2', 'basin-2', 'kitchen-2'] })
    expect(converted(reply).figures.before).toMatchObject({ beds: 2, bathrooms: 2, bedsPerBathroom: 1 })
    expect(converted(reply).figures.after).toMatchObject({ beds: 2, bathrooms: 0, bedsPerBathroom: null })
    // The merge's own offer to take a doubled door out is not made: the convert took it out.
    expect(reply.text).not.toContain('One may be enough')
    expect(reply.text).not.toContain('This change caused')
    const problems = reply.data?.['drawingProblems'] as { before: number; after: number }
    expect(problems.after).toBeLessThanOrEqual(problems.before)
  })

  it('takes the beds out too with items remove, and counts none after', async () => {
    const reply = ok(await call({ ...lounge, ensuites: 'merge', items: 'remove' }))
    expect(written().items ?? []).toEqual([])
    expect(converted(reply).figures.after).toMatchObject({ beds: 0, netPerBed: null })
  })

  it('keeps every fixture with items keep, and every door with doors keep, naming the doubled one', async () => {
    const reply = ok(await call({ ...lounge, ensuites: 'merge', items: 'keep', doors: 'keep' }))
    expect(written().items).toHaveLength(7)
    expect(written().openings.map((o) => o.id)).toContain('d-2')
    expect(reply.text).toContain('"Lounge" has 2 doors into "Corridor": "d-1" and "d-2". Pass doors one to keep "d-1" only.')
  })

  it('keeps the ensuites with a use of their own, their doors now into the lounge', async () => {
    const reply = ok(await call({ ...lounge, ensuite_use: 'storage' }))
    const plan = written()
    expect(plan.rooms.map((r) => [r.id, r.use])).toEqual([['corridor', 'corridor'], ['studio-1', 'living'], ['ensuite-1', 'storage'], ['ensuite-2', 'storage']])
    expect(plan.openings.map((o) => o.id)).toEqual(expect.arrayContaining(['de-1', 'de-2']))
    expect(reply.text).toContain('Serving only "Lounge", and used as storage now: "Ensuite 1" and "Ensuite 2".')
    expect(converted(reply).ensuites).toEqual({ rooms: ['ensuite-1', 'ensuite-2'], became: 'used' })
    expect(reply.text).not.toContain('This change caused')
    expect(converted(reply).figures.after).toMatchObject({ bathrooms: 0 })
  })

  it('names the ensuite of a room given another use, with the calls that change it', async () => {
    const reply = ok(await call({ room: 'studio-1', use: 'office' }))
    expect(reply.text).toContain('"Studio 1" is used as office now, not bedroom.')
    expect(reply.text).toContain('Serving only "Studio 1", and kept as they are: "Ensuite 1" (bathroom). Pass ensuites merge to knock them into it, or ensuite_use to give them another use.')
    expect(reply.text).toContain('beds 2 → 2')
    expect(converted(reply)).toMatchObject({ merged: [], ensuites: { rooms: ['ensuite-1'], became: 'kept' }, doorsRemoved: [], fixturesRemoved: [] })
    expect(reply.data?.['checks']).toBeDefined()
    expect(written().rooms).toHaveLength(5)
  })

  it('sets the type fact as a merge does', async () => {
    const reply = ok(await call({ room: 'studio-1', type: 'Lounge' }))
    expect(reply.text).toContain('"Studio 1" is of type "Lounge" now.')
    expect(written().rooms.find((r) => r.id === 'studio-1')?.properties).toEqual({ type: 'Lounge' })
  })

  it('renames as it always did when no use changes and nothing else is asked', async () => {
    const reply = ok(await call({ room: 'studio-1', name: 'Studio A' }))
    expect(reply.data?.['converted']).toBeUndefined()
    expect(written().rooms.find((r) => r.id === 'studio-1')?.name).toBe('Studio A')
  })

  it('refuses, writing nothing, a room knocked into itself, ensuite_use with ensuites merge, and an ensuite there is not', async () => {
    const self = await call({ ...lounge, with: ['studio-1'] })
    expect(self.isError).toBe(true)
    expect(self.text).toContain('"Studio 1" is the room given the new use')
    const both = await call({ ...lounge, ensuites: 'merge', ensuite_use: 'storage' })
    expect(both.isError).toBe(true)
    expect(both.text).toContain('pass one of the two')
    expect(written().rooms).toHaveLength(5)
    const none = await call({ room: 'corridor', use: 'storage', ensuites: 'merge' })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('No room serves only "Corridor"')
    expect(written().rooms).toHaveLength(5)
  })
})

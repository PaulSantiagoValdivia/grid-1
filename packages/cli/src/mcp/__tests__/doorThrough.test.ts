/**
 * CMD-74: a room field or fact read through a door, on the side it opens from and the side it
 * opens into, and the difference across it, in grid_find, grid_count and the door schedule.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const SUITE = [
  'walls outside 0.3 inside 0.1 height 3',
  'floor ground "Ground"',
  'room corr "Corridor" corridor 12 x 2 at 0,0',
  'room gown "Gowning" storage 4 x 4 north of corr',
  'room fill "Fill room" storage 4 x 4 east of gown',
  'room store "Store" storage 4 x 4 east of fill',
  'door d1 between corr and gown, centred, 0.9 wide, opens into gown',
  'door d2 between gown and fill, centred, 0.9 wide, opens into fill',
  'door d3 between corr and store, centred, 0.9 wide',
  'door d4 in corr south, centred, 1 wide, opens into corr',
  'door d5 between fill and store, centred, 0.9 wide, opens into store',
  'window w1 in fill north, centred, 1.2 wide',
]

let b: Bench
type Rec = Record<string, unknown>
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
const rows = (reply: Reply): Rec[] => (reply.data as { rows: Rec[] }).rows

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'suite.json', rooms: SUITE.join('\n') })
  // Rooms text hangs every door; d3 is left with no swing, as a plan drawn elsewhere may be.
  const plan = JSON.parse(readFileSync(join(b.folder, 'suite.json'), 'utf8')) as { openings: Rec[] }
  for (const opening of plan.openings) if (opening['id'] === 'd3') for (const key of ['swing', 'hinge']) delete opening[key]
  b.write('suite.json', plan)
  await ok('grid_set_facts', { plan: 'suite.json', parts: ['corr'], set: { pressure: 5 } })
  await ok('grid_set_facts', { plan: 'suite.json', parts: ['gown'], set: { pressure: 15 } })
  await ok('grid_set_facts', { plan: 'suite.json', parts: ['fill'], set: { pressure: 30 } })
  await ok('grid_set_facts', { plan: 'suite.json', parts: ['store'], set: { pressure: '10 Pa', grade: 'D' } })
})
afterAll(() => b.close())

describe('a room read through a door (CMD-74)', () => {
  it('gives each door the room it opens from and the room it opens into, by its swing', async () => {
    const reply = await ok('grid_find', { plan: 'suite.json', kind: ['door'], fields: ['from room', 'into room'] })
    expect(rows(reply)).toEqual([
      { id: 'd1', 'from room': 'corr', 'into room': 'gown' },
      { id: 'd2', 'from room': 'gown', 'into room': 'fill' },
      { id: 'd3', 'from room': null, 'into room': null },
      { id: 'd4', 'from room': 'outside', 'into room': 'corr' },
      { id: 'd5', 'from room': 'fill', 'into room': 'store' },
    ])
    const fields = await ok('grid_fields', { plan: 'suite.json', kind: ['door'] })
    expect((fields.data as { fields: { name: string }[] }).fields.map((f) => f.name)).toEqual(expect.arrayContaining(['from room', 'into room']))
  })

  it('reads a fact and a field Grid works out on each side, and the difference into less from', async () => {
    const reply = await ok('grid_find', { plan: 'suite.json', kind: ['door'], fields: ['from.pressure', 'into.pressure', 'across.pressure', 'into.area'] })
    const byId = Object.fromEntries(rows(reply).map((r) => [r['id'], r]))
    expect(byId['d1']).toMatchObject({ 'from.pressure': 5, 'into.pressure': 15, 'across.pressure': 10 })
    expect(byId['d2']).toMatchObject({ 'from.pressure': 15, 'into.pressure': 30, 'across.pressure': 15 })
    // A number on one side and a number with a unit on the other are never taken apart.
    expect(byId['d5']).toMatchObject({ 'from.pressure': 30, 'into.pressure': '10 Pa', 'across.pressure': null })
    // No room outside: nothing to read there, so no difference.
    expect(byId['d4']).toMatchObject({ 'from.pressure': null, 'into.pressure': 5, 'across.pressure': null })
    expect(byId['d2']!['into.area']).toBeGreaterThan(10)
    expect(reply.text).toContain('"across.pressure" 15')
  })

  it('reads a difference of text with the same unit on both sides', async () => {
    await ok('grid_set_facts', { plan: 'suite.json', parts: ['fill'], set: { pressure: '+20 Pa' } })
    const reply = await ok('grid_find', { plan: 'suite.json', kind: ['door'], where: ['across.pressure is set'], fields: ['across.pressure'] })
    expect(rows(reply)).toEqual([{ id: 'd1', 'across.pressure': 10 }, { id: 'd5', 'across.pressure': -10 }])
    await ok('grid_set_facts', { plan: 'suite.json', parts: ['fill'], set: { pressure: 30 } })
  })

  it('finds, counts and sums the doors by a value read through them', async () => {
    const small = await ok('grid_find', { plan: 'suite.json', kind: ['door'], where: ['across.pressure < 12'] })
    expect((small.data as { ids: string[] }).ids).toEqual(['d1'])
    const into = await ok('grid_find', { plan: 'suite.json', where: ['into.name = Fill room'] })
    expect((into.data as { ids: string[] }).ids).toEqual(['d2'])
    const count = await ok('grid_count', { plan: 'suite.json', kind: ['door'], by: 'across.pressure', sum: ['across.pressure'] })
    const groups = (count.data as { groups: { value: unknown; count: number }[]; total: { sums: Record<string, number>; missing: Record<string, number> } })
    expect(groups.groups.map((g) => [g.value, g.count])).toEqual([[10, 1], [15, 1], [null, 3]])
    expect(groups.total.sums['across.pressure']).toBe(25)
    expect(groups.total.missing['across.pressure']).toBe(3)
  })

  it('has no from or into side for a door that states no swing, nor for a window', async () => {
    const reply = await ok('grid_find', { plan: 'suite.json', kind: ['door', 'window'], fields: ['from room', 'across.pressure'] })
    const byId = Object.fromEntries(rows(reply).map((r) => [r['id'], r]))
    expect(byId['d3']).toEqual({ id: 'd3', 'from room': null, 'across.pressure': null })
    expect(byId['w1']).toEqual({ id: 'w1', 'from room': null, 'across.pressure': null })
  })

  it('refuses what cannot be read through a door, saying why', async () => {
    expect(await refused('grid_find', { plan: 'suite.json', fields: ['from.wall kind'] })).toContain('a room has no such field')
    expect(await refused('grid_find', { plan: 'suite.json', fields: ['into.from.pressure'] })).toContain('reads through a door twice')
    expect(await refused('grid_find', { plan: 'suite.json', fields: ['across.name'] })).toContain('read it on each side with from. and into. instead')
    expect(await refused('grid_find', { plan: 'suite.json', fields: ['into.centre'] })).toContain('holds coordinates')
    expect(await refused('grid_find', { plan: 'suite.json', fields: ['across.nothing here'] })).toContain('names no field of the plan')
  })
})

describe('the door schedule across each door (CMD-74)', () => {
  it('gives each door row its two sides, their values and the difference, in data, text and CSV', async () => {
    const reply = await ok('grid_schedule', { plan: 'suite.json', of: 'openings', across: 'pressure' })
    const byId = Object.fromEntries(rows(reply).map((r) => [r['id'], r]))
    expect(byId['d2']!['across']).toEqual({ field: 'pressure', from: { room: 'gown', value: 15 }, into: { room: 'fill', value: 30 }, difference: 15, unit: null })
    expect(byId['w1']!['across']).toBeNull()
    expect(reply.text).toContain('"pressure": from "Gowning" 15 into "Fill room" 30, a difference of +15')
    expect(reply.text).toContain('"pressure": the door states no swing')
    expect(reply.text).toContain('"pressure": from outside into "Corridor" 5\n')
    const csv = await ok('grid_schedule', { plan: 'suite.json', of: 'openings', across: 'pressure', format: 'csv' })
    const [head, ...lines] = csv.text.trim().split('\n')
    expect(head).toContain('opens from,pressure from,opens into,pressure into,pressure difference')
    expect(lines.find((line) => line.includes(',d2,'))).toMatch(/,gown,15,fill,30,15$/)
  })

  it('lists the doors of each type with the value across each, in the door schedule by type', async () => {
    const reply = await ok('grid_schedule', { plan: 'suite.json', of: 'doors', across: 'pressure' })
    const items = rows(reply).flatMap((r) => r['items'] as Rec[])
    expect(items.find((i) => i['id'] === 'd1')!['across']).toMatchObject({ difference: 10 })
    expect(reply.text).toContain('"pressure" across each door')
  })

  it('refuses across with a schedule that lists no door by itself, and a name no room has', async () => {
    expect(await refused('grid_schedule', { plan: 'suite.json', of: 'rooms', across: 'pressure' })).toContain('across goes with of=openings or of=doors')
    expect(await refused('grid_schedule', { plan: 'suite.json', across: 'pressure' })).toContain('across goes with of=openings or of=doors')
    expect(await refused('grid_schedule', { plan: 'suite.json', of: 'openings', across: 'wall kind' })).toContain('a room has no such field')
  })
})

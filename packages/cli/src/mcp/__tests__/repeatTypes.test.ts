/**
 * CMD-76: the rooms and blocks that repeat, as types, read the same by grid_schedule of=types,
 * grid_count by=type and grid_areas by=type. A floor of studios written as a unit, eight a side,
 * the two at the ends of the south row a size larger, on two floors.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { bench, type Bench, type Reply } from './replay/harness'

const TEXT = [
  'plan "Studios"',
  'walls outside 0.3 inside 0.15 height 2.8',
  'floor g "Ground floor" level 0',
  'unit studio w=3.4',
  '  room s "Studio {n}" bedroom $w x 5',
  '  room b "Shower {n}" bathroom 1.6 x 2 inside s corner nw wall 0.1 partition',
  '  door d between s and corridor, centred, 0.9 wide',
  '  door bd in b east, centred, 0.7 wide',
  '  window w in s south, centred, 1.5 wide',
  'end',
  'repeat studio 8 east as 1 at 0,0 first w=4 last w=4',
  'room corridor "Corridor" corridor * x 1.5 north of 1 until 8',
  'repeat studio 8 east as 11 north of corridor mirror north-south',
  'floor f1 "First floor" level 1',
  'copy g with openings',
  '',
].join('\n')

function studios(): FloorPlan {
  const out = compileRoomsText(TEXT)
  expect(out.problems).toEqual([])
  return parseFloorPlan({ ...out.plan, written: { from: 'rooms', revision: '0000000000000000', boundaries: {}, text: TEXT } })
}

let b: Bench
beforeAll(() => {
  const plan = studios()
  const typed = { ...plan, rooms: plan.rooms.map((r) => (r.use === 'bedroom' ? { ...r, roomType: 'Studio' } : r)) }
  b = bench({ 'studios.json': plan, 'typed.json': typed })
})
afterAll(() => b.close())

async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

type Row = { name: string; of: string; count: number; net: number; floors: { floor: string; count: number; where: string[] }[] }

describe('grid_schedule of=types', () => {
  it('names the studio types, counts them per floor and says where each is', async () => {
    const reply = await ok('grid_schedule', { plan: 'studios.json', of: 'types' })
    const rows = reply.data!['rows'] as Row[]
    const units = rows.filter((r) => r.of === 'unit')
    expect(units.map((r) => [r.name, r.count])).toEqual([['studio A', 28], ['studio B', 4]])
    expect(units[0]!.floors.map((f) => [f.floor, f.count])).toEqual([['g', 14], ['f1', 14]])
    expect(units[1]!.floors[0]!.where).toEqual(['1', '8'])
    expect(units[1]!.floors[1]!.where).toEqual(['f1-1', 'f1-8'])
    expect(units[1]!.net).toBeGreaterThan(units[0]!.net)
    expect(reply.text).toContain('"studio A" (unit): 28')
    expect(reply.text).toContain('"Ground floor": 14 (2, 3, 4, 5, 6, 7, 11, 12, 13, 14, 15, 16, …)')
    expect(reply.text).toContain(reply.data!['rule'] as string)
  })

  it('gives the same answer on every call', async () => {
    const first = await ok('grid_schedule', { plan: 'studios.json', of: 'types' })
    const again = await ok('grid_schedule', { plan: 'studios.json', of: 'types' })
    expect(again.data).toEqual(first.data)
  })

  it('counts one floor alone, and writes CSV', async () => {
    const one = await ok('grid_schedule', { plan: 'studios.json', of: 'types', floor: 'f1' })
    expect((one.data!['rows'] as Row[]).filter((r) => r.of === 'unit').map((r) => [r.name, r.count])).toEqual([['studio A', 14], ['studio B', 2]])
    const table = await ok('grid_schedule', { plan: 'studios.json', of: 'types', format: 'csv' })
    expect(table.text.split('\n')[0]).toBe('type,of,count,net m2 each,net m2 in all,use,holds,count per floor,where')
    expect(table.text).toContain('studio A,unit,28,')
  })

  it('refuses the openings\' own arguments', async () => {
    const reply = await b.call('grid_schedule', { plan: 'studios.json', of: 'types', narrower_than: 0.8 })
    expect(reply.isError).toBe(true)
  })
})

describe('grid_count and grid_areas by type', () => {
  it('counts by the repeat type where no room states a room type, and by the room type where one does', async () => {
    const found = await ok('grid_count', { plan: 'studios.json', kind: ['room'], by: 'type' })
    expect(found.data!['by']).toBe('repeat type')
    const groups = (found.data!['groups'] as { value: unknown; count: number }[]).map((g) => [g.value, g.count])
    // Each studio is two rooms: the studio and its shower.
    expect(groups).toContainEqual(['studio A', 56])
    expect(groups).toContainEqual(['studio B', 8])
    const typed = await ok('grid_count', { plan: 'typed.json', kind: ['room'], by: 'type' })
    expect(typed.data!['by']).toBe('room type')
    const repeat = await ok('grid_count', { plan: 'typed.json', kind: ['room'], by: 'repeat type', where: ['use = bedroom'] })
    expect((repeat.data!['groups'] as { value: unknown; count: number }[]).map((g) => [g.value, g.count])).toEqual([['studio A', 28], ['studio B', 4]])
  })

  it('adds the net by type to grid_areas', async () => {
    const reply = await ok('grid_areas', { plan: 'studios.json', by: 'type' })
    const byType = reply.data!['byType'] as { name: string; count: number; total: number }[]
    expect(byType.slice(0, 2).map((t) => [t.name, t.count])).toEqual([['studio A', 28], ['studio B', 4]])
    expect(reply.text).toContain('Net by type')
    expect(reply.text).toMatch(/"studio A": 28 × /)
    const plain = await ok('grid_areas', { plan: 'studios.json' })
    expect(plain.data!['byType']).toBeUndefined()
  })
})

/**
 * CMD-91: one change over many rooms or openings, written once and undone once; the brief's lines
 * a change did not move left out of its answer; and a floor added on top of a plan with no
 * building record.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { numberAfter } from '../batch'

/** A row of four 3 x 3 booths along a hall, each with its door. */
const BOOTHS = [
  'walls outside 0.2 inside 0.1 height 3',
  'room b1 "Booth" office 3 x 3 at 0,3',
  'room b2 "Booth" office 3 x 3 east of b1',
  'room b3 "Booth" office 3 x 3 east of b2',
  'room b4 "Booth" storage 3 x 3 east of b3',
  'room hall "Hall" corridor 12.3 x 2 south of b1',
  'door d1 between b1 and hall, centred, 0.8 wide, opens into b1',
  'door d2 between b2 and hall, centred, 0.8 wide, opens into b2',
  'door d3 between b3 and hall, centred, 0.8 wide, opens into b3',
  'door d4 between b4 and hall, centred, 0.9 wide, opens into b4',
  'door front in hall south, centred, 1.2 wide, opens in',
  '',
].join('\n')

type Raw = { rooms: { id: string; name: string; use?: string; number?: string; floor?: string }[]; openings: { id: string; width?: number; kind?: string }[]; floors?: { id: string; level: number }[] }

let b: Bench
afterEach(() => b?.close())
const read = (file: string): Raw => JSON.parse(readFileSync(join(b.folder, file), 'utf8')) as Raw
const historyLines = (file: string): number => readFileSync(join(b.folder, file.replace(/\.json$/, '.history.jsonl')), 'utf8').trim().split('\n').length
const areas = async (file: string): Promise<Map<string, number>> => {
  const found = await b.call('grid_find', { plan: file, kind: ['room'], fields: ['area'] })
  expect(found.isError, found.text).toBe(false)
  return new Map((found.data!['rows'] as { id: string; area: number }[]).map((row) => [row.id, row.area] as const))
}

describe('grid_change_rooms (CMD-91)', () => {
  it('makes the booths 4 m deep, their shared wall moved once, names and numbers them east to west, in one change undone in one step', async () => {
    b = bench({ 'expo.json': compileRoomsText(BOOTHS).plan })
    const before = await areas('expo.json')
    expect(before.get('b1')).toBeCloseTo(9, 2)
    const done = await b.call('grid_change_rooms', { plan: 'expo.json', where: ['name = Booth'], order: 'east-west', side: 'north', by: 1, name: 'Stand #', number_from: '101' })
    expect(done.isError, done.text).toBe(false)
    expect(done.text).toMatch(/Changed 4 rooms in one change/)
    expect(done.text).toMatch(/Numbered 4 rooms in turn, "101" to "104"/)
    const after = await areas('expo.json')
    // The booths' north wall is one wall: moved once, not once a booth.
    for (const id of ['b1', 'b2', 'b3', 'b4']) expect(after.get(id)).toBeCloseTo(12, 2)
    const rooms = new Map(read('expo.json').rooms.map((r) => [r.id, r] as const))
    // East to west: b3 first.
    expect(['b4', 'b3', 'b2', 'b1'].map((id) => rooms.get(id)!.name)).toEqual(['Stand 1', 'Stand 2', 'Stand 3', 'Stand 4'])
    expect(['b4', 'b3', 'b2', 'b1'].map((id) => rooms.get(id)!.number)).toEqual(['101', '102', '103', '104'])
    expect(rooms.get('hall')!.name).toBe('Hall')
    expect(historyLines('expo.json')).toBe(1)
    const undone = await b.call('grid_undo', { plan: 'expo.json' })
    expect(undone.isError, undone.text).toBe(false)
    const back = await areas('expo.json')
    for (const id of ['b1', 'b2', 'b3', 'b4']) expect(back.get(id)).toBeCloseTo(9, 2)
    expect(read('expo.json').rooms.find((r) => r.id === 'b1')!.name).toBe('Booth')
  })

  it('knocks three booths into one and splits each of the others, each in one call', async () => {
    b = bench({ 'expo.json': compileRoomsText(BOOTHS).plan })
    const merged = await b.call('grid_change_rooms', { plan: 'expo.json', rooms: ['b1', 'b2', 'b3'], merge: true, name: 'Big stand', out: 'merged.json' })
    expect(merged.isError, merged.text).toBe(false)
    const rooms = read('merged.json').rooms
    expect(rooms.map((r) => r.id).sort()).toEqual(['b1', 'b4', 'hall'])
    expect(rooms.find((r) => r.id === 'b1')!.name).toBe('Big stand')
    expect((await areas('merged.json')).get('b1')).toBeGreaterThan(27)
    const split = await b.call('grid_change_rooms', { plan: 'expo.json', rooms: ['b1', 'b2'], split_side: 'east', split_size: 1, split_name: 'Store #', split_use: 'storage', out: 'split.json' })
    expect(split.isError, split.text).toBe(false)
    const after = read('split.json').rooms
    expect(after.find((r) => r.id === 'b1-2')!.name).toBe('Store 1')
    expect(after.find((r) => r.id === 'b2-2')!.name).toBe('Store 2')
    const sizes = await areas('split.json')
    expect(sizes.get('b1-2')).toBeCloseTo(3, 2)
  })

  it('refuses a number another room has, and a room that is not there, with nothing written', async () => {
    b = bench({ 'expo.json': compileRoomsText(BOOTHS).plan })
    const fact = await b.call('grid_set_facts', { plan: 'expo.json', parts: ['hall'], number: '102' })
    expect(fact.isError, fact.text).toBe(false)
    const file = readFileSync(join(b.folder, 'expo.json'), 'utf8')
    const taken = await b.call('grid_change_rooms', { plan: 'expo.json', rooms: ['b1', 'b2', 'b3'], number_from: '101' })
    expect(taken.isError).toBe(true)
    expect(taken.text).toMatch(/"hall" has the number "102" already/)
    const unknown = await b.call('grid_change_rooms', { plan: 'expo.json', rooms: ['b1', 'b9'], use: 'office' })
    expect(unknown.isError).toBe(true)
    expect(unknown.text).toMatch(/"b9" is not in the plan/)
    const two = await b.call('grid_change_rooms', { plan: 'expo.json', rooms: ['b1'], merge: true, side: 'north', by: 1 })
    expect(two.isError).toBe(true)
    expect(readFileSync(join(b.folder, 'expo.json'), 'utf8')).toBe(file)
  })

  it('counts a number up in its last digits, as wide as it was written', () => {
    expect(numberAfter('G.01', 1, 1)).toBe('G.02')
    expect(numberAfter('G.09', 1, 1)).toBe('G.10')
    expect(numberAfter('101', 3, 2)).toBe('107')
    expect(numberAfter('A', 1, 1)).toBeNull()
  })
})

describe('grid_change_opening over many openings (CMD-91)', () => {
  it('gives a list of doors, and the doors a where picks, the same change in one call', async () => {
    b = bench({ 'expo.json': compileRoomsText(BOOTHS).plan })
    const listed = await b.call('grid_change_opening', { plan: 'expo.json', openings: ['d1', 'd2', 'd3'], width: 1, kind: 'double', out: 'listed.json' })
    expect(listed.isError, listed.text).toBe(false)
    expect(listed.text).toMatch(/Changed 3 openings in one change/)
    const doors = new Map(read('listed.json').openings.map((o) => [o.id, o] as const))
    for (const id of ['d1', 'd2', 'd3']) {
      expect(doors.get(id)!.width).toBeCloseTo(1, 6)
      expect(doors.get(id)!.kind).toBe('double')
    }
    expect(doors.get('d4')!.width).toBeCloseTo(0.9, 6)
    const picked = await b.call('grid_change_opening', { plan: 'expo.json', where: ['width < 0.85'], width: 0.85, out: 'picked.json' })
    expect(picked.isError, picked.text).toBe(false)
    const widths = new Map(read('picked.json').openings.map((o) => [o.id, o.width] as const))
    expect([widths.get('d1'), widths.get('d2'), widths.get('d3'), widths.get('d4'), widths.get('front')]).toEqual([0.85, 0.85, 0.85, 0.9, 1.2])
    const none = await b.call('grid_change_opening', { plan: 'expo.json', width: 1 })
    expect(none.isError).toBe(true)
    const moved = await b.call('grid_change_opening', { plan: 'expo.json', openings: ['d1', 'd2'], room: 'b1', side: 'north' })
    expect(moved.isError).toBe(true)
  })
})

describe('the brief in a change\'s answer (CMD-91)', () => {
  it('lists the lines the change moved and the lines missed, and counts the rest', async () => {
    b = bench({ 'expo.json': compileRoomsText(BOOTHS).plan })
    b.write('expo.brief.json', { version: '1', rooms: [{ name: 'Booth', area: 9, level: 'must', source: 'given', quote: 'booths of 9 m2' }, { name: 'Hall', area: 20, level: 'must', source: 'given', quote: 'a hall of 20 m2' }] })
    const moved = await b.call('grid_move_room_side', { plan: 'expo.json', room: 'hall', side: 'south', by: 1 })
    expect(moved.isError, moved.text).toBe(false)
    expect(moved.text, moved.text).toMatch(/"Hall"/)
    expect(moved.text, moved.text).toMatch(/Lines met or open as they were before the change, left out: 4 \(4 met\)/)
    expect(moved.text).toMatch(/missed \(must\): "Hall" area asked 20/)
    expect(moved.text).not.toMatch(/"Booth" area/)
    const named = await b.call('grid_rename_room', { plan: 'expo.json', room: 'b4', use: 'office' })
    expect(named.isError, named.text).toBe(false)
    expect(named.text).toMatch(/missed \(must\): "Hall" area asked 20/)
    expect(named.text).toMatch(/left out: 4 \(4 met\)/)
    expect((named.data!['brief'] as { lines: unknown[] }).lines).toHaveLength(5)
  })
})

describe('grid_add_storey on a plan with no building record (CMD-91)', () => {
  it('adds a floor on top laid out like the one below, and writes the implied floor', async () => {
    b = bench({ 'expo.json': compileRoomsText(BOOTHS).plan })
    const added = await b.call('grid_add_storey', { plan: 'expo.json' })
    expect(added.isError, added.text).toBe(false)
    const plan = read('expo.json')
    expect(plan.floors!.length).toBe(2)
    const top = plan.floors!.find((f) => f.level === 1)!
    expect(plan.rooms.filter((r) => r.floor === top.id)).toHaveLength(5)
    expect(plan.rooms).toHaveLength(10)
    const check = await b.call('grid_check', { plan: 'expo.json' })
    expect(check.isError, check.text).toBe(false)
  })
})

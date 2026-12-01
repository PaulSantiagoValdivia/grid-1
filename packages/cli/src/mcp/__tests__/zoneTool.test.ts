/**
 * CMD-75: zones marked in one open lounge through `grid_mark_zone`, and read back as zones by the
 * tools that measure and count: `grid_areas`, `grid_measure what=seats` and `grid_count`.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { inspectPlan } from '@ongrid/rules'
import { USE_FILLS } from '@ongrid/viewer/src/picture/look'
import { drawPlan } from '../../draw/drawPlan'
import { sheetPages } from '../../sheet/pages'
import { bench, type Bench, type Reply } from './replay/harness'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, height: 3.5, kind: 'exterior' })
const chair = (id: string, x: number, y: number) => ({ id, kind: 'chair', at: [x, y], size: [0.5, 0.5], height: 0.9 })

/** A 30 × 19 m lounge with three stools at a bar in its middle and a table for four by its south wall. */
const LOUNGE = {
  version: '1',
  units: 'm',
  walls: [wall('s', [0, 0], [30, 0]), wall('e', [30, 0], [30, 19]), wall('n', [30, 19], [0, 19]), wall('w', [0, 19], [0, 0])],
  rooms: [{ id: 'lounge', name: 'Lounge', use: 'living', boundary: ['s', 'e', 'n', 'w'] }],
  openings: [{ id: 'door', wall: 's', type: 'door', offset: 14, width: 1.8, height: 2.1 }],
  items: [
    { id: 'stool-1', kind: 'stool', at: [11, 9], size: [0.4, 0.4], height: 0.75 },
    { id: 'stool-2', kind: 'stool', at: [12, 9], size: [0.4, 0.4], height: 0.75 },
    { id: 'stool-3', kind: 'stool', at: [13, 9], size: [0.4, 0.4], height: 0.75 },
    { id: 't1', kind: 'table', at: [5, 2], size: [1.2, 0.8], height: 0.75 },
    chair('t1-n', 5, 2.7), chair('t1-s', 5, 1.3), chair('t1-e', 5.9, 2), chair('t1-w', 4.1, 2),
  ],
}

let b: Bench
async function call(tool: string, args: Record<string, unknown>, error = false): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(error)
  return reply
}
const rooms = (file: string): Record<string, unknown>[] => (JSON.parse(readFileSync(join(b.folder, file), 'utf8')) as { rooms: Record<string, unknown>[] }).rooms

beforeAll(() => {
  b = bench({ 'lounge.json': LOUNGE })
})
afterAll(() => b.close())

describe('grid_mark_zone (CMD-75)', () => {
  it('marks a bar by its outline and a dining strip by its depth, and answers each one\'s area and seats', async () => {
    const bar = await call('grid_mark_zone', { plan: 'lounge.json', room: 'lounge', name: 'Bar', use: 'dining', outline: ['10,8', '16,8', '16,12', '10,12'] })
    expect(bar.text).toContain('Marked the zone "Bar" ("bar", dining) in "Lounge", by the outline given: 24.00 m², 4.3% of the room.')
    expect((bar.data as { zone: Record<string, unknown> }).zone).toMatchObject({ id: 'bar', room: 'lounge', area: 24, seats: 3, items: ['stool-1', 'stool-2', 'stool-3'] })
    const dining = await call('grid_mark_zone', { plan: 'lounge.json', room: 'lounge', zone: 'dining', name: 'Dining', use: 'comedor', side: 'south', depth: '400 cm' })
    expect((dining.data as { zone: Record<string, unknown> }).zone).toMatchObject({ id: 'dining', use: 'dining', area: 118.8, seats: 4, covers: 4 })
    expect(rooms('lounge.json').map((r) => [r['id'], r['partOf'] ?? null])).toEqual([['lounge', null], ['bar', 'lounge'], ['dining', 'lounge']])
  })

  it('is read as zones by grid_areas, grid_measure what=seats and grid_count', async () => {
    const areas = await call('grid_areas', { plan: 'lounge.json' })
    const listed = (areas.data as { floors: { rooms: { id: string; net: number; zoneOf?: string }[] }[] }).floors[0]!.rooms
    expect(listed.find((r) => r.id === 'lounge')!.net).toBeCloseTo(555.39, 2)
    expect(listed.filter((r) => r.zoneOf === 'lounge').map((r) => r.id)).toEqual(['bar', 'dining'])
    const seats = await call('grid_measure', { plan: 'lounge.json', what: 'seats', room: 'lounge' })
    expect(seats.text).toContain('Its zones: "Bar" 3 seats')
    const byZone = await call('grid_count', { plan: 'lounge.json', kind: ['item'], by: 'item zone', sum: ['seats'] })
    const groups = (byZone.data as { groups: { value: unknown; sums: Record<string, number> }[] }).groups
    expect(Object.fromEntries(groups.map((g) => [String(g.value), g.sums['seats']]))).toMatchObject({ bar: 3, dining: 4 })
  })

  it('is drawn with its name, kept off the sheet\'s room rows, and makes no drawing problem', async () => {
    const plan = parseFloorPlan(JSON.parse(readFileSync(join(b.folder, 'lounge.json'), 'utf8')))
    const svg = await drawPlan(plan, { format: 'svg' })
    for (const name of ['Lounge', 'Bar', 'Dining']) expect(svg).toContain(`>${name}<`)
    // Coloured by use, the zones are filled as dining over the lounge's living.
    const coloured = await drawPlan(plan, { format: 'svg', show: { colourBy: 'use' } })
    expect(coloured).toContain(`fill="${USE_FILLS.dining}"`)
    expect(coloured).toContain(`fill="${USE_FILLS.living}"`)
    const sheet = sheetPages({ file: 'lounge.json', plan, ...validatePlan(plan) }, null, 'client', { name: 'lounge', date: new Date(0) })
    const table = sheet.pages.map((page) => page.table).find((t) => t !== null && t !== undefined)!
    expect(table.rows.map((row) => row.name)).toEqual(['Lounge'])
    const lines = inspectPlan(plan).lines.map((l) => l.code)
    const before = inspectPlan(parseFloorPlan(LOUNGE)).lines.map((l) => l.code)
    expect(lines).toEqual(before)
  })

  it('takes a zone out with remove, and refuses a call that says nowhere', async () => {
    const nowhere = await call('grid_mark_zone', { plan: 'lounge.json', room: 'lounge', name: 'Window seats' }, true)
    expect(nowhere.text).toContain('Say where the zone is')
    const both = await call('grid_mark_zone', { plan: 'lounge.json', room: 'lounge', name: 'Window seats', side: 'north' }, true)
    expect(both.text).toContain('With side, give one of depth')
    await call('grid_mark_zone', { plan: 'lounge.json', room: 'lounge', zone: 'bar', remove: true, out: 'no-bar.json' })
    expect(rooms('no-bar.json').map((r) => r['id'])).toEqual(['lounge', 'dining'])
  })
})

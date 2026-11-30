/**
 * VEW-91: a pond on the site through the tools: added, resized, moved and removed with
 * grid_change_site kind=water, and measured by grid_measure what=site. The pond is 20 m square,
 * its sides falling 3 m across per metre, a shelf 2 m wide 0.5 m down, its bottom 2 m down and
 * the top of its bank 1 m up: 400 m² of water, an 80 m shoreline, a 231 m² shelf band and 290 m³
 * under the water, by hand.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const HOUSE = ['walls outside 0.3 inside 0.1 height 2.7', 'room living "Living" living 8.4 x 9.4 at 0.3,0.3', 'door front in living south, centred, 0.9 wide, opens in']
const POND = { action: 'add', kind: 'water', id: 'pond', label: 'Pond', points: ['20,0', '40,0', '40,20', '20,20'], level: 0, bank: 1, bottom: -2, slope: 3, shelf_width: 2, shelf_depth: 0.5 }

let b: Bench
const water = (name: string): Record<string, unknown>[] => ((JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as { site?: { water?: Record<string, unknown>[] } }).site?.water ?? [])
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'house.json', rooms: HOUSE.join('\n') })
  await ok('grid_write_rooms', { plan: 'feet.json', rooms: ['display ft-in numbers m', ...HOUSE].join('\n') })
})
afterAll(() => b.close())

describe('VEW-91 a pond through grid_change_site', () => {
  it('adds one with its levels, slope and shelf, and answers with its figures', async () => {
    const reply = await ok('grid_change_site', { plan: 'house.json', ...POND, out: 'pond.json' })
    expect(water('pond.json')).toEqual([{ id: 'pond', label: 'Pond', points: [[20, 0], [40, 0], [40, 20], [20, 20]], level: 0, bank: 1, bottom: -2, slope: 3, shelf: { width: 2, depth: 0.5 } }])
    expect(reply.text).toContain('Added the water pond, water level 0.00 m: 400.00 m² of water, its shoreline 80.00 m, 668.71 m² inside the top of its bank.')
    expect((reply.data!['water'] as Record<string, unknown>[])[0]).toMatchObject({ id: 'pond', area: 400, shoreline: 80, shelfBand: 231, volumeBelow: 290 })
  })

  it('refuses a bank below the water, a shelf without its depth, and a thing\'s fields on water', async () => {
    expect((await b.call('grid_change_site', { plan: 'house.json', ...POND, bank: -1 })).text).toContain('bank is below the water')
    expect((await b.call('grid_change_site', { plan: 'house.json', ...POND, shelf_depth: undefined })).text).toContain('A shelf needs shelf_width and shelf_depth')
    // ARE-90: a level is any thing's; a bank is a pond's or lake's alone.
    expect((await b.call('grid_change_site', { plan: 'house.json', action: 'add', kind: 'tree', at: '1,1', bank: 0 })).text).toContain("are a pond's or lake's")
    expect((await b.call('grid_change_site', { plan: 'house.json', ...POND, level: undefined })).text).toContain('give level')
  })

  it('resizes, moves and removes it by id', async () => {
    await ok('grid_change_site', { plan: 'house.json', ...POND, out: 'edit.json' })
    await ok('grid_change_site', { plan: 'edit.json', action: 'resize', id: 'pond', level: -0.2, shelf_width: 3 })
    expect(water('edit.json')[0]).toMatchObject({ level: -0.2, shelf: { width: 3, depth: 0.5 } })
    await ok('grid_change_site', { plan: 'edit.json', action: 'move', id: 'pond', by: '0,5' })
    expect(water('edit.json')[0]!['points']).toEqual([[20, 5], [40, 5], [40, 25], [20, 25]])
    await ok('grid_change_site', { plan: 'edit.json', action: 'remove', id: 'pond' })
    expect(water('edit.json')).toEqual([])
  })
})

describe('VEW-91 a pond through grid_measure what=site', () => {
  it('gives its area, shoreline, shelf band, bank area and volumes, and the volume between two levels', async () => {
    await ok('grid_change_site', { plan: 'house.json', ...POND, out: 'measured.json' })
    const reply = await ok('grid_measure', { plan: 'measured.json', what: 'site', levels: '-2 -0.5' })
    expect(reply.text).toContain("The site's ponds and lakes")
    expect(reply.text).toContain('"Pond": water level 0.00 m; 400.00 m² of water; shoreline 80.00 m; shelf band 231.00 m²')
    expect(reply.text).toContain('290.0 m³ from the bottom at -2.00 m up to the water level')
    expect(reply.text).toContain('118.5 m³ between -2.00 m and -0.50 m')
    const answer = (reply.data!['answer'] as { water: Record<string, unknown>[] }).water[0]!
    expect(answer).toMatchObject({ area: 400, shoreline: 80, shelfBand: 231, volumeBelow: 290, between: { low: -2, high: -0.5, volume: 118.5 } })
    expect(answer['bankArea'] as number).toBeGreaterThan(668)
    expect((await b.call('grid_measure', { plan: 'measured.json', what: 'site', levels: '-2' })).text).toContain('levels takes two levels')
  })

  it('gives it in feet with acres and acre-feet on a plan shown in feet', async () => {
    await ok('grid_change_site', { plan: 'feet.json', ...POND, out: 'feetPond.json' })
    const reply = await ok('grid_measure', { plan: 'feetPond.json', what: 'site' })
    expect(reply.text).toMatch(/"Pond": water level 0'-0"; 4306 sq ft \(400\.00 m²\) \(0\.099 acres\) of water/)
    expect(reply.text).toMatch(/10241 ft³ \(0\.235 acre-ft\) from the bottom/)
  })
})

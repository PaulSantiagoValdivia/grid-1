/**
 * ARE-95, as an agent meets it: a community of 20 lots written in one call as two rows along a
 * road, with no wall and no room; facts and a house type set on some by id; the lots found and
 * counted by their status, type and view; and each house's figures rolled up per lot and in
 * totals. The house type is an 8.7 × 10.6 m house of two bedrooms on one floor; the lots are 15 m
 * wide and 30 m deep, north and south of a road along y = 0 to 8.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const HOUSE = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'room living "Living" living 5 x 10 at 0.3,0.3',
  'room bed1 "Bedroom 1" bedroom 3 x 5 east of living',
  'room bed2 "Bedroom 2" bedroom 3 x 4.9 north of bed1',
  'door front in living south, centred, 0.9 wide, opens in',
]

const COMMUNITY = { version: '1', walls: [], openings: [], rooms: [], site: { name: 'Lakeside Fields', boundary: [[0, -30], [150, -30], [150, 38], [0, 38]] } }

let b: Bench
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

interface LotData { id: string; area: number; status: string | null; type: string | null; view: string | null; points?: unknown; house: null | { plan: string; turn: number; mirror: boolean; bedrooms: number; storeys: number; net: number; footprint: number | null; coverage: number | null; outside: number } | { plan: string; why: string } }
interface LotsData { lots: LotData[]; area: number; byStatus: { value: string | null; lots: number; area: number; houses: number }[]; byType: { value: string | null; lots: number }[]; houses: { count: number; bedrooms: number; net: number } }

beforeAll(async () => {
  b = bench({ 'community.json': COMMUNITY })
  await ok('grid_write_rooms', { plan: 'house-a.json', rooms: HOUSE.join('\n') })
})
afterAll(() => b.close())

describe('grid_set_lots (ARE-95)', () => {
  it('writes 20 lots in one call as two rows along the road, with no wall or room', async () => {
    const reply = await ok('grid_set_lots', {
      plan: 'community.json',
      rows: [
        { prefix: 'L', count: 10, width: 15, depth: 30, at: '0,8', status: 'available', type: 'standard', house: 'house-a.json' },
        { prefix: 'L', start: 11, count: 10, width: 15, depth: 30, at: '0,0', side: 'right', status: 'available', type: 'standard', view: 'lake' },
      ],
    })
    expect(reply.text).toContain('Added 20 lots: L1, L2')
    expect(reply.text).toContain('20 lots on the site, 9000.00 m² in all')
    const plan = JSON.parse((await import('fs')).readFileSync(`${b.folder}/community.json`, 'utf8')) as { walls: unknown[]; rooms: unknown[]; site: { lots: { id: string; points: number[][]; house?: { turn?: number } }[] } }
    expect(plan.walls).toEqual([])
    expect(plan.rooms).toEqual([])
    expect(plan.site.lots).toHaveLength(20)
    expect(plan.site.lots[0]!.points).toEqual([[0, 8], [15, 8], [15, 38], [0, 38]])
    expect(plan.site.lots[10]!.points).toEqual([[0, 0], [0, -30], [15, -30], [15, 0]])
    // A house in a row faces the row's line: north of the road, its front to the south.
    expect(plan.site.lots[0]!.house!.turn).toBe(0)
  })

  it('changes some lots by id and keeps the rest of each', async () => {
    const reply = await ok('grid_set_lots', {
      plan: 'community.json',
      lots: [
        { id: 'L3', status: 'sold', facts: { price: 189000 } },
        { id: 'L4', status: 'sold', type: 'corner', mirror: true },
        { id: 'L12', status: 'reserved', house: 'house-a.json', turn: 180 },
        { id: 'L13', house: 'missing.json' },
      ],
    })
    expect(reply.text).toContain('Changed 4 lots: L3, L4, L12, L13.')
    const data = (reply.data as { lots: LotsData }).lots
    const l4 = data.lots.find((lot) => lot.id === 'L4')!
    expect(l4.status).toBe('sold')
    expect(l4.type).toBe('corner')
    expect(l4.house).toMatchObject({ plan: 'house-a.json', mirror: true, turn: 0, bedrooms: 2, storeys: 1 })
    expect(data.lots.find((lot) => lot.id === 'L13')!.house).toMatchObject({ plan: 'missing.json' })
    expect(reply.text).toContain('"L13": 450.00 m²; status "available", type "standard", view "lake"; house "missing.json" cannot be read: There is no file missing.json.')
  })

  it('refuses a new lot with no corners, a lot twice and a lot it does not hold, writing nothing', async () => {
    const before = await ok('grid_lots', { plan: 'community.json' })
    const none = await b.call('grid_set_lots', { plan: 'community.json', lots: [{ id: 'L99', status: 'sold' }] })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('Lot L99 is new: give its points')
    const twice = await b.call('grid_set_lots', { plan: 'community.json', lots: [{ id: 'L1', status: 'sold' }, { id: 'L1', view: 'park' }] })
    expect(twice.isError).toBe(true)
    expect(twice.text).toContain('Lot L1 is given twice')
    const gone = await b.call('grid_set_lots', { plan: 'community.json', remove: ['L77'] })
    expect(gone.isError).toBe(true)
    expect((await ok('grid_lots', { plan: 'community.json' })).text).toBe(before.text)
  })
})

describe('grid_lots and the query tools read the lots (ARE-95)', () => {
  it('rolls each house\'s figures up per lot and in totals by status and type', async () => {
    const reply = await ok('grid_lots', { plan: 'community.json' })
    const data = reply.data as unknown as LotsData
    expect(data.lots).toHaveLength(20)
    const l1 = data.lots[0]!
    expect(l1.area).toBe(450)
    const house = l1.house as { net: number; footprint: number; coverage: number; outside: number; bedrooms: number }
    expect(house.bedrooms).toBe(2)
    expect(house.net).toBeGreaterThan(70)
    expect(house.footprint).toBeCloseTo(8.7 * 10.6, 1)
    expect(house.coverage).toBeCloseTo((8.7 * 10.6) / 450, 2)
    expect(house.outside).toBe(0)
    // Ten houses north of the road and the one on L12: L13's plan cannot be read.
    expect(data.houses.count).toBe(11)
    expect(data.houses.bedrooms).toBe(22)
    expect(data.byStatus).toEqual([
      { value: 'available', lots: 17, area: 7650, houses: 8 },
      { value: 'sold', lots: 2, area: 900, houses: 2 },
      { value: 'reserved', lots: 1, area: 450, houses: 1 },
    ])
    expect(reply.text).toContain('By status: "available" 17 (7650.00 m²); "sold" 2 (900.00 m²); "reserved" 1 (450.00 m²).')
    expect(reply.text).toContain('By type: "standard" 19 (8550.00 m²); "corner" 1 (450.00 m²).')
    expect(reply.text).toContain('The houses on the lots, 11 of them: 22 bedrooms')
    expect(reply.text).toContain('"L4": 450.00 m²; status "sold", type "corner"; house "house-a.json" (mirrored): 1 storey, 2 bedrooms, 79.70 m² net, 81.00 m² gross internal, a footprint of 92.22 m², 20.5% of the lot')
  })

  it('finds and counts lots by status, type, view and the house\'s figures, and their own facts', async () => {
    const sold = await ok('grid_find', { plan: 'community.json', kind: ['lot'], where: ['status = sold'], fields: ['status', 'lot type', 'bedrooms'] })
    expect((sold.data as { ids: string[] }).ids).toEqual(['L3', 'L4'])
    const lake = await ok('grid_count', { plan: 'community.json', kind: ['lot'], where: ['view = lake'], by: 'status' })
    const groups = Object.fromEntries((lake.data as { groups: { value: unknown; count: number }[] }).groups.map((g) => [String(g.value), g.count]))
    expect(groups).toEqual({ available: 9, reserved: 1 })
    const priced = await ok('grid_find', { plan: 'community.json', kind: ['lot'], where: ['price > 100000'] })
    expect((priced.data as { ids: string[] }).ids).toEqual(['L3'])
    const built = await ok('grid_count', { plan: 'community.json', kind: ['lot'], where: ['bedrooms >= 2'] })
    expect((built.data as { total: { count: number } }).total.count).toBe(11)
    const fields = await ok('grid_fields', { plan: 'community.json', kind: ['lot'] })
    expect((fields.data as { kinds: { kind: string; count: number }[] }).kinds).toEqual([{ kind: 'lot', count: 20 }])
  })

  it('takes lots off the site', async () => {
    const reply = await ok('grid_set_lots', { plan: 'community.json', remove: ['L20', 'L19'], out: 'fewer.json' })
    expect(reply.text).toContain('Took 2 lots L20, L19 off the site.')
    expect(((await ok('grid_lots', { plan: 'fewer.json' })).data as unknown as LotsData).lots).toHaveLength(18)
  })

  it('says a site with no lots has none', async () => {
    const reply = await ok('grid_lots', { plan: 'house-a.json' })
    expect(reply.text).toContain('The site states no lots: write them with grid_set_lots, never as rooms.')
  })
})

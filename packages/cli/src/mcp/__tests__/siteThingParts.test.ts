/**
 * WRT-90: the site's things asked of as parts: grid_find and grid_count by their kind, label,
 * length and area, grid_measure what=between to and from one by its id, and grid_view's crop
 * framing one. A 9 × 10 m house, its outside faces from 0,0 to 9,10, with a beach and a fence.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const PLAN = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'room living "Living" living 8.4 x 9.4 at 0.3,0.3',
  'door front in living south, centred, 0.9 wide, opens in',
  'plot 40 x 40 at -10,-20',
  'site beach 20,-20 30,-20 30,10 20,10',
  'site fence f1 -10,-20 30,-20',
  'site lawn 0,11 9,11 9,18 0,18',
  'site parking cp 10,-18 18,-18 18,-10 10,-10 bays 8',
]

let b: Bench
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'site.json', rooms: PLAN.join('\n') })
})
afterAll(() => b.close())

describe('the site\'s things as parts (WRT-90)', () => {
  it('lists them in grid_fields, and finds and counts them by kind, label and area', async () => {
    const fields = (await ok('grid_fields', { plan: 'site.json', kind: ['site'] })).data as { kinds: { kind: string; count: number }[]; fields: { name: string }[] }
    expect(fields.kinds).toEqual([{ kind: 'site', count: 4 }])
    expect(fields.fields.map((f) => f.name)).toEqual(expect.arrayContaining(['site kind', 'label', 'length', 'area', 'bays']))
    const big = await ok('grid_find', { plan: 'site.json', kind: ['site'], where: ['area >= 60'], fields: ['site kind', 'label', 'area'] })
    expect(big.text).toContain('beach')
    expect(big.text).toContain('lawn')
    expect(big.text).toContain('parking')
    expect(big.text).not.toContain('f1')
    const counted = await ok('grid_count', { plan: 'site.json', kind: ['site'], by: 'site kind' })
    const groups = Object.fromEntries((counted.data as { groups: { value: unknown; count: number }[] }).groups.map((g) => [String(g.value), g.count]))
    expect(groups).toEqual({ other: 1, fence: 1, lawn: 1, parking: 1 })
  })

  it('measures from the building to a site thing by its id', async () => {
    const reply = await ok('grid_measure', { what: 'between', plan: 'site.json', from: 'living', to: 'other-1' })
    const answer = (reply.data as { answer: { to: { kind: string; id: string }; distance: number } }).answer
    expect(answer.to).toEqual({ kind: 'site', id: 'other-1' })
    expect(answer.distance).toBeCloseTo(20 - 8.7, 6)
  })

  it('crops a view to a site thing', async () => {
    const reply = await ok('grid_view', { plan: 'site.json', kind: 'plan', crop: 'cp' })
    expect(reply.text).toContain('cropped to site thing "cp"')
  })
})

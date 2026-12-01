/**
 * CNT-67: fixtures set out from the wall faces through the tools. A bathroom whose inside faces
 * run from 0,0 to 2.4,2, with a WC against its south face and a shower in its north-east corner,
 * turned to face west; a bedroom east of it with a bed in it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const FLAT = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room bath "Bathroom" bathroom 2.4 x 2 at 0,0',
  'room bed "Bedroom" bedroom 3.5 x 4 east of bath',
  'door d1 between bath and bed, centred, 0.8 wide',
]

let b: Bench
type Rec = Record<string, unknown>
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'flat.json', rooms: FLAT.join('\n') })
  await ok('grid_add_item', { plan: 'flat.json', name: 'toilet', id: 'wc', width: 0.4, depth: 0.65, x: 0.6, y: 0.325 })
  await ok('grid_add_item', { plan: 'flat.json', name: 'shower', id: 'sh', width: 0.9, depth: 0.9, x: 1.95, y: 1.55, turn: 90 })
  await ok('grid_add_item', { plan: 'flat.json', name: 'bed', id: 'bed1', width: 1.4, depth: 2, x: 4.5, y: 2.2 })
})
afterAll(() => b.close())

describe('grid_schedule of=setout', () => {
  it('sets each fixture out from the wall faces, room by room, with a shower\'s outlet', async () => {
    const reply = await ok('grid_schedule', { plan: 'flat.json', of: 'setout' })
    const rows = (reply.data as Rec)['rows'] as Rec[]
    // Fixtures only: the bed is furniture.
    expect(rows.map((r) => r['id'])).toEqual(['wc', 'sh'])
    expect(rows[0]).toMatchObject({ room: 'bath', centre: { toward: 'left', distance: 0.6 }, front: { distance: 0.65, gap: 0 }, outlet: null })
    expect(rows[0]!['backsOnto']).toBe((rows[0]!['front'] as Rec)['wall'])
    expect(rows[1]).toMatchObject({ turn: 90, centre: { toward: 'right', distance: 0.45 }, front: { distance: 0.9, gap: 0 }, outlet: { at: [1.95, 1.55], fromSide: 0.45, fromBack: 0.45 } })
    expect(reply.text).toContain('Set-out of 2 fixtures from the wall faces, by room:')
    expect(reply.text).toContain('In "Bathroom":')
    expect(reply.text).toContain('1. toilet "wc" (toilet), at 0.60 m, 0.33 m, turned 0°: centre line 0.60 m from the face of wall "ext-west-1" to its left; front 0.65 m from the face of wall "ext-south", which it backs onto')
    expect(reply.text).toContain('2. shower "sh" (shower), at 1.95 m, 1.55 m, turned 90°: centre line 0.45 m from the face of wall "ext-north-1" to its right; front 0.90 m from the face of wall "w-bath-bed", which it backs onto; outlet 0.45 m from that side face and 0.45 m from the face behind')
    expect(reply.text).toContain('not a maker\'s figure')
  })

  it('writes the table as CSV', async () => {
    const reply = await ok('grid_schedule', { plan: 'flat.json', of: 'setout', format: 'csv' })
    const [head, first] = reply.text.split('\n')
    expect(head).toContain('centre line from side')
    expect(head).toContain('backs onto')
    expect(first).toMatch(/^1,wc,toilet,/)
  })
})

describe('grid_schedule of=fixtures', () => {
  it('gives each item its place, turn and the wall it backs onto', async () => {
    const reply = await ok('grid_schedule', { plan: 'flat.json', of: 'fixtures' })
    const fixtures = (reply.data as Rec)['fixtures'] as Rec[]
    expect(fixtures.map((r) => [r['id'], r['at'], r['turn']])).toEqual([['wc', [0.6, 0.325], 0], ['sh', [1.95, 1.55], 90], ['bed1', [4.5, 2.2], 0]])
    expect(fixtures[0]!['backsOnto']).toEqual(expect.any(String))
    expect(fixtures[2]!['backsOnto']).toBeNull()
    expect(reply.text).toContain('toilet "wc" (toilet), in "Bathroom": 0.40 m wide × 0.65 m deep × 0.80 m high, at 0.60 m, 0.33 m, turned 0°, backs onto wall "ext-south"')
    expect(reply.text).toMatch(/bed "bed1" \(bed\), in "Bedroom": .*, backs onto no wall/)
    const csv = await ok('grid_schedule', { plan: 'flat.json', of: 'fixtures', format: 'csv' })
    expect(csv.text.split('\n')[0]).toContain('turn')
    expect(csv.text.split('\n')[0]).toContain('backs onto')
  })
})

describe('grid_view marks setout', () => {
  it('draws each fixture\'s set-out dimensions on the plan and says so', async () => {
    const reply = await ok('grid_view', { plan: 'flat.json', kind: 'plan', marks: ['setout'] })
    expect(reply.text).toContain('each fixture\'s set-out')
    expect(reply.image).toBeDefined()
  })
})

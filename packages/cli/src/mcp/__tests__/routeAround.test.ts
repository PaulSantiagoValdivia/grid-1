import { afterAll, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { bench, type Reply } from './replay/harness'

/**
 * ARE-107: a route kept out of rooms (avoid), or kept to some (keep_to), and other routes
 * measured beside it with the rooms they share (compare). A small clinic: two consulting rooms
 * and a theatre in a row, doors between them, and a corridor in two halves along their south side
 * with a door from the first consulting room and one from the theatre. The way with the fewest
 * rooms from the first consulting room to the theatre cuts through the second.
 */
const TEXT =
  'plan "Clinic"\n' +
  'walls outside 0.2 inside 0.1 height 2.7\n' +
  'room c1 "Consult 1" treatment 3 x 3 centre at 0,3\n' +
  'room c2 "Consult 2" treatment 3 x 3 centre at 3,3\n' +
  'room th "Theatre" operating 3 x 3 centre at 6,3\n' +
  'room cw "Corridor west" corridor 4.5 x 2 centre at 0,1\n' +
  'room ce "Corridor east" corridor 4.5 x 2 centre at 4.5,1\n' +
  'room store "Store" storage 2 x 1 centre at 7,0\n' +
  'door d12 between c1 and c2, centred, 0.9 wide\n' +
  'door d2t between c2 and th, centred, 0.9 wide\n' +
  'door dc1 between c1 and cw, centred, 0.9 wide\n' +
  'door dth between th and ce, centred, 0.9 wide\n' +
  'door dcc between cw and ce, centred, 1.2 wide\n' +
  'door dst between ce and store, centred, 0.8 wide\n' +
  'door front in cw west, centred, 1 wide\n'

const written = compileRoomsText(TEXT)
const plan = written.plan as unknown as { rooms: { id: string; properties?: Record<string, string> }[] }
for (const room of plan.rooms) if (room.id === 'c2' || room.id === 'c1') room.properties = { zone: 'clinical' }
// A zone of the second consulting room, its whole outline: kept out of, it keeps out of its room.
const zoned = JSON.parse(JSON.stringify(plan)) as { rooms: { id: string; name: string; partOf?: string; boundary: string[] }[] }
zoned.rooms.push({ ...zoned.rooms.find((r) => r.id === 'c2')!, id: 'c2-desk', name: 'Desk', partOf: 'c2', properties: undefined } as never)
const b = bench({ 'clinic.json': plan, 'zoned.json': zoned })
afterAll(() => b.close())

async function ok(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_measure', { plan: 'clinic.json', what: 'route', ...args })
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

async function refused(args: Record<string, unknown>): Promise<string> {
  const reply = await b.call('grid_measure', { plan: 'clinic.json', ...args })
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

const answer = (reply: Reply): Record<string, unknown> => (reply.data as { answer: Record<string, unknown> }).answer

describe('a route kept out of rooms (ARE-107)', () => {
  it('writes the clinic', () => {
    expect(written.problems).toEqual([])
  })

  it('takes the way through the other consulting room when nothing is kept out', async () => {
    expect(answer(await ok({ room: 'c1', to: 'th' }))['rooms']).toEqual(['c1', 'c2', 'th'])
  })

  it('goes round by the corridors with the other consulting room avoided by id, and says what it kept out of', async () => {
    const reply = await ok({ room: 'c1', to: 'th', avoid: ['c2'] })
    const a = answer(reply)
    expect(a['rooms']).toEqual(['c1', 'cw', 'ce', 'th'])
    expect(a['length']).toBeGreaterThan(0)
    expect(reply.text).toContain('Kept out of: "Consult 2".')
    expect(reply.text).toMatch(/Without keeping out of them, the way passes "Consult 1", "Consult 2" and "Theatre": \d+\.\d\d m walked\./)
    const kept = a['keptOut'] as { rooms: string[]; notKept: string[]; plain: { rooms: string[]; passed: string[] } }
    expect(kept.rooms).toEqual(['c2'])
    expect(kept.notKept).toEqual([])
    expect(kept.plain.rooms).toEqual(['c1', 'c2', 'th'])
    expect(kept.plain.passed).toEqual(['c2'])
  })

  it('keeps out of every room of a use, but never the room it starts in', async () => {
    const reply = await ok({ room: 'c1', to: 'th', avoid: ['treatment'] })
    expect(answer(reply)['rooms']).toEqual(['c1', 'cw', 'ce', 'th'])
    expect(reply.text).toContain('Not kept out of, as the route starts or ends there: "Consult 1".')
    expect((answer(reply)['keptOut'] as { notKept: string[] }).notKept).toEqual(['c1'])
  })

  it('keeps out of a group named name=value', async () => {
    expect(answer(await ok({ room: 'c1', to: 'th', avoid: ['zone=clinical'] }))['rooms']).toEqual(['c1', 'cw', 'ce', 'th'])
  })

  it('keeps out of a zone\'s room as a whole when the zone is named', async () => {
    const reply = await ok({ plan: 'zoned.json', room: 'c1', to: 'th', avoid: ['c2-desk'] })
    expect(answer(reply)['rooms']).toEqual(['c1', 'cw', 'ce', 'th'])
    expect((answer(reply)['keptOut'] as { rooms: string[] }).rooms).toEqual(['c2'])
  })

  it('keeps to the corridors with keep_to', async () => {
    const reply = await ok({ room: 'c1', to: 'th', keep_to: ['corridor'] })
    expect(answer(reply)['rooms']).toEqual(['c1', 'cw', 'ce', 'th'])
    expect(reply.text).toContain('Kept to "Corridor west" and "Corridor east", besides the rooms it starts and ends in.')
    expect((answer(reply)['keptOut'] as { rooms: string[] }).rooms).toEqual(['c2', 'store'])
  })

  it('says the way is the same when what it keeps out of is not on it', async () => {
    const reply = await ok({ room: 'c1', to: 'th', avoid: ['store'] })
    expect(answer(reply)['rooms']).toEqual(['c1', 'c2', 'th'])
    expect(reply.text).toContain('It is the way the route takes without keeping out of them.')
  })

  it('says there is no way when keeping out closes every way, and which rooms closed it', async () => {
    const reply = await ok({ room: 'c1', to: 'th', avoid: ['c2', 'ce'] })
    expect(answer(reply)['found']).toBe(false)
    expect(reply.text).toContain('There is no way from "Consult 1" to "Theatre"')
    expect(reply.text).toContain('Keeping out of them leaves no way: the way without keeping out of them passes through "Consult 2".')
  })

  it('keeps the way out and the body\'s way out of the rooms too', async () => {
    const reply = await ok({ room: 'c2', to: 'outside', avoid: ['c1'], width: 0.7 })
    const a = answer(reply)
    expect(a['rooms']).toEqual(['c2', 'th', 'ce', 'cw'])
    const way = (a['way'] ?? a['shortest']) as { rooms: { room: string }[] }
    expect(way.rooms.map((r) => r.room)).not.toContain('c1')
  })

  it('refuses keeping out of the room it starts or ends in, named by id', async () => {
    expect(await refused({ what: 'route', room: 'c1', to: 'th', avoid: ['th'] })).toContain('the room the route starts or ends in')
  })

  it('refuses an entry that names no room, use or group, and a group no room has', async () => {
    expect(await refused({ what: 'route', room: 'c1', to: 'th', avoid: ['nowhere'] })).toContain('is not a room id, a use or a group (name=value)')
    expect(await refused({ what: 'route', room: 'c1', to: 'th', avoid: ['wing=north'] })).toContain('no room of this plan has "wing"')
    expect(await refused({ what: 'route', room: 'c1', to: 'th', avoid: ['zone=public'] })).toContain('its values are clinical')
    expect(await refused({ what: 'route', room: 'c1', to: 'th', avoid: ['bedroom'] })).toContain('no room of this plan is used as bedroom')
  })

  it('refuses avoid, keep_to and compare with another measure', async () => {
    expect(await refused({ what: 'room', room: 'c1', avoid: ['c2'] })).toContain('for what=route only')
  })
})

describe('the rooms routes share (ARE-107)', () => {
  it('lists each route and the rooms two or more of them pass', async () => {
    const reply = await ok({ room: 'c1', to: 'outside', compare: ['th>outside', 'store>c2'] })
    const shared = answer(reply)['shared'] as { routes: { from: string; to: string; rooms: string[] }[]; rooms: { room: string; routes: number[] }[] }
    expect(shared.routes.map((r) => r.rooms)).toEqual([['c1', 'cw'], ['th', 'ce', 'cw'], ['store', 'ce', 'th', 'c2']])
    expect(shared.rooms).toEqual([
      { room: 'cw', routes: [1, 2] },
      { room: 'th', routes: [2, 3] },
      { room: 'ce', routes: [2, 3] },
    ])
    expect(reply.text).toMatch(/Route 2, from "Theatre" to outside: "Theatre", "Corridor east" and "Corridor west", \d+\.\d\d m walked\./)
    expect(reply.text).toContain('Rooms on two or more of these routes: "Corridor west" (routes 1, 2); "Theatre" (routes 2, 3); "Corridor east" (routes 2, 3).')
  })

  it('says when no room is shared', async () => {
    const reply = await ok({ room: 'c1', to: 'c2', compare: ['th>ce'] })
    expect(answer(reply)['shared']).toEqual(expect.objectContaining({ rooms: [] }))
    expect(reply.text).toContain('No room is on two or more of these routes.')
  })

  it('compares the way kept out of a room with another route', async () => {
    const reply = await ok({ room: 'c1', to: 'th', avoid: ['c2'], compare: ['c2>outside'] })
    const shared = answer(reply)['shared'] as { rooms: { room: string }[] }
    expect(shared.rooms.map((r) => r.room)).toEqual(['c1', 'cw'])
  })

  it('refuses a compared route it cannot read, and compare with no first room', async () => {
    expect(await refused({ what: 'route', room: 'c1', to: 'th', compare: ['c2'] })).toContain('write each "from>to"')
    expect(await refused({ what: 'route', room: 'c1', to: 'th', compare: ['c2>nowhere'] })).toContain('not a room of this plan')
    expect(await refused({ what: 'route', x: 1.5, y: 4.5, to: 'th', compare: ['c2>th'] })).toContain('compare needs room')
  })
})

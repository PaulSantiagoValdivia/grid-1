/**
 * CMD-99: named flows drawn through `grid_draw_flow`. A cleanroom suite in a row along x: a
 * gowning room, an airlock and the clean room, with a door between each two and a second door
 * between the airlock and the clean room; a store on the floor above. A flow is a route on the
 * drawing whose category is `flow-<kind>`, drawn through each room's middle and each door's.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const SUITE = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'floor ground "Ground" level 0 height 2.7',
  'room gown "Gowning" changing 3 x 3 at 0,0',
  'room airlock "Airlock" anteroom 3 x 3 east of gown',
  'room clean "Clean room" cleanroom 4 x 3 east of airlock',
  'door d1 between gown and airlock, centred, 0.9 wide',
  'door d2 between airlock and clean, 0.5 from south, 0.9 wide',
  'door d3 between airlock and clean, 0.5 from north, 0.9 wide',
  'door front in gown west, centred, 0.9 wide',
  'window w1 in clean east, centred, 1.2 wide',
  'floor first "First" level 1 height 2.7',
  'room store "Store" storage 3 x 3 at 0,0',
]

let b: Bench
const file = (name: string): Record<string, unknown> => JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Record<string, unknown>
async function ok(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_draw_flow', args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(args: Record<string, unknown>): Promise<string> {
  const reply = await b.call('grid_draw_flow', args)
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

beforeAll(async () => {
  b = bench({})
  const written = await b.call('grid_write_rooms', { plan: 'suite.json', rooms: SUITE.join('\n') })
  expect(written.isError, written.text).toBe(false)
})
afterAll(() => b.close())

describe('grid_draw_flow', () => {
  it('draws a flow through the rooms named, finding the doors between them, as a route of its kind', async () => {
    const reply = await ok({ plan: 'suite.json', kind: 'clean', through: ['front', 'gown', 'airlock', 'clean'], name: 'clean-in', out: 'clean.json' })
    const [item] = file('clean.json')['sketch'] as { id: string; kind: string; category: string; points: [number, number][] }[]
    expect(item).toMatchObject({ id: 'clean-in', kind: 'line', category: 'flow-clean' })
    // front's middle, the gowning room's, d1's, the airlock's, d2's (the first of the two), the clean room's, then the head.
    expect(item!.points).toHaveLength(6 + 3)
    expect(file('suite.json')['sketch']).toBeUndefined()
    expect(reply.text).toContain('Drew the clean flow clean-in on ground, with its arrowhead at its end: door front, gown, door d1, airlock, door d2, clean.')
    expect(reply.text).toContain('2 doors join airlock and clean: the flow goes through d2. Name another of d3 in through to draw it there.')
    expect(reply.text).toContain('  clean-in, clean flow on ground: rooms gown, airlock, clean; doors front, d1, d2')
    expect(reply.text).toContain('No door is passed by flows of different kinds.')
    expect(reply.data).toMatchObject({ drawn: { name: 'clean-in', kind: 'clean', floor: 'ground', rooms: ['gown', 'airlock', 'clean'], doors: ['front', 'd1', 'd2'] }, shared: [] })
  })

  it('says, and grid_check names, a door flows of different kinds share; a door named keeps them apart', async () => {
    const reply = await ok({ plan: 'clean.json', kind: 'dirty', through: ['clean', 'airlock', 'gown'], out: 'both.json' })
    expect(reply.text).toContain('Drew the dirty flow flow-1 on ground')
    expect(reply.text).toContain('Doors passed by flows of different kinds (grid_check names each): 2')
    expect(reply.text).toContain('  d1: clean-in (clean), flow-1 (dirty)')
    expect(reply.data).toMatchObject({ shared: [{ door: 'd1', flows: ['clean-in', 'flow-1'] }, { door: 'd2', flows: ['clean-in', 'flow-1'] }] })
    const check = await b.call('grid_check', { plan: 'both.json', full: true })
    expect(check.text).toContain('opening "d2": Flows of different kinds pass through one door. Fix: Draw one of the flows through another door (grid_draw_flow), or add a door for it. [plan/flows-share-door]')
    // Drawn again by name, through the other door: only d1 is shared.
    const again = await ok({ plan: 'both.json', kind: 'dirty', name: 'flow-1', through: ['clean', 'd3', 'airlock', 'gown'], out: 'apart.json' })
    expect(again.text).toContain('Drew again the dirty flow flow-1 on ground')
    expect(again.data).toMatchObject({ shared: [{ door: 'd1', flows: ['clean-in', 'flow-1'] }] })
    expect((file('apart.json')['sketch'] as unknown[]).length).toBe(2)
  })

  it('takes a flow out by name', async () => {
    const reply = await ok({ plan: 'apart.json', remove: ['flow-1'], out: 'one.json' })
    expect(reply.text).toContain('Took out the flow flow-1.')
    expect((file('one.json')['sketch'] as { id: string }[]).map((s) => s.id)).toEqual(['clean-in'])
  })

  it('refuses a step it cannot follow, with nothing written', async () => {
    expect(await refused({ plan: 'suite.json', kind: 'clean', through: ['gown', 'clean'], out: 'never.json' })).toMatch(/No door joins gown and clean: name the rooms between them/)
    expect(await refused({ plan: 'suite.json', kind: 'clean', through: ['gown', 'store'], out: 'never.json' })).toMatch(/A flow is drawn on one floor/)
    expect(await refused({ plan: 'suite.json', kind: 'clean', through: ['gown', 'lab'], out: 'never.json' })).toMatch(/The plan has no room or door lab\. Its rooms are gown, airlock, clean, store/)
    expect(await refused({ plan: 'suite.json', kind: 'clean', through: ['gown', 'd2'], out: 'never.json' })).toMatch(/Door d2 does not open into gown: it joins/)
    expect(await refused({ plan: 'suite.json', kind: 'clean', through: ['clean', 'w1'], out: 'never.json' })).toMatch(/w1 is a window: a flow passes rooms and doors only/)
    expect(await refused({ plan: 'suite.json', remove: ['nothing'], out: 'never.json' })).toMatch(/The plan has no flow nothing\. Its drawing carries none\./)
    expect(await refused({ plan: 'suite.json', kind: 'clean', out: 'never.json' })).toMatch(/kind draws a flow: give through too/)
    expect(() => file('never.json')).toThrow()
  })
})

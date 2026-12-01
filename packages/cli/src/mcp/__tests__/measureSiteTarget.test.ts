/**
 * ARE-94: grid_measure what=between names a site thing (a beach, a fence) or an edge of the site's
 * boundary (edge:south, edge:2) as its target, from a room on any floor, and is never refused as
 * an unknown thing when the plan holds it. A 9 × 10 m house from 0,0, a plot of 40 × 40 m.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const PLAN = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'floor ground level 0',
  'room living "Living" living 8.4 x 9.4 at 0.3,0.3',
  'door front in living south, centred, 0.9 wide, opens in',
  'floor first level 1',
  'room bed "Bedroom" bedroom 8.4 x 9.4 at 0.3,0.3',
  'plot 40 x 40 at -10,-20',
  'site beach 20,-20 30,-20 30,10 20,10',
  'site fence f1 -10,-20 30,-20',
]

let b: Bench
async function ok(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_measure', { what: 'between', plan: 'site.json', ...args })
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(args: Record<string, unknown>): Promise<string> {
  const reply = await b.call('grid_measure', { what: 'between', plan: 'site.json', ...args })
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}
type Answer = { to: { kind: string; id: string }; from: { kind: string; id: string }; distance: number; toward: string | null }
const answer = (reply: Reply): Answer => (reply.data as { answer: Answer }).answer

beforeAll(async () => {
  b = bench({})
  const written = await b.call('grid_write_rooms', { plan: 'site.json', rooms: PLAN.join('\n') })
  expect(written.isError, written.text).toBe(false)
})
afterAll(() => b.close())

describe('a measure between takes a site thing or a boundary edge (ARE-94)', () => {
  it('measures from a room on the upper floor to a site thing', async () => {
    const reply = await ok({ from: 'bed', to: 'other-1' })
    expect(answer(reply).to).toEqual({ kind: 'site', id: 'other-1' })
    expect(answer(reply).distance).toBeCloseTo(20 - 8.7, 6)
  })

  it('measures from a site thing to a room, and to the site thing named first', async () => {
    const reply = await ok({ from: 'f1', to: 'living' })
    expect(answer(reply).from).toEqual({ kind: 'site', id: 'f1' })
  })

  it('measures to the edge that faces south, by the way it faces and by its number', async () => {
    const south = await ok({ from: 'living', to: 'edge:south' })
    expect(answer(south).to.kind).toBe('edge')
    expect(answer(south).distance).toBeCloseTo(20.3, 6)
    expect(answer(south).toward).toBe('S')
    expect(south.text).toContain('the south boundary')
    const number = (south.data as { answer: { to: { id: string } } }).answer.to.id
    const same = await ok({ from: 'living', to: number })
    expect(answer(same).distance).toBeCloseTo(20.3, 6)
    const upstairs = await ok({ from: 'bed', to: 'edge:east' })
    expect(answer(upstairs).distance).toBeCloseTo(40 - 10 - 8.7, 6)
  })

  it('measures from an edge and from a site thing to an edge', async () => {
    expect(answer(await ok({ from: 'edge:west', to: 'living' })).distance).toBeCloseTo(10.3, 6)
    expect(answer(await ok({ from: 'other-1', to: 'edge:west' })).distance).toBeCloseTo(30, 6)
  })

  it('says what is wrong with an edge it cannot read', async () => {
    expect(await refused({ from: 'living', to: 'edge:up' })).toContain('edge: takes')
    expect(await refused({ from: 'living', to: 'edge:9' })).toContain('is numbered 9')
    expect(await refused({ from: 'living', to: 'edge:north-east' })).toContain('faces north-east')
  })

  it('says a plan with no boundary has no edge, and still refuses an unknown thing', async () => {
    const bare = bench({})
    try {
      await bare.call('grid_write_rooms', { plan: 'bare.json', rooms: 'walls outside 0.3 inside 0.1 height 2.7\nroom r "R" living 4 x 4 at 0.3,0.3' })
      const reply = await bare.call('grid_measure', { what: 'between', plan: 'bare.json', from: 'r', to: 'edge:south' })
      expect(reply.isError).toBe(true)
      expect(reply.text).toContain('states none')
      const unknown = await bare.call('grid_measure', { what: 'between', plan: 'bare.json', from: 'r', to: 'beach' })
      expect(unknown.text).toContain('site thing')
    } finally {
      bare.close()
    }
  })
})

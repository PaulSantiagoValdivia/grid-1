/**
 * ARE-89: vehicle lanes on the site through the tools: grid_change_site adds a lane with its
 * direction and the vehicle it queues, and a marking; grid_measure what=lanes gives each lane's
 * length and how many vehicles it holds, the totals, the markings and a way along the lanes.
 * A small building on a 200 × 100 m marshalling yard.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const PLAN = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'room office "Check-in" office 8.4 x 9.4 at 0.3,0.3',
  'plot 200 x 100 at -50,-80',
  'site lane in 0,-10 100,-10 width 3',
]

let b: Bench
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'yard.json', rooms: PLAN.join('\n') })
})
afterAll(() => b.close())

interface LaneData {
  id: string
  length: number
  holds: number
  vehicle: number
  vehicleFrom: string
  direction: string
}

describe('vehicle lanes (ARE-89)', () => {
  it('adds a one-way lane with the vehicle it queues, and a marking', async () => {
    const added = await ok('grid_change_site', { plan: 'yard.json', action: 'add', kind: 'lane', id: 'lorries', points: ['100,-10', '100,-50', '20,-50'], width: 3.5, direction: 'one-way', vehicle: 16.5, label: 'Freight lane' })
    expect(added.text).toContain('one-way')
    await ok('grid_change_site', { plan: 'yard.json', action: 'add', kind: 'marking', id: 'stop', points: ['20,-51.75', '20,-48.25'], label: 'Stop line' })
  })

  it('refuses a direction on a thing that is not a lane', async () => {
    const reply = await b.call('grid_change_site', { plan: 'yard.json', action: 'add', kind: 'fence', points: ['0,0', '5,0'], direction: 'one-way' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('is for a lane only')
  })

  it('gives each lane its length and how many vehicles it holds, Grid\'s own vehicle said so', async () => {
    const reply = await ok('grid_measure', { plan: 'yard.json', what: 'lanes' })
    const answer = (reply.data as { answer: { lanes: LaneData[]; length: number; holds: number; markings: { id: string; length: number }[] } }).answer
    const lane = (id: string) => answer.lanes.find((l) => l.id === id)!
    expect(lane('in')).toMatchObject({ length: 100, vehicle: 5, vehicleFrom: 'grid', holds: 16, direction: 'two-way' })
    expect(lane('lorries')).toMatchObject({ length: 120, vehicle: 16.5, vehicleFrom: 'lane', holds: 6, direction: 'one-way' })
    expect(answer.length).toBe(220)
    expect(answer.holds).toBe(22)
    expect(answer.markings).toEqual([{ id: 'stop', label: 'Stop line', length: 3.5 }])
    expect(reply.text).toContain('Grid\'s own figure, not from any code')
    expect(reply.text).toContain('Freight lane (lorries)')
    expect(reply.text).toContain('In all: 2 lanes')
    expect(reply.text).not.toMatch(/complies|approved/i)
  })

  it('counts every lane by the vehicle and gap asked', async () => {
    const reply = await ok('grid_measure', { plan: 'yard.json', what: 'lanes', vehicle: 4.5, gap: 0.5 })
    const answer = (reply.data as { answer: { lanes: LaneData[] } }).answer
    expect(answer.lanes.map((l) => [l.id, l.holds, l.vehicleFrom])).toEqual([['in', 20, 'asked'], ['lorries', 24, 'asked']])
  })

  it('gives the way from one lane to another, and none to a lane that joins none', async () => {
    const there = await ok('grid_measure', { plan: 'yard.json', what: 'lanes', from: 'in', to: 'lorries' })
    expect((there.data as { answer: { route: { found: boolean; length: number; lanes: string[] } } }).answer.route).toMatchObject({ found: true, length: 220, lanes: ['in', 'lorries'] })
    await ok('grid_change_site', { plan: 'yard.json', action: 'add', kind: 'lane', id: 'apart', points: ['-40,-70', '-20,-70'], width: 3 })
    const back = await ok('grid_measure', { plan: 'yard.json', what: 'lanes', from: 'lorries', to: 'apart' })
    expect((back.data as { answer: { route: { found: boolean } } }).answer.route.found).toBe(false)
    expect(back.text).toContain('No way leads')
  })

  it('refuses a lane that is not there, and from without to', async () => {
    const missing = await b.call('grid_measure', { plan: 'yard.json', what: 'lanes', from: 'in', to: 'nowhere' })
    expect(missing.isError).toBe(true)
    expect(missing.text).toContain('nowhere')
    const half = await b.call('grid_measure', { plan: 'yard.json', what: 'lanes', from: 'in' })
    expect(half.isError).toBe(true)
    const stray = await b.call('grid_measure', { plan: 'yard.json', what: 'site', vehicle: 5 })
    expect(stray.isError).toBe(true)
  })
})

/**
 * ARE-90: the garden's levels through the tools: a sunken terrace, outdoor steps, a ramp, a
 * retaining wall and a pool set with grid_change_site, and the steps, the ramp and the wall
 * worked out by grid_measure what=site.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const HOUSE = ['walls outside 0.3 inside 0.1 height 2.7', 'room living "Living" living 8.4 x 9.4 at 0.3,0.3', 'door front in living south, centred, 0.9 wide, opens in']

let b: Bench
const things = (name: string): Record<string, unknown>[] => ((JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as { site?: { things?: Record<string, unknown>[] } }).site?.things ?? [])
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'house.json', rooms: HOUSE.join('\n') })
})
afterAll(() => b.close())

describe('ARE-90 the garden\'s levels through grid_change_site', () => {
  it('sets a terrace\'s level and says it', async () => {
    const reply = await ok('grid_change_site', { plan: 'house.json', action: 'add', kind: 'paving', id: 'terrace', points: ['0,-6', '9,-6', '9,-2', '0,-2'], level: -0.6, out: 'garden.json' })
    expect(things('garden.json')).toEqual([{ id: 'terrace', kind: 'paving', points: [[0, -6], [9, -6], [9, -2], [0, -2]], level: -0.6 }])
    expect(reply.text).toContain('Its levels: level −0.600.')
  })

  it('works out steps between two levels as a stair\'s risers, and keeps the risers given', async () => {
    const reply = await ok('grid_change_site', { plan: 'garden.json', action: 'add', kind: 'steps', id: 'steps', points: ['10,-6', '10,-3.6'], width: 1.2, from_level: -1.2, to_level: 0 })
    expect(things('garden.json')[1]).toEqual({ id: 'steps', kind: 'steps', points: [[10, -6], [10, -3.6]], width: 1.2, levels: [-1.2, 0] })
    expect(reply.text).toContain('"steps": steps from −1.200 up to ±0.000, a rise of 1.20 m in 8 risers of 0.15 m, goings of 0.34 m along 2.40 m, the risers worked out as a stair\'s are.')
    const stated = await ok('grid_change_site', { plan: 'garden.json', action: 'resize', id: 'steps', risers: 6 })
    expect(stated.text).toContain('in 6 risers of 0.20 m')
    expect(stated.text).toContain('the risers as the plan states them')
  })

  it('refuses one level of a pair alone, and a field on a kind it is not for', async () => {
    expect((await b.call('grid_change_site', { plan: 'garden.json', action: 'add', kind: 'steps', points: ['12,0', '12,2'], width: 1, from_level: 0 })).text).toContain('Give from_level and to_level together')
    expect((await b.call('grid_change_site', { plan: 'garden.json', action: 'add', kind: 'fence', points: ['12,0', '14,0'], depth: 1 })).text).toContain('depth is for pool only, not a fence')
  })

  it('gives a ramp, a retaining wall and a pool their figures in grid_measure what=site', async () => {
    await ok('grid_change_site', { plan: 'garden.json', action: 'add', kind: 'path', id: 'ramp', points: ['14,-10', '14,0'], width: 1.5, from_level: -0.5, to_level: 0 })
    await ok('grid_change_site', { plan: 'garden.json', action: 'add', kind: 'retaining-wall', id: 'wall', points: ['-5,-8', '13,-8'], left_level: 0.4, right_level: -0.6 })
    await ok('grid_change_site', { plan: 'garden.json', action: 'add', kind: 'pool', id: 'pool', points: ['0,-14', '8,-14', '8,-10', '0,-10'], level: -0.7, depth: 1.5 })
    const reply = await ok('grid_measure', { plan: 'garden.json', what: 'site' })
    expect(reply.text).toContain("The garden's levels, as stated")
    expect(reply.text).toContain('"ramp": a ramp from −0.500 up to ±0.000, a rise of 0.50 m over 10.00 m, a slope of 5%.')
    expect(reply.text).toContain('"wall": a retaining wall 18.00 m long, the ground +0.400 on its left and −0.600 on its right, holding back 1.00 m.')
    const levels = (reply.data!['answer'] as { levels: { steps: Record<string, unknown>[]; retainingWalls: Record<string, unknown>[] } }).levels
    expect(levels.steps.map((s) => s['id'])).toEqual(['steps', 'ramp'])
    expect(levels.retainingWalls).toEqual([{ id: 'wall', left: 0.4, right: -0.6, held: 1, high: 'left', length: 18 }])
    expect(things('garden.json').find((t) => t['id'] === 'pool')).toMatchObject({ level: -0.7, depth: 1.5 })
  })
})

/**
 * LVL-44: grid_areas says which flat each piece of a stair is in, or the common parts, and where
 * the net counts it. A house with a flat on the ground floor and a duplex over it: the ground
 * floor's stair room is common, the duplex holds the stair rooms above it, so its own flight is
 * in its area.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { stairRoomHouse } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { bench, type Bench, type Reply } from './replay/harness'

const STAIR = 1.85 * 3.8

const split: FloorPlan = {
  ...stairRoomHouse(),
  flats: [
    { id: 'ground', name: 'Ground flat', rooms: ['ground-main'] },
    { id: 'duplex', name: 'Duplex', rooms: ['first-main', 'first-stair', 'second-main', 'second-stair'] },
  ],
}

let b: Bench
beforeAll(() => {
  b = bench({ 'split.json': split, 'plain.json': stairRoomHouse() })
})
afterAll(() => b.close())

async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

interface StairData {
  kind: string
  id: string
  floor: string
  flat: string | null
  area: number
  countedIn: { floor: string; room: string; flat: string | null } | null
}

describe('grid_areas gives each piece of a stair its flat (LVL-44)', () => {
  it('counts the duplex\'s flight in the duplex and the common stair in the common parts', async () => {
    const reply = await ok('grid_areas', { plan: 'split.json' })
    const flats = reply.data!['flats'] as { id: string; net: number; rooms: string[] }[]
    expect(flats.find((flat) => flat.id === 'duplex')!.rooms).toContain('first-stair')
    expect(reply.data!['notInFlats']).toBeCloseTo(STAIR, 6)
    const stairs = reply.data!['stairs'] as StairData[]
    expect(stairs.map(({ id, flat, countedIn }) => [id, flat, countedIn?.room ?? null, countedIn?.flat ?? null])).toEqual([
      ['ground-stair', null, 'ground-stair', null],
      ['first-stair', 'duplex', 'first-stair', 'duplex'],
      ['second-stair', 'duplex', 'first-stair', 'duplex'],
    ])
    expect(reply.text).toContain('Stairs, and the flat or common parts each piece is in:')
    expect(reply.text).toContain('"Stair" on "ground", in the common parts: ')
    expect(reply.text).toContain('"Stair" on "first", in the flat "Duplex": ')
    expect(reply.text).toMatch(/"Stair" on "second", in the flat "Duplex": [^\n]*, counted with "Stair" on "first", in the flat "Duplex"\./)
    expect(reply.text).toContain('they are two stairs')
  })

  it('answers a plan with no flats as before, with no stairs field', async () => {
    const reply = await ok('grid_areas', { plan: 'plain.json' })
    expect(reply.data!['stairs']).toBeUndefined()
    expect(reply.text).not.toContain('Stairs, and the flat')
  })
})

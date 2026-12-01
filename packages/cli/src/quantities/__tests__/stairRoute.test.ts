/**
 * CMD-102: a route for a body of a width says when it meets a stair, and a refuge mark ends it.
 *
 * A bedroom, a hall and a stair room side by side, then a store beyond the stair, each 3 m wide
 * and 3 m deep, with a door in each dividing wall.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

const wall = (id: string, start: number[], end: number[], kind = 'exterior') => ({ id, start, end, thickness: 0.2, height: 2.7, kind })
const door = (id: string, onWall: string) => ({ id, wall: onWall, type: 'door', offset: 1, width: 0.9, height: 2.1 })

function plan(items: unknown[]): unknown {
  return {
    version: '1',
    units: 'm',
    walls: [
      wall('s1', [0, 0], [3, 0]),
      wall('s2', [3, 0], [6, 0]),
      wall('s3', [6, 0], [9, 0]),
      wall('s4', [9, 0], [12, 0]),
      wall('e', [12, 0], [12, 3]),
      wall('n4', [12, 3], [9, 3]),
      wall('n3', [9, 3], [6, 3]),
      wall('n2', [6, 3], [3, 3]),
      wall('n1', [3, 3], [0, 3]),
      wall('w', [0, 3], [0, 0]),
      wall('m1', [3, 0], [3, 3], 'interior'),
      wall('m2', [6, 0], [6, 3], 'interior'),
      wall('m3', [9, 0], [9, 3], 'interior'),
    ],
    rooms: [
      { id: 'bed', name: 'Bedroom', boundary: ['s1', 'm1', 'n1', 'w'], use: 'bedroom' },
      { id: 'hall', name: 'Hall', boundary: ['s2', 'm2', 'n2', 'm1'], use: 'corridor' },
      { id: 'stair', name: 'East stair', boundary: ['s3', 'm3', 'n3', 'm2'], use: 'stair' },
      { id: 'store', name: 'Store', boundary: ['s4', 'e', 'n4', 'm3'], use: 'storage' },
    ],
    openings: [door('d1', 'm1'), door('d2', 'm2'), door('d3', 'm3'), door('front', 's2')],
    items,
  }
}

const REFUGE = { id: 'refuge-hall', kind: 'refuge', at: [4.5, 2.5], size: [0.5, 0.5], height: 1.2 }
const REFUGE_STAIR = { id: 'refuge-landing', kind: 'refuge', at: [7.5, 2.5], size: [0.5, 0.5], height: 1.2 }

let b: Bench
beforeAll(() => {
  b = bench({ 'plain.json': plan([]), 'hall.json': plan([REFUGE]), 'landing.json': plan([REFUGE_STAIR]) })
})
afterAll(() => b.close())

type Meets = { kind: string; room: string; refuges: string[]; onStair: boolean } | null
async function route(file: string, to: string): Promise<{ text: string; meets: Meets; through: unknown }> {
  const reply = await b.call('grid_measure', { plan: file, what: 'route', room: 'bed', to, width: 0.7 })
  expect(reply.isError, reply.text).toBe(false)
  const answer = reply.data!['answer'] as { meets?: Meets; through: unknown }
  return { text: reply.text, meets: answer.meets ?? null, through: answer.through }
}

describe('a route with a width meets a stair (CMD-102)', () => {
  it('ending in a stair room says the body does not go up or down it', async () => {
    const r = await route('plain.json', 'stair')
    expect(r.meets).toEqual({ kind: 'stair-end', room: 'stair', refuges: [], onStair: true })
    expect(r.text).toContain('The way ends in "East stair", a stair')
    expect(r.text).toContain('does not go up or down the stair')
  })

  it('running through a stair room says it does not go on by the stair', async () => {
    const r = await route('plain.json', 'store')
    expect(r.meets?.kind).toBe('stair-through')
    expect(r.text).toContain('The way runs through "East stair", a stair')
  })

  it('a way that meets no stair is answered as before', async () => {
    const r = await route('plain.json', 'hall')
    expect(r.meets).toBeNull()
    expect(r.through).toBe(true)
    expect(r.text).not.toContain('The way ends in')
  })
})

describe('a refuge mark ends a route with a width (CMD-102)', () => {
  it('in the hall it ends the way there, before the stair', async () => {
    const r = await route('hall.json', 'stair')
    expect(r.meets).toEqual({ kind: 'refuge', room: 'hall', refuges: ['refuge-hall'], onStair: false })
    expect(r.text).toContain('The way meets a refuge ("refuge-hall") in "Hall"')
    expect(r.text).not.toContain('does not go up or down')
  })

  it('on the stair room\'s landing it ends the way there, and says the room is a stair', async () => {
    const r = await route('landing.json', 'store')
    expect(r.meets).toEqual({ kind: 'refuge', room: 'stair', refuges: ['refuge-landing'], onStair: true })
    expect(r.text).toContain('in "East stair", a stair: the route ends there')
  })
})

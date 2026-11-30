/**
 * ARE-92: massing outlines moved, turned and resized on every floor of a building at once, by
 * grid_shape_outline. Two blocks of massing: block a, three storeys of 10 by 6 from (0, 0); block
 * b, two storeys of 8 by 8 from (30, 0); and a house with walls under its own outline.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

type Plan = Record<string, unknown>
type Pair = [number, number]

const rect = (x: number, y: number, w: number, d: number): Pair[] => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]]
const A = rect(0, 0, 10, 6)
const B = rect(30, 0, 8, 8)
const H = rect(60, 0, 5, 4)

function site(): Plan {
  const wall = (id: string, start: Pair, end: Pair) => ({ id, start, end, thickness: 0.2, height: 2.7, kind: 'exterior', floor: 'h0' })
  return {
    version: '1',
    units: 'm',
    floors: [
      { id: 'a0', name: 'A ground', level: 0, height: 3, outline: A },
      { id: 'a1', name: 'A first', level: 1, height: 3, outline: A },
      { id: 'a2', name: 'A second', level: 2, height: 3, outline: A },
      { id: 'b0', name: 'B ground', level: 0, height: 3, outline: B },
      { id: 'b1', name: 'B first', level: 1, height: 3, outline: B },
      { id: 'h0', name: 'House', level: 0, height: 2.7, outline: H },
      { id: 'bare', name: 'Bare', level: 0 },
    ],
    buildings: [
      { id: 'a', name: 'Block A', floors: ['a0', 'a1', 'a2'] },
      { id: 'b', name: 'Block B', floors: ['b0', 'b1'] },
      { id: 'house', name: 'House', floors: ['h0'] },
    ],
    walls: [wall('h1', [60.1, 0.1], [64.9, 0.1]), wall('h2', [64.9, 0.1], [64.9, 3.9]), wall('h3', [64.9, 3.9], [60.1, 3.9]), wall('h4', [60.1, 3.9], [60.1, 0.1])],
    rooms: [{ id: 'hr', name: 'House', use: 'living', boundary: ['h1', 'h2', 'h3', 'h4'], floor: 'h0' }],
    openings: [],
  }
}

let b: Bench
const file = (name: string): Plan => JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Plan
const outline = (plan: Plan, floor: string): Pair[] | undefined => ((plan['floors'] as Plan[]).find((f) => f['id'] === floor)?.['outline'] as Pair[] | undefined)
async function call(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_shape_outline', { plan: 'site.json', ...args })
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(args: Record<string, unknown>): Promise<string> {
  const reply = await b.call('grid_shape_outline', { plan: 'site.json', ...args })
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

beforeAll(() => {
  b = bench({ 'site.json': site() })
})
afterAll(() => b.close())

describe('grid_shape_outline', () => {
  it('moves a building\'s outline on all its floors and leaves the other building alone', async () => {
    const reply = await call({ ids: ['a'], dx: 4, dy: -2, out: 'moved.json' })
    expect(reply.text).toContain('The outlines of floors a0, a1 and a2 moved 4 m east and 2 m south')
    const after = file('moved.json')
    for (const f of ['a0', 'a1', 'a2']) expect(outline(after, f)).toEqual(rect(4, -2, 10, 6))
    expect(outline(after, 'b0')).toEqual(B)
    expect(after['walls']).toEqual(site()['walls'])
  })

  it('turns every floor of a building about one centre, so they stay stacked', async () => {
    await call({ ids: ['b'], turn: 90, out: 'turned.json' })
    const after = file('turned.json')
    // About (34, 4): (30, 0) goes to (38, 0).
    expect(outline(after, 'b0')).toEqual([[38, 0], [38, 8], [30, 8], [30, 0]])
    expect(outline(after, 'b1')).toEqual(outline(after, 'b0'))
  })

  it('resizes to a width and depth, or by a scale, about the centre', async () => {
    const reply = await call({ ids: ['a'], width: 14, depth: 3, out: 'sized.json' })
    expect(reply.text).toContain('resized to 14 m by 3 m')
    expect(outline(file('sized.json'), 'a1')).toEqual(rect(-2, 1.5, 14, 3))
    await call({ ids: ['a0'], scale: 0.5, out: 'half.json' })
    const half = file('half.json')
    expect(outline(half, 'a0')).toEqual(rect(2.5, 1.5, 5, 3))
    expect(outline(half, 'a1')).toEqual(A)
  })

  it('takes every massing floor when no id is given, after refusing the floor with walls', async () => {
    expect(await refused({ dx: 1 })).toMatch(/Floor h0 has walls, which the outline follows: move the building with grid_move/)
    expect(await refused({ ids: ['house'], dx: 1 })).toContain('Floor h0 has walls')
  })

  it('refuses an id that is no building or floor with an outline, and a call that changes nothing', async () => {
    expect(await refused({ ids: ['nowhere'], dx: 1 })).toMatch(/no building or floor nowhere\. Give its buildings: a, b and house; its floors with an outline/)
    expect(await refused({ ids: ['bare'], dx: 1 })).toContain('Floor bare states no outline.')
    expect(await refused({ ids: ['a'] })).toContain('Give what to change')
    expect(await refused({ ids: ['a'], turn: 360 })).toContain('That changes no outline')
    expect(await refused({ ids: ['a'], scale: 2, width: 3 })).toContain('Give scale or width and depth, not both')
  })
})

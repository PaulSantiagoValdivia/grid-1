/**
 * VEW-113: `grid_view kind=elevation`: one wall of a room seen square on from inside, as a picture,
 * in words and in `elevation`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.2, height: 2.7 })

const KITCHEN = {
  walls: [wall('s', [0, 0], [4, 0]), wall('e', [4, 0], [4, 3]), wall('n', [4, 3], [0, 3]), wall('w', [0, 3], [0, 0])],
  rooms: [{ id: 'kitchen', name: 'Kitchen', boundary: ['s', 'e', 'n', 'w'], height: 2.5, finishes: { walls: 'White paint', bands: [{ finish: 'Tile', wall: 'e', from: 0.9, height: 0.6 }] } }],
  openings: [
    { id: 'w1', wall: 'e', type: 'window', offset: 1, width: 1.2, height: 1.1, sill: 1.0 },
    { id: 'd1', wall: 'w', type: 'door', offset: 1, width: 0.9, height: 2.1 },
  ],
  items: [
    { id: 'run', kind: 'kitchen-run', at: [3.6, 0.8], size: [1.2, 0.6], height: 0.9, turn: 90 },
    { id: 'table', kind: 'table', at: [2, 1.5], size: [1.2, 0.8], height: 0.75 },
  ],
}

let b: Bench
async function view(args: Record<string, unknown>): Promise<Reply> {
  return b.call('grid_view', { plan: 'kitchen.json', kind: 'elevation', ...args })
}

beforeAll(() => {
  b = bench({ 'kitchen.json': KITCHEN })
})
afterAll(() => b.close())

describe('grid_view kind=elevation', () => {
  it('draws the kitchen\'s east wall with its window, the run against it, its band and its chains', async () => {
    const reply = await view({ room: 'kitchen', wall: 'east' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.image).toBe(true)
    expect(reply.text).toContain('Kitchen, east wall: interior elevation')
    expect(reply.text).toContain('The face: 2.80 m wide, 2.50 m from the floor to the ceiling, on wall e.')
    expect(reply.text).toContain('w1 (window) 0.70 to 1.90 across, 1.00 to 2.10 up')
    expect(reply.text).toContain('run (kitchen run)')
    expect(reply.text).not.toContain('table')
    expect(reply.text).toContain('band "Tile"')
    const data = reply.data!
    expect(data['kind']).toBe('elevation')
    const elevation = data['elevation'] as Record<string, unknown>
    expect(elevation['walls']).toEqual(['e'])
    expect(elevation['faces']).toBe('east')
    expect((elevation['dimensions'] as { kind: string }[]).map((c) => c.kind)).toEqual(['detail', 'height', 'openings', 'width'])
    expect(data['ids']).toEqual(['w1', 'run'])
  })

  it('takes a wall by its id and a room by its name, and leaves the chains off when asked', async () => {
    const reply = await view({ room: 'Kitchen', wall: 'e', dimensions: false })
    expect(reply.isError, reply.text).toBe(false)
    expect(((reply.data!['elevation'] as Record<string, unknown>)['dimensions'] as unknown[])).toEqual([])
  })

  it('refuses a way with no wall, naming the ways the room\'s walls look', async () => {
    const reply = await view({ room: 'kitchen', wall: 'north-east' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('has no wall looking north-east. Its walls look north (n), east (e), south (s), west (w)')
  })

  it('refuses a call with no wall, and arguments that are not an elevation\'s', async () => {
    expect((await view({ room: 'kitchen' })).text).toContain('kind=elevation needs room and wall')
    const stray = await view({ room: 'kitchen', wall: 'east', cut: { from: [0, 0], to: [1, 1] } })
    expect(stray.isError).toBe(true)
    expect(stray.text).toContain('kind=elevation takes room, wall, look, dimensions, not cut')
    const other = await b.call('grid_view', { plan: 'kitchen.json', kind: 'plan', wall: 'east' })
    expect(other.text).toContain('not wall')
  })
})

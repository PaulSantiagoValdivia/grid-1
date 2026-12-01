/**
 * ARE-117: grid_measure what=walkable gives each floor's walkable floor as polygons in plan
 * metres: the rooms joined through their doors, less the walls and what stands on the floor.
 * A hall and a bedroom, each 3.0 m square inside, a door between them and a sofa in the bedroom.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { bench } from './replay/harness'

const wall = (id: string, start: [number, number], end: [number, number], kind: 'exterior' | 'interior') => ({ id, start, end, thickness: 0.2, height: 2.7, kind })
const door = (id: string, onWall: string) => ({ id, wall: onWall, type: 'door', offset: 1, width: 0.9, height: 2.1, sill: 0 })

const house = {
  version: '1',
  units: 'm',
  walls: [
    wall('s', [0, 0], [6.4, 0], 'exterior'),
    wall('e', [6.4, 0], [6.4, 3.2], 'exterior'),
    wall('n', [6.4, 3.2], [0, 3.2], 'exterior'),
    wall('w', [0, 3.2], [0, 0], 'exterior'),
    wall('mid', [3.2, 0], [3.2, 3.2], 'interior'),
  ],
  rooms: [
    { id: 'hall', name: 'Hall', boundary: ['s', 'mid', 'n', 'w'], use: 'living' },
    { id: 'bed', name: 'Bedroom', boundary: ['s', 'e', 'n', 'mid'], use: 'bedroom' },
  ],
  openings: [door('front', 's'), door('bed-door', 'mid')],
  items: [{ id: 'sofa', kind: 'sofa', at: [4.8, 1.6], size: [2, 0.9], turn: 0, height: 0.8 }],
}

interface FloorData {
  floor: string
  area: number
  pieces: { area: number; rooms: string[]; outline: [number, number][]; holes: [number, number][][] }[]
  joins: string[]
  takenOff: { items: string[]; columns: string[]; area: number }
}

describe('grid_measure what=walkable (ARE-117)', () => {
  const b = bench({ 'plan.json': house })
  afterAll(() => b.close())

  it('gives the rooms joined through their door as one piece, less the sofa, as polygons', async () => {
    const reply = await b.call('grid_measure', { plan: 'plan.json', what: 'walkable' })
    expect(reply.isError, reply.text).toBe(false)
    const answer = (reply.data as { answer: { floors: FloorData[]; units: string } }).answer
    expect(answer.units).toBe('m')
    expect(answer.floors).toHaveLength(1)
    const floor = answer.floors[0]!
    // 3.0 × 3.0 twice, the doorway's 0.9 × 0.2, less the sofa's 2.0 × 0.9.
    expect(floor.area).toBeCloseTo(18.18 - 1.8, 3)
    expect(floor.joins).toEqual(['bed-door'])
    expect(floor.takenOff).toEqual({ items: ['sofa'], columns: [], area: 1.8 })
    expect(floor.pieces).toHaveLength(1)
    expect(floor.pieces[0]!.rooms).toEqual(['hall', 'bed'])
    expect(floor.pieces[0]!.holes).toHaveLength(1)
    expect(floor.pieces[0]!.outline.every(([x, y]) => x >= 0.1 && x <= 6.3 && y >= 0.1 && y <= 3.1)).toBe(true)
    expect(reply.text).toContain('one piece')
    expect(reply.text).toContain('sofa')
  })

  it('takes one floor by its id', async () => {
    const reply = await b.call('grid_measure', { plan: 'plan.json', what: 'walkable', floor: 'ground' })
    expect(reply.isError, reply.text).toBe(false)
    expect((reply.data as { answer: { floors: FloorData[] } }).answer.floors.map((f) => f.floor)).toEqual(['ground'])
  })

  it('refuses an argument it does not take', async () => {
    const reply = await b.call('grid_measure', { plan: 'plan.json', what: 'walkable', room: 'hall' })
    expect(reply).toMatchObject({ isError: true, text: 'what=walkable takes floor, not room.' })
  })
})

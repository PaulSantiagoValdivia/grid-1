/** ARE-105: grid_measure what=capacity, how many places fit a room by a module facing a wall or a bearing. */
import { afterAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

let b: Bench | undefined
afterAll(() => b?.close())
const open = (files: Record<string, unknown>): Bench => {
  b?.close()
  b = bench(files)
  return b
}

type Tuple = [number, number]
const wall = (id: string, start: Tuple, end: Tuple) => ({ id, start, end, thickness: 0.2, height: 3, kind: 'exterior' })

/** A prayer hall 6 m east-west by 4 m north-south between its wall faces, with a column in its middle. */
const prayerHall = (more: Record<string, unknown> = {}) => {
  const walls = [wall('s', [-0.1, -0.1], [6.1, -0.1]), wall('e', [6.1, -0.1], [6.1, 4.1]), wall('n', [6.1, 4.1], [-0.1, 4.1]), wall('w', [-0.1, 4.1], [-0.1, -0.1])]
  return {
    version: '1',
    units: 'm',
    north: 0,
    walls,
    rooms: [{ id: 'hall', name: 'Prayer hall', use: 'other', boundary: walls.map((w) => w.id) }],
    openings: [],
    columns: [{ id: 'c1', label: 'C1', shape: 'square', width: 0.4, depth: 0.4, at: [3, 2] }],
    ...more,
  }
}

describe('grid_measure what=capacity (ARE-105)', () => {
  it('counts Grid\'s prayer module in rows facing a wall, row by row, clear of the column', async () => {
    const reply = await open({ 'hall.json': prayerHall() }).call('grid_measure', { plan: 'hall.json', what: 'capacity', room: 'hall', module: 'prayer', wall: 'n' })
    expect(reply.isError, reply.text).not.toBe(true)
    expect(reply.text).toContain('"Prayer hall": 28 places to pray of 0.60 m × 1.20 m (Grid\'s own prayer module) fit facing wall "n", north (bearing 0°), in 3 rows; 24.00 m² of floor, 0.86 m² a place.')
    expect(reply.text).toContain('Row by row from the front: 10, 8, 10.')
    expect(reply.text).toContain('The rows keep clear of "c1".')
    expect(reply.text).toContain('not how many people a room may hold')
    const answer = (reply.data as { answer: Record<string, unknown> }).answer
    expect(answer['places']).toBe(28)
    expect(answer['module']).toEqual({ width: 0.6, depth: 1.2, name: 'prayer', from: 'grid' })
    expect(answer['facing']).toEqual({ bearing: 0, point: 'north', wall: 'n', found: 'wall', northStated: true })
  })

  it('takes the person\'s own module and a compass bearing', async () => {
    const reply = await open({ 'hall.json': prayerHall({ columns: [] }) }).call('grid_measure', { plan: 'hall.json', what: 'capacity', room: 'hall', width: 0.6, depth: 1.2, bearing: 90 })
    expect(reply.isError, reply.text).not.toBe(true)
    expect(reply.text).toContain('30 places of 0.60 m × 1.20 m (your module) fit facing east, bearing 90°, in 5 rows')
  })

  it('says a bearing on a plan with no north is read from the top of the drawing', async () => {
    const reply = await open({ 'hall.json': prayerHall({ north: undefined }) }).call('grid_measure', { plan: 'hall.json', what: 'capacity', room: 'hall', module: 'seat', bearing: 0 })
    expect(reply.isError, reply.text).not.toBe(true)
    expect(reply.text).toContain('The plan states no north, so the bearing is read with north as the top of the drawing')
  })

  it('refuses what it cannot read', async () => {
    const t = open({ 'hall.json': prayerHall() })
    const ask = (args: Record<string, unknown>) => t.call('grid_measure', { plan: 'hall.json', what: 'capacity', ...args })
    expect((await ask({ module: 'prayer' })).text).toContain('what=capacity needs room')
    expect((await ask({ room: 'hall' })).text).toContain('what=capacity needs a module')
    expect((await ask({ room: 'hall', module: 'desk', width: 1 })).text).toContain('takes module, or width and depth')
    expect((await ask({ room: 'hall', width: 1 })).text).toContain('needs both width and depth')
    expect((await ask({ room: 'hall', module: 'seat', wall: 'n', bearing: 0 })).text).toContain('wall or bearing, not both')
    expect((await ask({ room: 'hall', module: 'seat', wall: 'nowhere' })).text).toContain('has no side on wall "nowhere"')
    expect((await ask({ room: 'hall', module: 'seat', bands: 2 })).text).toContain('what=capacity takes room, module, width, depth, wall, bearing, not bands.')
  })
})

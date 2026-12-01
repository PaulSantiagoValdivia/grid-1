/**
 * ARE-106: grid_measure what=sightline, the straight line through an opening: what it passes and
 * ends on, and the overlaps, on a flat of a hall and a living room with a front door, a door
 * between them and a balcony door, each off the last.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

let b: Bench | undefined
afterAll(() => b?.close())
const open = (files: Record<string, unknown>): Bench => {
  b?.close()
  b = bench(files)
  return b
}

const wall = (id: string, start: [number, number], end: [number, number], kind: 'exterior' | 'interior' = 'exterior') =>
  ({ id, start, end, thickness: kind === 'exterior' ? 0.2 : 0.1, height: 2.5, kind })
const door = (id: string, onWall: string, offset: number) => ({ id, wall: onWall, type: 'door', offset, width: 0.9, height: 2.1, sill: 0 })

/** 6 x 8 m on the walls' centre lines, north up: the hall south of the middle wall, the living room north of it. */
const flat = (middle: 'door' | 'solid' = 'door', items: unknown[] = []) => ({
  version: '1',
  units: 'm',
  north: 0,
  walls: [
    wall('s', [0, 0], [6, 0]),
    wall('e1', [6, 0], [6, 4]),
    wall('e2', [6, 4], [6, 8]),
    wall('n', [6, 8], [0, 8]),
    wall('w1', [0, 8], [0, 4]),
    wall('w2', [0, 4], [0, 0]),
    wall('m', [0, 4], [6, 4], 'interior'),
  ],
  rooms: [
    { id: 'hall', name: 'Hall', use: 'circulation', boundary: ['s', 'e1', 'm', 'w2'] },
    { id: 'living', name: 'Living', use: 'living', boundary: ['m', 'e2', 'n', 'w1'] },
  ],
  // The front door's hole runs x 2 to 2.9, the inner door's 2.4 to 3.3, the balcony door's 2.2 to 3.1.
  openings: [door('front', 's', 2), door('balcony', 'n', 2.9), ...(middle === 'door' ? [door('inner', 'm', 2.4)] : [])],
  items,
})

describe('grid_measure what=sightline (ARE-106)', () => {
  it('gives what the line passes and ends on, and each overlap, each way', async () => {
    const sofa = { id: 'sofa-1', kind: 'sofa', at: [2.5, 6], size: [2, 0.9], height: 0.8 }
    const reply = await open({ 'flat.json': flat('door', [sofa]) }).call('grid_measure', { plan: 'flat.json', what: 'sightline', from: 'front' })
    expect(reply.isError, reply.text).not.toBe(true)
    const text = reply.text
    expect(text).toContain('The sightline through door "front", a 0.90 m hole in wall "s"')
    expect(text).toContain('To the north (0°): the middle line passes room "Hall", door "inner" at 4.00 m, room "Living", sofa "sofa-1" at 5.55 m, door "balcony" at 8.00 m, outside, and leaves past every wall on the floor.')
    expect(text).toContain('Its band, 0.90 m wide, reaches door "inner" at 4.00 m, 0.50 m of it within the band and 0.50 m of that seen straight through, its middle 0.40 m off the line; door "balcony" at 8.00 m, 0.70 m of it within the band and 0.50 m of that seen straight through, its middle 0.20 m off the line.')
    expect(text).toContain('The band ends on wall "m" at 4.00 m (0.40 m of it).')
    expect(text).toContain('To the south (180°): the middle line passes outside, and leaves past every wall on the floor.')
    expect(text).toContain('Grid says nothing of whether a line is wanted.')
    expect(text).not.toMatch(/lucky|auspicious|good feng|bad feng|complies|allowed/i)
    const answer = (reply.data as { answer: { sides: Array<{ way: string; reaches: Array<{ opening: string; seen: number }>; end: unknown }> } }).answer
    expect(answer.sides.map((s) => s.way)).toEqual(['north', 'south'])
    expect(answer.sides[0]!.reaches.map((r) => [r.opening, r.seen])).toEqual([['inner', 0.5], ['balcony', 0.5]])
  })

  it('ends on a solid wall, and sets another opening against the line', async () => {
    const reply = await open({ 'flat.json': flat('solid') }).call('grid_measure', { plan: 'flat.json', what: 'sightline', from: 'front', to: 'balcony' })
    expect(reply.isError, reply.text).not.toBe(true)
    expect(reply.text).toContain('To the north (0°): the middle line passes room "Hall", and ends on wall "m" at 4.00 m.')
    expect(reply.text).toContain('To door "balcony": on the north side, 8.00 m away; 0.70 m of its width overlaps the hole, seen square to the line, and 0.00 m of it is seen straight through; its middle is 0.20 m off the line.')
    const to = (reply.data as { answer: { to: Record<string, unknown> } }).answer.to
    expect(to).toMatchObject({ opening: 'balcony', side: 'north', along: 8, overlap: 0.7, seen: 0, inLine: false })
    const open2 = await b!.call('grid_measure', { plan: 'flat.json', what: 'sightline', from: 'balcony', to: 'front' })
    expect((open2.data as { answer: { to: Record<string, unknown> } }).answer.to).toMatchObject({ side: 'south', overlap: 0.7 })
  })

  it('refuses a missing opening, a wall and arguments it does not take', async () => {
    const bench2 = open({ 'flat.json': flat() })
    const none = await bench2.call('grid_measure', { plan: 'flat.json', what: 'sightline' })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('what=sightline needs from')
    const wallId = await bench2.call('grid_measure', { plan: 'flat.json', what: 'sightline', from: 's' })
    expect(wallId.isError).toBe(true)
    expect(wallId.text).toContain('There is no door, window or opening "s" in the plan.')
    const same = await bench2.call('grid_measure', { plan: 'flat.json', what: 'sightline', from: 'front', to: 'front' })
    expect(same.isError).toBe(true)
    const stray = await bench2.call('grid_measure', { plan: 'flat.json', what: 'sightline', from: 'front', room: 'hall' })
    expect(stray.isError).toBe(true)
    expect(stray.text).toContain('what=sightline takes from, to, not room.')
  })
})

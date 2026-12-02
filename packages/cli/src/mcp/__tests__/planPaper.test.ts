/**
 * VEW-105, as an agent meets it: `grid_view kind=plan` at a `paper_scale` and on a `paper` draws
 * the floor at that scale, with that scale's pen set, its title, a scale bar and the north point,
 * and says how it prints; a paper too small is refused, naming what fits.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, height: 2.7, floor: 'ground' })

/** A house 12 m wide and 6 m deep. */
function house(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: '1',
    units: 'm',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }, { id: 'first', name: 'First floor', level: 1, elevation: 3 }],
    walls: [wall('s', [0, 0], [12, 0]), wall('e', [12, 0], [12, 6]), wall('n', [12, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'r', name: 'Living', use: 'living', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [{ id: 'door', wall: 's', type: 'door', offset: 5, width: 1, height: 2.1, hinge: 'start', swing: 'left' }],
    ...extra,
  }
}

/** A long shed, 60 m by 10 m. */
function shed(): Record<string, unknown> {
  const w = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, height: 4 })
  return { version: '1', units: 'm', walls: [w('s', [0, 0], [60, 0]), w('e', [60, 0], [60, 10]), w('n', [60, 10], [0, 10]), w('w', [0, 10], [0, 0])], rooms: [{ id: 'r', name: 'Store', use: 'storage', boundary: ['s', 'e', 'n', 'w'] }], openings: [] }
}

let b: Bench
beforeAll(() => {
  b = bench({ 'house.json': house({ north: 30 }), 'unturned.json': house(), 'shed.json': shed() })
})
afterAll(() => b.close())

async function ok(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_view', args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(args: Record<string, unknown>): Promise<string> {
  const reply = await b.call('grid_view', args)
  expect(reply.isError).toBe(true)
  return reply.text
}
const pxPerMetre = (reply: Reply): number => (reply.data as { pxPerMetre: number }).pxPerMetre
/** 1:100 with a picture pixel 0.6 pt on the paper. */
const AT_100 = ((10 * 72) / 25.4) / 0.6

describe('a floor plan at a paper scale and on a paper (VEW-105)', () => {
  it('draws the floor at the scale, as the elevations at that scale, and says its title, bar, north and print size', async () => {
    const plan = await ok({ plan: 'house.json', kind: 'plan', paper_scale: '1:100', look: 'technical' })
    expect(pxPerMetre(plan)).toBeCloseTo(AT_100, 0)
    const facade = await ok({ plan: 'house.json', kind: 'facade', side: 'south', paper_scale: '1:100' })
    expect(pxPerMetre(plan)).toBeCloseTo(pxPerMetre(facade), 0)
    expect(pxPerMetre(await ok({ plan: 'house.json', kind: 'plan', paper_scale: '1:50' }))).toBeCloseTo(AT_100 * 2, 0)
    expect(plan.text).toContain("Drawn at 1:100 with that scale's pen set")
    expect(plan.text).toContain('its title "Ground floor plan 1:100"')
    expect(plan.text).toMatch(/a scale bar of \d+ m/)
    expect(plan.text).toContain('the north point, turned to the north the plan states (30°')
    expect(plan.text).toContain('Printed at 120 pixels to the inch')
    expect(plan.text).not.toContain('top-right corner')
    const unturned = await ok({ plan: 'unturned.json', kind: 'plan', paper_scale: '1:100' })
    expect(unturned.text).toContain('a line saying the plan states no north')
    // A plan drawn to the picture is as before.
    const fitted = await ok({ plan: 'house.json', kind: 'plan' })
    expect(fitted.text).not.toContain('Drawn at')
    expect(pxPerMetre(fitted)).toBeGreaterThan(AT_100)
  })

  it('takes the largest scale that fits a paper, or checks the one asked, and names what fits when it does not', async () => {
    const a4 = await ok({ plan: 'house.json', kind: 'plan', paper: 'A4' })
    expect(a4.text).toContain('1:100 is the largest of 1:50, 1:100 and 1:200 at which it fits on A4')
    expect(a4.text).toContain("It fits on A4 portrait inside the sheet's 10 mm margin")
    expect(a4.text).toContain('its title "Ground floor plan 1:100 on A4"')
    expect(pxPerMetre(a4)).toBeCloseTo(AT_100, 0)
    const a3 = await ok({ plan: 'house.json', kind: 'plan', paper: 'A3' })
    expect(a3.text).toContain('1:50 is the largest')
    const shed = await ok({ plan: 'shed.json', kind: 'plan', paper: 'A3' })
    expect(shed.text).toContain('1:200 is the largest')
    expect(shed.text).toContain('A3 landscape')
    const small = await refused({ plan: 'shed.json', kind: 'plan', paper: 'A3', paper_scale: '1:100' })
    expect(small).toMatch(/^At 1:100 this floor plan would be \d+ × \d+ mm, more than A3 holds inside the sheet's 10 mm margin either way round: on A3 it fits at 1:200\./)
    const none = await refused({ plan: 'shed.json', kind: 'plan', paper: 'A4' })
    expect(none).toContain('at 1:200 it fits on A3')
  })

  it('refuses paper for another kind, beside width or aspect, and either beside floor=all', async () => {
    expect(await refused({ plan: 'house.json', kind: 'facade', side: 'south', paper: 'A3' })).toContain('paper is for kind=plan only')
    expect(await refused({ plan: 'house.json', kind: 'plan', paper: 'A3', width: 800 })).toContain('not two of them')
    expect(await refused({ plan: 'house.json', kind: 'plan', paper_scale: '1:100', aspect: '1:1' })).toContain('not two of them')
    expect(await refused({ plan: 'house.json', kind: 'plan', floor: 'all', paper_scale: '1:100' })).toContain('paper_scale')
    expect(await refused({ plan: 'house.json', kind: 'plan', floor: 'all', paper: 'A3' })).toContain('paper')
  })
})

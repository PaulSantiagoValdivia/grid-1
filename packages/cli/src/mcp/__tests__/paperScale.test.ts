/**
 * VEW-92, as an agent meets it: `grid_view kind=facade` and `kind=section` at `paper_scale` draw a
 * set of elevations and sections at one number of pixels a metre, each titled as a planner titles
 * it, with a scale bar under it; and a tall drawing left to its own shape is framed readable.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { limit } from '@ongrid/floorplan/geometry'
import { bench, type Bench, type Reply } from './replay/harness'

const wall = (id: string, start: number[], end: number[], floor: string) => ({ id, start, end, thickness: 0.3, height: 2.7, floor })

/** A house 12 m wide and 6 m deep, its front door in its south wall. */
function house(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: '1',
    units: 'm',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    walls: [wall('s', [0, 0], [12, 0], 'ground'), wall('e', [12, 0], [12, 6], 'ground'), wall('n', [12, 6], [0, 6], 'ground'), wall('w', [0, 6], [0, 0], 'ground')],
    rooms: [{ id: 'r', name: 'Living', use: 'living', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [{ id: 'door', wall: 's', type: 'door', offset: 5, width: 1, height: 2.1, hinge: 'start', swing: 'left' }],
    front: { opening: 'door' },
    ...extra,
  }
}

/** A tower 8 m square and 15 storeys of 3 m. */
function tower(): Record<string, unknown> {
  const floors = Array.from({ length: 15 }, (_, i) => ({ id: `f${i}`, name: `Floor ${i}`, level: i, elevation: i * 3 }))
  const walls = floors.flatMap((f) => [wall(`${f.id}s`, [0, 0], [8, 0], f.id), wall(`${f.id}e`, [8, 0], [8, 8], f.id), wall(`${f.id}n`, [8, 8], [0, 8], f.id), wall(`${f.id}w`, [0, 8], [0, 0], f.id)])
  const rooms = floors.map((f) => ({ id: `${f.id}r`, name: 'Office', use: 'office', boundary: [`${f.id}s`, `${f.id}e`, `${f.id}n`, `${f.id}w`], floor: f.id, height: 2.7 }))
  return { version: '1', units: 'm', floors, walls, rooms, openings: [] }
}

let b: Bench
beforeAll(() => {
  b = bench({
    'house.json': house({ north: 0 }),
    'turned.json': house({ north: 180 }),
    'unturned.json': house(),
    'tower.json': tower(),
  })
})
afterAll(() => b.close())

async function ok(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_view', args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

const pxPerMetre = (reply: Reply): number => (reply.data as { pxPerMetre: number }).pxPerMetre
/** The picture's size, as the answer's first line gives it. */
const sizeOf = (reply: Reply): { width: number; height: number } => {
  const [, width, height] = /(\d+) × (\d+) px/.exec(reply.text)!
  return { width: Number(width), height: Number(height) }
}
const cut = { from: [-1, 3], to: [13, 3] }

describe('elevations and sections at a paper scale (VEW-92)', () => {
  it('draws every side and a section at one number of pixels a metre, which they do not share without it', async () => {
    const south = await ok({ plan: 'house.json', kind: 'facade', side: 'south', paper_scale: '1:100' })
    const east = await ok({ plan: 'house.json', kind: 'facade', side: 'east', paper_scale: '1:100' })
    const section = await ok({ plan: 'house.json', kind: 'section', cut, paper_scale: '1:100' })
    // 1:100 with a pixel 0.6 pt on the paper: 1000 / 100 mm a metre, 72 / 25.4 pt a mm.
    const expected = ((10 * 72) / 25.4) / 0.6
    for (const reply of [south, east, section]) expect(pxPerMetre(reply)).toBeCloseTo(expected, 0)
    const plain = await Promise.all(['south', 'east'].map((side) => ok({ plan: 'house.json', kind: 'facade', side })))
    expect(Math.abs(pxPerMetre(plain[0]!) - pxPerMetre(plain[1]!))).toBeGreaterThan(10)
    const half = await ok({ plan: 'house.json', kind: 'facade', side: 'south', paper_scale: '1:200' })
    expect(pxPerMetre(half)).toBeCloseTo(expected / 2, 0)
  })

  it('titles an elevation by the stated north and the front, and says the scale', async () => {
    const south = await ok({ plan: 'house.json', kind: 'facade', side: 'south', paper_scale: '1:100' })
    expect(south.text).toMatch(/Drawn at 1:100: 1 m = 47\.\d px/)
    expect(south.text).toContain('Title: South (front) elevation 1:100.')
    const east = await ok({ plan: 'house.json', kind: 'facade', side: 'east' })
    expect(east.text).toContain('Title: East elevation.')
    // North turned half a turn: the drawing's south side faces north.
    const turned = await ok({ plan: 'turned.json', kind: 'facade', side: 'south', paper_scale: '1:50' })
    expect(turned.text).toContain('Title: North (front) elevation 1:50.')
    // No north stated: the side of the drawing, never a compass point.
    const unturned = await ok({ plan: 'unturned.json', kind: 'facade', side: 'south' })
    expect(unturned.text).toContain("Title: Front elevation, the drawing's south side.")
    const section = await ok({ plan: 'house.json', kind: 'section', cut, paper_scale: '1:100' })
    expect(section.text).toContain('Title: Section A–A 1:100.')
  })

  it('refuses it beside width or aspect, for another kind, and where the drawing would be too large', async () => {
    const refused = async (args: Record<string, unknown>): Promise<string> => {
      const reply = await b.call('grid_view', args)
      expect(reply.isError).toBe(true)
      return reply.text
    }
    expect(await refused({ plan: 'house.json', kind: 'facade', side: 'south', paper_scale: '1:100', width: 800 })).toContain('not two of them')
    expect(await refused({ plan: 'house.json', kind: 'facade', side: 'south', paper_scale: '1:100', aspect: '1:1' })).toContain('not two of them')
    expect(await refused({ plan: 'house.json', kind: '3d', paper_scale: '1:100' })).toContain('kind=plan, kind=facade and kind=section only')
    const tall = await refused({ plan: 'tower.json', kind: 'facade', side: 'south', paper_scale: '1:50' })
    expect(tall).toContain(`past the ${limit('pictureLongestSide')} px`)
    expect(tall).toContain('it fits at 1:100 or 1:200')
  })

  it('frames a tall section or facade left to its own shape no taller than a reader keeps its words readable at', async () => {
    const towerCut = { from: [-1, 4], to: [9, 4] }
    for (const args of [{ kind: 'section', cut: towerCut }, { kind: 'facade', side: 'south' }]) {
      // Asked 1200 px across, it takes its own shape as before: 2.5 times as tall as wide, 3000 px.
      const before = sizeOf(await ok({ plan: 'tower.json', ...args, width: 1200 }))
      const framed = sizeOf(await ok({ plan: 'tower.json', ...args }))
      expect(framed.width).toBe(1200)
      // The bands under it (the caption, the section's list) are as before; the drawing is framed shorter.
      expect(before.height - framed.height).toBe(3000 - limit('drawingReadableSide'))
    }
  })
})

/**
 * ARE-102: the change's lists carry the slab and the roof of every footprint the work builds, and
 * their removal for every one it takes down; a new room made of old rooms prices only the floor
 * that was not floor before, unless it names a floor finish the old rooms did not.
 */
import { describe, expect, it } from 'vitest'
import { SLAB_THICKNESS } from '@ongrid/floorplan/geometry'
import { refurbishment } from '@ongrid/floorplan/test-support/phases'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planChange } from '../change'

type Phase = 'existing' | 'demolished' | 'new'
const T = 0.2
/** The slab Grid assumes where a floor states none. */
const SLAB = String(SLAB_THICKNESS)

const wall = (id: string, start: [number, number], end: [number, number], phase: Phase, floor = 'g', kind = 'exterior') => ({ id, start, end, thickness: T, height: 2.7, kind, phase, floor })

/** Four walls round a rectangle, ids `<p>s`, `<p>e`, `<p>n`, `<p>w`. */
function box(p: string, x0: number, y0: number, x1: number, y1: number, phase: Phase, floor = 'g') {
  return [
    wall(`${p}s`, [x0, y0], [x1, y0], phase, floor),
    wall(`${p}e`, [x1, y0], [x1, y1], phase, floor),
    wall(`${p}n`, [x1, y1], [x0, y1], phase, floor),
    wall(`${p}w`, [x0, y1], [x0, y0], phase, floor),
  ]
}
const room = (id: string, boundary: string[], phase: Phase, floor = 'g', extra: Record<string, unknown> = {}) => ({ id, name: id, use: 'living', boundary, phase, floor, ...extra })

const FLOORS = [
  { id: 'g', name: 'Ground', level: 0 },
  { id: 'f', name: 'First', level: 1 },
]

const plan = (walls: object[], rooms: object[], floors = FLOORS) => parseFloorPlan({ version: '1', floors, walls, rooms, openings: [] })
const lines = (p: ReturnType<typeof plan>) => planChange(p).lines
const q = (p: ReturnType<typeof plan>, key: string) => lines(p).find((l) => l.key === key)?.quantity

/** The outside face of a w x d box of 0.2 m walls on its centre lines: (w + 0.2)(d + 0.2). */
const outside = (w: number, d: number) => (w + T) * (d + T)

describe('slabs and roofs in the change take-off (ARE-102)', () => {
  const house = () => box('h', 0, 0, 10, 8, 'existing')

  it('gives a building put up beside the house its slab and its roof, new and assumed', () => {
    const p = plan([...house(), ...box('x', 20, 0, 26, 5, 'new')], [room('house', ['hs', 'he', 'hn', 'hw'], 'existing'), room('annex', ['xs', 'xe', 'xn', 'xw'], 'new')])
    const slab = lines(p).find((l) => l.key === `new:slab:base:${SLAB}`)!
    expect(slab).toMatchObject({ list: 'new', unit: 'm2', assumed: true })
    expect(slab.quantity).toBeCloseTo(outside(6, 5), 2)
    expect(slab.what).toContain('New slabs')
    expect(q(p, 'new:roof:flat')).toBeCloseTo(outside(6, 5), 2)
    // Nothing of the house is taken down.
    expect(lines(p).filter((l) => l.key.startsWith('demolish:'))).toEqual([])
  })

  it('takes a demolished hut\'s slab and roof out', () => {
    const p = plan([...house(), ...box('u', 20, 0, 23, 2, 'demolished')], [room('house', ['hs', 'he', 'hn', 'hw'], 'existing'), room('hut', ['us', 'ue', 'un', 'uw'], 'demolished')])
    const out = lines(p).find((l) => l.key === `demolish:slab:base:${SLAB}`)!
    expect(out).toMatchObject({ list: 'demolish', unit: 'm2', assumed: true })
    expect(out.quantity).toBeCloseTo(outside(3, 2), 2)
    expect(q(p, 'demolish:roof:flat')).toBeCloseTo(outside(3, 2), 2)
    expect(lines(p).filter((l) => l.key.startsWith('new:'))).toEqual([])
  })

  it('strips the roof under a new storey and gives the storey its slab and its own roof', () => {
    const p = plan(
      [...house(), ...box('f', 0, 0, 10, 8, 'new', 'f')],
      [room('house', ['hs', 'he', 'hn', 'hw'], 'existing'), room('upstairs', ['fs', 'fe', 'fn', 'fw'], 'new', 'f')],
    )
    expect(q(p, 'demolish:roof:flat')).toBeCloseTo(outside(10, 8), 2)
    expect(q(p, `new:slab:floor:${SLAB}`)).toBeCloseTo(outside(10, 8), 2)
    expect(q(p, 'new:roof:flat')).toBeCloseTo(outside(10, 8), 2)
    expect(q(p, `new:slab:base:${SLAB}`)).toBeUndefined()
    // The lists stay in the order the work is done, slabs and roofs after the walls.
    const keys = lines(p).map((l) => l.key)
    expect(keys.indexOf('demolish:roof:flat')).toBeLessThan(keys.indexOf('new:wall:exterior:0.2'))
    expect(keys.indexOf('new:wall:exterior:0.2')).toBeLessThan(keys.indexOf(`new:slab:floor:${SLAB}`))
  })

  it('measures a pitched roof taken down on its slope, keyed by its shape', () => {
    const floors = [{ id: 'g', name: 'Ground', level: 0, roof: { shape: 'gable', eaves: 2.7, pitch: 30 } }]
    const p = plan(box('u', 0, 0, 4, 3, 'demolished'), [room('hut', ['us', 'ue', 'un', 'uw'], 'demolished')], floors)
    const roof = lines(p).find((l) => l.key === 'demolish:roof:gable')!
    expect(roof.quantity).toBeCloseTo(outside(4, 3) / Math.cos((30 * Math.PI) / 180), 1)
    expect(roof.what).toContain('gable')
  })

  it('prices only the part of an extension\'s slab and roof past the old outline', () => {
    // The old east wall comes down and the house runs 4 m further east.
    const walls = [
      wall('hs', [0, 0], [10, 0], 'existing'),
      wall('hn', [10, 8], [0, 8], 'existing'),
      wall('hw', [0, 8], [0, 0], 'existing'),
      wall('he', [10, 0], [10, 8], 'demolished'),
      wall('xs', [10, 0], [14, 0], 'new'),
      wall('xe', [14, 0], [14, 8], 'new'),
      wall('xn', [14, 8], [10, 8], 'new'),
    ]
    const p = plan(walls, [room('house', ['hs', 'he', 'hn', 'hw'], 'demolished'), room('big', ['hs', 'xs', 'xe', 'xn', 'hn', 'hw'], 'new')])
    expect(q(p, `new:slab:base:${SLAB}`)).toBeCloseTo(4 * 8.2, 1)
    expect(q(p, 'new:roof:flat')).toBeCloseTo(4 * 8.2, 1)
    expect(q(p, `demolish:slab:base:${SLAB}`)).toBeUndefined()
    expect(q(p, 'demolish:roof:flat')).toBeUndefined()
  })
})

describe('the floor of a new room made of old rooms (ARE-102)', () => {
  /** Two rooms of 4 x 4 knocked into one 8 x 4 room: the 0.1 m wall between them comes down. */
  function knockedThrough(finishes: { old?: [string, string]; next?: string } = {}) {
    const walls = [
      wall('ws', [0, 0], [8, 0], 'existing'),
      wall('we', [8, 0], [8, 4], 'existing'),
      wall('wn', [8, 4], [0, 4], 'existing'),
      wall('ww', [0, 4], [0, 0], 'existing'),
      { ...wall('wm', [4, 0], [4, 4], 'demolished', 'g', 'interior'), thickness: 0.1 },
    ]
    const finish = (f: string | undefined) => (f === undefined ? {} : { finishes: { floor: f } })
    return plan(walls, [
      room('a', ['ws', 'wm', 'wn', 'ww'], 'demolished', 'g', finish(finishes.old?.[0])),
      room('b', ['ws', 'we', 'wn', 'wm'], 'demolished', 'g', finish(finishes.old?.[1])),
      room('ab', ['ws', 'we', 'wn', 'ww'], 'new', 'g', finish(finishes.next)),
    ])
  }

  it('prices only the strip where the wall stood', () => {
    const p = knockedThrough()
    // The room is 7.8 x 3.8 inside; the old rooms 3.85 x 3.8 each; the strip 0.1 x 3.8.
    expect(q(p, 'new:floor:living')).toBeCloseTo(0.1 * 3.8, 3)
    // Neither slab nor roof changes.
    expect(lines(p).filter((l) => l.key.includes(':slab:') || l.key.includes(':roof:'))).toEqual([])
  })

  it('keeps the old floor where the new room names the finish the old rooms named', () => {
    const p = knockedThrough({ old: ['oak boards', 'oak boards'], next: 'oak boards' })
    expect(q(p, 'new:floor:living:oak boards')).toBeCloseTo(0.1 * 3.8, 3)
  })

  it('prices new finish over an old room whose floor finish the new room changes', () => {
    const p = knockedThrough({ old: ['oak boards', 'tiles'], next: 'oak boards' })
    const line = lines(p).find((l) => l.key === 'new:floor:living:oak boards')!
    expect(line.quantity).toBeCloseTo(0.1 * 3.8 + 3.85 * 3.8, 3)
    expect(line.what).toContain('oak boards')
    // Over old rooms that named no finish, a named one is new finish all over.
    expect(q(knockedThrough({ next: 'tiles' }), 'new:floor:living:tiles')).toBeCloseTo(7.8 * 3.8, 3)
  })

  it('prices a room where no room stood whole, and leaves untouched rooms out', () => {
    const p = plan(
      [...box('h', 0, 0, 10, 8, 'existing'), ...box('x', 20, 0, 26, 5, 'new')],
      [room('house', ['hs', 'he', 'hn', 'hw'], 'existing'), room('annex', ['xs', 'xe', 'xn', 'xw'], 'new')],
    )
    expect(q(p, 'new:floor:living')).toBeCloseTo(5.8 * 4.8, 3)
  })

  it('prices only the strip of the refurbished flat\'s kitchen knocked into its dining room', () => {
    const p = refurbishment()
    const floors = planChange(p).lines.filter((l) => l.key.startsWith('new:floor'))
    // The kitchen and dining room were one room's floor but for the wall between them, 5 m x 0.1 m.
    expect(floors.find((l) => l.key === 'new:floor:kitchen')?.quantity).toBeCloseTo(0.5, 1)
    // The living room and the study are made of the old living room: a partition takes floor, none is new.
    expect(floors.find((l) => l.key === 'new:floor:living')).toBeUndefined()
    expect(floors.find((l) => l.key === 'new:floor:study')).toBeUndefined()
  })
})

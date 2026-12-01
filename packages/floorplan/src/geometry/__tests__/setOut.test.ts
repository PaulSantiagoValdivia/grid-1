/**
 * CNT-67: a fixture set out from the wall faces. The hall of `genkanFlat` has its inside faces at
 * x 1.55 (the partition `x`, 0.1 thick, with a doorless opening from y 1 to 1.9) and 3.9, and
 * y 0.1 and 2.9 (the outside walls, 0.2 thick).
 */
import { describe, expect, it } from 'vitest'
import type { Item } from '../../types/floorplan'
import { genkanFlat } from '../../test-support/plans'
import type { FloorPlan } from '../plan'
import { itemSetOut } from '../setOut'

const ITEMS: Item[] = [
  { id: 'wc', kind: 'toilet', at: [2.2, 0.425], size: [0.4, 0.65], height: 0.8 },
  { id: 'shower', kind: 'shower', at: [3.45, 2.45], size: [0.9, 0.9], height: 2, turn: 90 },
  { id: 'tub', kind: 'bath', at: [2.5, 1.5], size: [1.7, 0.7], height: 0.55 },
  { id: 'sofa', kind: 'sofa', at: [3, 1.2], size: [1.6, 0.8], height: 0.8 },
]

const plan = (items: Item[] = ITEMS, more: Partial<FloorPlan> = {}): FloorPlan => ({ ...genkanFlat(0), items, ...more })
const close = (value: number | null | undefined, expected: number): void => expect(value ?? NaN).toBeCloseTo(expected, 9)

describe('itemSetOut', () => {
  it('sets a WC out from the nearer side face and the face behind it, and says it backs onto that wall', () => {
    const wc = itemSetOut(plan()).find((row) => row.id === 'wc')!
    expect(wc.side).toMatchObject({ wall: 'x', toward: 'left' })
    close(wc.side?.centre, 0.65)
    expect(wc.back).toMatchObject({ wall: 's' })
    close(wc.back?.front, 0.65)
    close(wc.back?.gap, 0)
    expect(wc.backsOnto).toBe('s')
    expect(wc.outlet).toBeNull()
  })

  it('measures along a turned fixture\'s own axes, and gives a shower\'s outlet from the same faces', () => {
    const shower = itemSetOut(plan()).find((row) => row.id === 'shower')!
    expect(shower.side).toMatchObject({ wall: 'n', toward: 'right' })
    close(shower.side?.centre, 0.45)
    expect(shower.backsOnto).toBe('e')
    close(shower.back?.front, 0.9)
    close(shower.outlet?.fromSide, 0.45)
    close(shower.outlet?.fromBack, 0.45)
  })

  it('reads a wall\'s face past the opening in it, gives the gap of a fixture standing free and a bath\'s waste at its end', () => {
    const tub = itemSetOut(plan()).find((row) => row.id === 'tub')!
    // The line to its left runs through the doorless opening in x, and still meets x's face.
    expect(tub.side).toMatchObject({ wall: 'x', toward: 'left' })
    close(tub.side?.centre, 0.95)
    close(tub.back?.gap, 1.05)
    expect(tub.backsOnto).toBeNull()
    close(tub.outlet?.fromSide, 0.275)
    close(tub.outlet?.fromBack, 1.4)
  })

  it('keeps fixtures alone when asked, one floor\'s, and no face in a virtual wall or one to be demolished', () => {
    expect(itemSetOut(plan(), { groups: ['fixture'] }).map((row) => row.id)).toEqual(['wc', 'shower', 'tub'])
    expect(itemSetOut(plan(), { floor: 'upper' })).toEqual([])
    const walls = genkanFlat(0).walls.map((w) => (w.id === 'x' ? { ...w, virtual: true } : w.id === 's' ? { ...w, phase: 'demolished' as const } : w))
    const wc = itemSetOut(plan(ITEMS, { walls })).find((row) => row.id === 'wc')!
    expect(wc.side).toMatchObject({ wall: 'e', toward: 'right' })
    expect(wc.back).toBeNull()
    expect(wc.backsOnto).toBeNull()
  })
})

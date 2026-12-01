/**
 * CNT-71: a chair or a stool at its table, desk or counter is one seating set with it: it stands
 * in none of its own set's clear floor, and the set keeps its clear floor past its seats.
 */
import { describe, expect, it } from 'vitest'
import type { Item } from '../../types/floorplan'
import { flat } from '../../test-support/plans'
import { validatePlan } from '../validate'
import { itemFootprint } from '../items'
import { seatingSets } from '../seatingSets'

const at = (id: string, kind: Item['kind'], x: number, y: number, size: [number, number], extra: Partial<Item> = {}): Item => ({ id, kind, at: [x, y], size, height: 0.8, ...extra })
const stool = (id: string, x: number, y: number): Item => at(id, 'stool', x, y, [0.4, 0.4], { height: 0.75 })
const chair = (id: string, x: number, y: number, turn = 0): Item => at(id, 'chair', x, y, [0.45, 0.5], { height: 0.9, turn })
/** The clashes of the items in the flat's kitchen (x 4 to 10, y 0 to 4), each as its item and what it names. */
const clashes = (items: Item[]): [string, string, readonly string[] | undefined][] =>
  validatePlan({ ...flat(), items }).issues
    .filter((i) => i.code === 'item/clearance-blocked' || i.code === 'item/overlap')
    .map((i) => [i.code, i.id, (i as { hits?: readonly string[] }).hits])

describe('a seating set', () => {
  it('finds each seat at the nearest table, desk or counter, whichever way it is turned', () => {
    const items = [
      at('bar', 'counter', 7, 1, [3, 0.6], { height: 1.1, clearance: 1.2 }),
      stool('st1', 6, 1.55),
      stool('st2', 7, 1.55),
      at('desk', 'desk', 5, 3, [1.2, 0.6], { height: 0.75 }),
      chair('c1', 5, 2.45),
      // Turned away from the desk, and still at it.
      chair('c2', 5.6, 2.45, 180),
      // Too far from anything.
      stool('st3', 9, 3.5),
    ]
    const found = seatingSets(items.map((item) => ({ item, footprint: itemFootprint(item) })))
    expect(found.sets).toEqual([
      { host: 'bar', seats: ['st1', 'st2'] },
      { host: 'desk', seats: ['c1', 'c2'] },
    ])
    expect([...found.hostOf.keys()]).toEqual(['st1', 'st2', 'c1', 'c2'])
  })

  it("names no bar stool in its bar's clear floor, and no chair in its desk's", () => {
    const bar = at('bar', 'counter', 7, 1, [3, 0.6], { height: 1.1, clearance: 1.2 })
    expect(clashes([bar, stool('st1', 6, 1.55), stool('st2', 7, 1.55), stool('st3', 8, 1.55)])).toEqual([])
    const desk = at('desk', 'desk', 7, 1, [1.2, 0.6], { height: 0.75, clearance: 0.75 })
    expect(clashes([desk, chair('c1', 7, 1.55, 180)])).toEqual([])
  })

  it('lets chairs tuck under their table', () => {
    const table = at('table', 'table', 7, 2, [1.2, 0.8], { height: 0.75 })
    expect(clashes([table, chair('c1', 6.7, 1.75), chair('c2', 7.3, 1.75), chair('c3', 7, 2.25, 180)])).toEqual([])
  })

  it("keeps the set's clear floor past its seats, and names what stands in it", () => {
    // The bar's 1.20 m starts behind its stools, at y 2.95, and reaches the wall at y 4.
    const bar = at('bar', 'counter', 7, 2.2, [3, 0.6], { height: 1.1, clearance: 1.2 })
    expect(clashes([bar, stool('st1', 6, 2.75), stool('st2', 8, 2.75)])).toEqual([['item/clearance-blocked', 'bar', ['kb2']]])
    // Without its stools, the bar's own 1.20 m stops short of the wall.
    expect(clashes([bar])).toEqual([])
    // A counter's own stools push it out as well.
    expect(clashes([{ ...bar, stools: 3 }])).toEqual([['item/clearance-blocked', 'bar', ['kb2']]])
  })

  it("still names a seat in another counter's clear floor, and a chair past the reach", () => {
    const a = at('a', 'counter', 6, 1, [1.5, 0.6], { height: 1.1, clearance: 1.2 })
    const b = at('b', 'counter', 6, 3.4, [1.5, 0.6], { height: 1.1, clearance: 1.2, turn: 180 })
    expect(clashes([a, b, stool('st1', 6, 1.75)])).toContainEqual(['item/clearance-blocked', 'b', ['st1']])
    const desk = at('desk', 'desk', 7, 1, [1.2, 0.6], { height: 0.75, clearance: 0.75 })
    // 0.55 m off the desk's front, past the 0.50 m reach, and in its 0.75 m.
    expect(clashes([desk, chair('c1', 7, 2.1, 180)])).toEqual([['item/clearance-blocked', 'desk', ['c1']]])
  })

  it('still names two chairs of one set standing in each other', () => {
    const table = at('table', 'table', 7, 2, [1.2, 0.8], { height: 0.75 })
    expect(clashes([table, chair('c1', 6.8, 1.35), chair('c2', 7, 1.35)])).toEqual([['item/overlap', 'c2', ['c1']]])
  })
})

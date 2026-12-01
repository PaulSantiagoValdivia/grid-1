/**
 * CNT-66: the clear floor round every bed, side by side: measured square out from each side over
 * its whole length to the nearest wall face, room edge, column or standing item; what bounds it
 * and its way; set against the person's figure, else the bed's own; bays that are zones.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { surveyPlan } from '../survey'
import { bedClearances, bedData, bedLines, type BedFigures, type BedSideClear } from '../bedClear'

const L = (v: number): string => `${v.toFixed(2)} m`
const none: BedFigures = () => null

const wall = (id: string, start: number[], end: number[], more: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.1, height: 3, kind: 'exterior', ...more })

/** A ward `w` × `h` between wall centre lines, its walls 0.1 thick, so its floor runs from 0.05 to w − 0.05. */
function ward(w: number, h: number, items: unknown[], extra: Record<string, unknown> = {}): unknown {
  return {
    version: '1',
    units: 'm',
    walls: [wall('s', [0, 0], [w, 0]), wall('e', [w, 0], [w, h]), wall('n', [0, h], [w, h]), wall('w', [0, h], [0, 0])],
    rooms: [{ id: 'icu', name: 'ICU', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [],
    items,
    ...extra,
  }
}

/** A clinical bed from the library, its head against the south wall, its middle `x` along. */
const bed = (id: string, x: number, more: Record<string, unknown> = {}) => ({ id, library: 'clinical-bed', at: [x, 0.05 + 1.1], ...more })

const measure = (plan: unknown, figures: BedFigures = none, ask = {}) => {
  const survey = surveyPlan(parseFloorPlan(plan))
  return { survey, found: bedClearances(survey, figures, ask) }
}
const side = (sides: readonly BedSideClear[], name: string): BedSideClear => sides.find((s) => s.side === name)!

describe('CNT-66: every side of every bed', () => {
  it('measures each side to the wall face or the bed beside it, its way and what bounds it', () => {
    const { found } = measure(ward(8, 6, [bed('b1', 2), bed('b2', 4.5)]))
    expect(found.beds.map((b) => [b.id, b.bay, b.floor, b.library])).toEqual([['b1', 'icu', 'ground', 'clinical-bed'], ['b2', 'icu', 'ground', 'clinical-bed']])
    const b1 = found.beds[0]!.sides
    expect(b1.map((s) => [s.side, s.way])).toEqual([['head', 'south'], ['left', 'west'], ['right', 'east'], ['foot', 'north']])
    expect(side(b1, 'head')).toMatchObject({ clear: 0, bound: { kind: 'wall', id: 's' }, figure: null, from: null, short: false })
    expect(side(b1, 'left').clear).toBeCloseTo(1.45, 6)
    expect(side(b1, 'left').bound).toEqual({ kind: 'wall', id: 'w' })
    // Bounded by the next bed: measured to it, the gap is for both.
    expect(side(b1, 'right').clear).toBeCloseTo(1.5, 6)
    expect(side(b1, 'right').bound).toEqual({ kind: 'item', id: 'b2' })
    expect(side(b1, 'foot').clear).toBeCloseTo(5.95 - 2.25, 6)
    expect(side(found.beds[1]!.sides, 'left').bound).toEqual({ kind: 'item', id: 'b1' })
    expect(side(found.beds[1]!.sides, 'right').clear).toBeCloseTo(7.95 - 5, 6)
  })

  it('sets each side against the clear floor the bed keeps, from its library entry, Grid\'s own figure', () => {
    const { found } = measure(ward(8, 6, [bed('b1', 1.5)]))
    const sides = found.beds[0]!.sides
    expect(side(sides, 'left')).toMatchObject({ figure: 1.2, from: 'library', short: true })
    expect(side(sides, 'left').clear).toBeCloseTo(0.95, 6)
    expect(side(sides, 'right')).toMatchObject({ figure: 1.2, from: 'library', short: false })
    expect(side(sides, 'foot')).toMatchObject({ figure: 1.2, from: 'library', short: false })
    // A figure stated on the bed is its own.
    const own = measure(ward(8, 6, [bed('b1', 1.5, { clearSides: { left: 0.9, right: 0.9 } })])).found.beds[0]!.sides
    expect(side(own, 'left')).toMatchObject({ figure: 0.9, from: 'item', short: false })
    expect(side(own, 'foot')).toMatchObject({ figure: 1.2, from: 'library' })
  })

  it('lets the person\'s own figures win, for the sides and for the foot, and only in the rooms they are for', () => {
    const figures: BedFigures = (kind, rooms) => (rooms.includes('icu') ? (kind === 'side' ? 2 : 2.3) : null)
    const { found, survey } = measure(ward(8, 6, [bed('b1', 2), bed('b2', 4.5)]), figures)
    const b1 = found.beds[0]!.sides
    expect(side(b1, 'left')).toMatchObject({ figure: 2, from: 'person', short: true })
    expect(side(b1, 'right')).toMatchObject({ figure: 2, from: 'person', short: true })
    expect(side(b1, 'foot')).toMatchObject({ figure: 2.3, from: 'person', short: false })
    expect(side(b1, 'head')).toMatchObject({ figure: null, from: null })
    const text = bedLines(survey, found, L).join('\n')
    expect(text).toContain('Beds (2), each side measured square out')
    expect(text).toContain('3 short of their figure')
    expect(text).toContain('"ICU", floor "ground" (2):')
    expect(text).toContain('left (west) 1.45 m clear to wall "w", short of your 2.00 m by 0.55 m')
    expect(text).toContain('right (east) 1.50 m clear to "Clinical bed" (bed "b2"), short of your 2.00 m by 0.50 m')
    expect(text).toContain('foot (north) 3.70 m clear to wall "n", at least your 2.30 m')
    expect(bedData(found)['short']).toEqual([{ bed: 'b1', side: 'left' }, { bed: 'b1', side: 'right' }, { bed: 'b2', side: 'left' }])
    // Not for this room: the bed's own figures are used.
    const elsewhere = measure(ward(8, 6, [bed('b1', 2)]), (_, rooms) => (rooms.includes('theatre') ? 2 : null)).found.beds[0]!.sides
    expect(side(elsewhere, 'left').from).toBe('library')
  })

  it('is bounded by a column and a standing item, never by a pendant hung above, a rug or a point', () => {
    const items = [
      bed('b1', 2),
      { id: 'p1', library: 'pendant-zone', at: [3, 0.35] },
      { id: 'r1', kind: 'rug', at: [2, 3], size: [2, 1], height: 0.01 },
      { id: 'x1', library: 'extinguisher', at: [0.7, 1] },
      { id: 't1', kind: 'table', at: [2, 4], size: [0.6, 0.4], height: 0.8 },
    ]
    const { found } = measure(ward(8, 6, items, { columns: [{ id: 'c1', shape: 'square', width: 0.3, depth: 0.3, at: [3.2, 1.5] }] }))
    const sides = found.beds[0]!.sides
    expect(side(sides, 'right').bound).toEqual({ kind: 'column', id: 'c1' })
    expect(side(sides, 'right').clear).toBeCloseTo(3.05 - 2.5, 6)
    expect(side(sides, 'foot').bound).toEqual({ kind: 'item', id: 't1' })
    expect(side(sides, 'foot').clear).toBeCloseTo(3.8 - 2.25, 6)
    expect(side(sides, 'left').bound).toEqual({ kind: 'wall', id: 'w' })
  })

  it('turns with the bed, names the sides by the plan\'s north, and lists a bed in no room apart', () => {
    const turned = { id: 'b1', library: 'clinical-bed', at: [0.05 + 1.1, 3], turn: 270 }
    const { found, survey } = measure(ward(8, 6, [turned, { id: 'out', library: 'clinical-bed', at: [20, 20] }], { north: 0 }))
    const sides = found.beds[0]!.sides
    expect(sides.map((s) => [s.side, s.way])).toEqual([['head', 'west'], ['left', 'north'], ['right', 'south'], ['foot', 'east']])
    expect(side(sides, 'head').clear).toBeCloseTo(0, 6)
    expect(side(sides, 'left').clear).toBeCloseTo(5.95 - 3.5, 6)
    expect(found.noRoom).toEqual(['out'])
    expect(found.northStated).toBe(true)
    expect(bedLines(survey, found, L).join('\n')).toContain('Not measured, standing in no room (1): "out".')
  })

  it('lists a bed in its bay when the bay is a zone of the ward, measured in the whole ward', () => {
    const plan = {
      version: '1',
      units: 'm',
      walls: [
        wall('s1', [0, 0], [4, 0]), wall('s2', [4, 0], [8, 0]), wall('e', [8, 0], [8, 6]), wall('n2', [8, 6], [4, 6]), wall('n1', [4, 6], [0, 6]), wall('w', [0, 6], [0, 0]),
        { id: 'v', start: [4, 0], end: [4, 6], thickness: 0, height: 3, virtual: true },
      ],
      rooms: [
        { id: 'ward', name: 'Ward', boundary: ['s1', 's2', 'e', 'n2', 'n1', 'w'] },
        { id: 'bay1', name: 'Bay 1', boundary: ['s1', 'v', 'n1', 'w'], partOf: 'ward' },
        { id: 'bay2', name: 'Bay 2', boundary: ['s2', 'e', 'n2', 'v'], partOf: 'ward' },
      ],
      openings: [],
      items: [bed('b1', 3), bed('b2', 5)],
    }
    const { found } = measure(plan, (kind, rooms) => (kind === 'side' && rooms.includes('bay2') ? 1 : null))
    expect(found.beds.map((b) => [b.id, b.bay, b.room])).toEqual([['b1', 'bay1', 'ward'], ['b2', 'bay2', 'ward']])
    // The dividing line between the bays bounds nothing: the next bed does.
    expect(side(found.beds[0]!.sides, 'right').bound).toEqual({ kind: 'item', id: 'b2' })
    expect(side(found.beds[0]!.sides, 'right').from).toBe('library')
    expect(side(found.beds[1]!.sides, 'right')).toMatchObject({ figure: 1, from: 'person' })
    expect(measure(plan, none, { room: 'bay2' }).found.beds.map((b) => b.id)).toEqual(['b2'])
    expect(measure(plan, none, { room: 'ward' }).found.beds.map((b) => b.id)).toEqual(['b1', 'b2'])
  })

  it('says so when no bed stands in a room', () => {
    const { found, survey } = measure(ward(4, 4, []))
    expect(found.beds).toEqual([])
    expect(bedLines(survey, found, L)).toContain('No bed stands in a room to measure round.')
  })
})

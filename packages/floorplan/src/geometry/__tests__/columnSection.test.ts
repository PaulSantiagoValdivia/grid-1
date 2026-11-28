/**
 * VEW-90: columns in sections and elevations. A section through an open office cuts the columns on
 * its line, slab to slab, with the walls and slabs, and sees the columns beyond; an elevation sees
 * a column that stands clear of the walls and not one behind them.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../../rooms'
import { parseFloorPlan } from '../../types/floorplan'
import type { FloorPlan } from '../plan'
import { planSection, type SectionLine } from '../section'
import { planFacade } from '../facade'
import { openOffice } from '../../test-support/columns'

function written(text: readonly string[]): FloorPlan {
  const result = compileRoomsText(text.join('\n'))
  expect(result.plan, JSON.stringify(result.problems)).not.toBeNull()
  return parseFloorPlan(result.plan)
}

const span = (rings: readonly (readonly { x: number; y: number }[])[]) => {
  const xs = rings.flat().map((p) => p.x)
  const ys = rings.flat().map((p) => p.y)
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

// Across the office through c1 and c2 (at y = 4.6), looking north toward c3 (at y = 7.2).
const THROUGH_COLUMNS: SectionLine = { from: { x: -1, y: 4.6 }, to: { x: 11.2, y: 4.6 }, toward: 'left' }

describe('a section through an open office with columns', () => {
  const office = openOffice()
  const section = planSection(office, THROUGH_COLUMNS)
  const bare = planSection(parseFloorPlan({ ...office, columns: undefined }), THROUGH_COLUMNS)

  it('cuts each column on the line, as wide as it is, from the floor up to the ceiling', () => {
    const cut = section.parts.filter((p) => p.kind === 'column')
    expect(cut.map((p) => p.id)).toEqual(['c1', 'c2'])
    const c1 = span(cut[0]!.rings)
    // c1's middle is 3.4 m along the plan, 4.4 m from the line's start; 0.37 m wide.
    expect(c1.x0).toBeCloseTo(4.4 - 0.185, 2)
    expect(c1.x1).toBeCloseTo(4.4 + 0.185, 2)
    expect(c1.y0).toBeCloseTo(0, 6)
    const wall = span(section.parts.find((p) => p.kind === 'wall')!.rings)
    expect(c1.y1).toBeCloseTo(wall.y1, 6)
  })

  it('joins the columns into the cut, standing on the slab and under the roof, where the office had none', () => {
    expect(bare.parts.some((p) => p.kind === 'column')).toBe(false)
    // Slab to slab: each column meets the floor's slab and the roof, so the cut stays one shape, with a hole each side of each column.
    expect(section.cut.length).toBe(bare.cut.length)
    expect(section.cut[0]!.holes.length).toBe(bare.cut[0]!.holes.length + 2)
  })

  it('sees the column beyond the line, and none behind it', () => {
    const seen = section.beyond.filter((f) => f.kind === 'column')
    expect(seen.some((f) => f.id === 'c3' && f.depth > 2)).toBe(true)
    expect(seen.every((f) => f.depth >= 0)).toBe(true)
    expect(bare.beyond.some((f) => f.kind === 'column')).toBe(false)
  })

  it('looking the other way sees no column beyond, since c3 is behind', () => {
    const back = planSection(office, { ...THROUGH_COLUMNS, toward: 'right' })
    expect(back.beyond.some((f) => f.kind === 'column' && f.id === 'c3')).toBe(false)
  })
})

describe('columns through two floors', () => {
  const plan = written([
    'walls outside 0.3 inside 0.1 height 3',
    'floor ground "Ground"',
    'room hall "Hall" storage 20 x 12 at 0,0',
    'column g1 0.4 at 5,6 through first',
    'column g2 0.4 at 15,6 on ground',
    'column porch 0.3 at 10,-2',
    'floor first "First" level 1 elevation 3',
    'room loft "Loft" storage 20 x 12 at 0,0',
    'column f1 0.3 at 10,6',
  ])
  const section = planSection(plan, { from: { x: -3, y: 6 }, to: { x: 23, y: 6 }, toward: 'left' })
  const cut = (id: string) => span(section.parts.find((p) => p.kind === 'column' && p.id === id)!.rings)
  const firstSlab = span(section.parts.filter((p) => p.kind === 'slab' && p.floor === 'first').flatMap((p) => p.rings))

  it('cuts a column on one floor from its floor up to the underside of the slab over it', () => {
    expect(cut('g2').y0).toBeCloseTo(0, 6)
    expect(cut('g2').y1).toBeCloseTo(firstSlab.y0, 6)
    expect(cut('f1').y0).toBeCloseTo(3, 6)
  })

  it('cuts a column through floors once, whole, from its own floor to the top of the one it rises through', () => {
    expect(section.parts.filter((p) => p.id === 'g1')).toHaveLength(1)
    expect(cut('g1').y0).toBeCloseTo(0, 6)
    expect(cut('g1').y1).toBeCloseTo(cut('f1').y1, 6)
    expect(cut('g1').y1).toBeGreaterThan(3)
  })

  it('sees a column in front of the building in the south elevation, and none behind the walls', () => {
    const south = planFacade(plan, 'south')
    expect(south.columns).toEqual(['porch'])
    const face = south.faces.find((f) => f.kind === 'column')!
    expect(face.column).toBe('porch')
    expect(face.wall).toBeNull()
    expect(face.u1 - face.u0).toBeCloseTo(0.3, 6)
    expect(face.bottom).toBeCloseTo(0, 6)
    expect(face.top).toBeCloseTo(3, 6)
    // It stands in front of the wall: nearer, so drawn after it.
    const wall = south.faces.find((f) => f.kind === 'wall' && f.floor === 'ground')!
    expect(face.depth).toBeLessThan(wall.depth)
    expect(south.faces.indexOf(face)).toBeGreaterThan(south.faces.indexOf(wall))
    expect(planFacade(plan, 'north').columns).toEqual([])
  })
})

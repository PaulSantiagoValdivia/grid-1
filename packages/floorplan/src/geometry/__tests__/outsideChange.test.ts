/** CMD-66: what a change did to the outside outline, said in sentences. */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../../rooms'
import { english } from '../../messages/say'
import { FloorPlanSchema, type FloorPlan } from '../../types/floorplan'
import { outsideChange, type OutsideChangeOptions } from '../outsideChange'

type Box = readonly [number, number, number, number]

/** A plan of rectangular rooms, each with four walls of its own on its centre lines, 0.2 m thick. */
function plan(rooms: readonly (Box | readonly [...Box, string])[], floors?: readonly { id: string; name: string; level: number }[]): FloorPlan {
  const walls: Record<string, unknown>[] = []
  const out = rooms.map(([x0, y0, x1, y1, floor], i) => {
    const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
    const ids = corners.map((start, k) => {
      walls.push({ id: `r${i}w${k}`, start, end: corners[(k + 1) % 4], thickness: 0.2, ...(floor === undefined ? {} : { floor }) })
      return `r${i}w${k}`
    })
    return { id: `r${i}`, name: `Room ${i}`, boundary: ids, ...(floor === undefined ? {} : { floor }) }
  })
  return FloorPlanSchema.parse({ version: '1', units: 'm', walls, rooms: out, openings: [], ...(floors === undefined ? {} : { floors }) })
}

const said = (before: FloorPlan, after: FloorPlan, options?: OutsideChangeOptions): string[] => outsideChange(before, after, options).map((s) => english(s))

const SIZE = '10.20 m × 5.20 m'
const AXES = 'to the outer wall faces, east to west × north to south'

describe('the outside outline after a change (CMD-66)', () => {
  const one = plan([[0, 0, 10, 5]])

  it('names the side that went out and the overall size before and after', () => {
    expect(said(one, plan([[0, 0, 10, 6.3]]))).toEqual([
      `The outside outline moved: out 1.30 m to the north. Overall ${AXES}: ${SIZE} → 10.20 m × 6.50 m.`
    ])
  })

  it('names each side that moved, in or out', () => {
    const [line] = said(one, plan([[-1, 0.5, 10, 5]]))
    expect(line).toContain('in 0.50 m on the south side and out 1.00 m to the west.')
  })

  it('says a change inside the same overall size', () => {
    // An L cut from one corner: the box stays.
    const notched = plan([[0, 0, 10, 3], [0, 3, 6, 5]])
    const [line] = said(one, notched)
    expect(line).toMatch(new RegExp(`^The outside outline changed within the same overall size, ${SIZE} east to west × north to south: \\d+\\.\\d\\d m² taken out of it\\.$`))
  })

  it('says nothing when only the inside changed', () => {
    expect(said(plan([[0, 0, 4, 5], [4, 0, 10, 5]]), plan([[0, 0, 7, 5], [7, 0, 10, 5]]))).toEqual([])
  })

  it('does not count a balcony drawn outside as the building growing', () => {
    const balcony = plan([[0, 0, 10, 5], [2, 5, 6, 6.5]])
    const withBalcony: FloorPlan = { ...balcony, rooms: balcony.rooms.map((room) => (room.id === 'r1' ? { ...room, outdoor: 'balcony' } : room)) }
    expect(said(one, withBalcony)).toEqual([])
  })

  it('says of a turn only the overall size, and nothing when the size stayed', () => {
    expect(said(one, plan([[0, 0, 5, 10]]), { whole: true })).toEqual([`The overall size ${AXES}, changed: ${SIZE} → 5.20 m × 10.20 m.`])
    expect(said(one, plan([[-10, 0, 0, 5]]), { whole: true })).toEqual([])
  })

  it('lays a plan drawn from another origin on the one before', () => {
    // The north room grew by 1 m and everything was drawn 1 m further south.
    const before = plan([[0, 0, 4, 5], [4, 0, 10, 5], [0, 5, 10, 8]])
    const after = plan([[0, -1, 4, 4], [4, -1, 10, 4], [0, 4, 10, 8]])
    expect(said(before, after, { redrawn: true })[0]).toContain('moved: out 1.00 m to the north.')
    expect(said(before, after)[0]).toContain('out 1.00 m to the south')
  })

  it('names the floors it moved on, those with the same change together', () => {
    const floors = [
      { id: 'ground', name: 'Ground', level: 0 },
      { id: 'first', name: 'First', level: 1 },
      { id: 'second', name: 'Second', level: 2 }
    ]
    const stack = (east: number): FloorPlan => plan([[0, 0, 10, 5, 'ground'], [0, 0, east, 5, 'first'], [0, 0, east, 5, 'second']], floors)
    const lines = said(stack(10), stack(11))
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(/^On floors "First" and "Second": The outside outline moved: out 1\.00 m to the east\./)
  })

  it('says when a floor added changes the size round all floors', () => {
    const floors = [{ id: 'ground', name: 'Ground', level: 0 }, { id: 'first', name: 'First', level: 1 }]
    const lines = said(plan([[0, 0, 10, 5, 'ground']], floors.slice(0, 1)), plan([[0, 0, 10, 5, 'ground'], [0, 0, 12, 5, 'first']], floors))
    expect(lines[0]).toMatch(/^With the floors the plan has now, the overall size round them all .* → 12\.20 m × /)
  })

  it('leaves both plans as they were', () => {
    const before = plan([[0, 0, 10, 5]])
    const after = plan([[0, 0, 10, 6]])
    const copies = [JSON.stringify(before), JSON.stringify(after)]
    Object.freeze(before)
    Object.freeze(after)
    expect(said(before, after, { redrawn: true })).toHaveLength(1)
    expect([JSON.stringify(before), JSON.stringify(after)]).toEqual(copies)
  })

  it('reads rooms text written again', () => {
    const compiled = (depth: number): FloorPlan =>
      FloorPlanSchema.parse(compileRoomsText(`plan "A"\nwalls outside 0.3 inside 0.1 height 2.6\nroom hall "Hall" corridor 6 x 3 at 0.15,0.15\nroom bed "Bedroom" bedroom 6 x ${depth} north of hall`).plan)
    expect(said(compiled(3), compiled(4.3), { redrawn: true })[0]).toMatch(/^The outside outline moved: out 1\.30 m to the north\./)
  })
})

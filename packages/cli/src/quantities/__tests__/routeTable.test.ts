/**
 * ARE-98: routes from many rooms to many targets in one table.
 *
 * The hotel floor: twelve bedrooms, six a side of one corridor, each with its own bathroom inside
 * it, and a way out at each end of the corridor.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { withTolerances } from '@ongrid/floorplan/geometry'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { routeHead, routeShaft } from '@ongrid/floorplan/rooms'
import { routeBetween } from '../measure'
import { surveyPlan } from '../survey'
import { routeArrows, routeTable, routeTableHeader, routeTableLines, routeTableRows, RouteTableRefused } from '../routeTable'

const hotel = parseFloorPlan(JSON.parse(readFileSync(join(__dirname, '../../../../floorplan/fixtures/rooms/hotel.plan.json'), 'utf8')))
const survey = surveyPlan(hotel)
const L = (m: number): string => `${m.toFixed(2)} m`
const bedrooms = hotel.rooms.filter((r) => r.use === 'bedroom').map((r) => r.id)
const baths = hotel.rooms.filter((r) => r.use === 'bathroom').map((r) => r.id)

describe('a table of routes (ARE-98)', () => {
  it('walks every start to its nearest way out, each row the single route', () => {
    const table = routeTable(survey, { from: { use: 'bedroom' }, to: { outside: true }, nearest: false })
    expect(table.rows).toHaveLength(12)
    expect(new Set(table.rows.map((r) => r.from))).toEqual(new Set(bedrooms))
    for (const row of table.rows) {
      const single = routeBetween(survey, row.from, 'outside')!
      expect(row.length).toBeCloseTo(single.length!, 9)
      expect(row.via.at(-1)!.via).toBe(single.exit)
      expect(row.narrowest).toEqual(single.narrowestPassage)
    }
    // The longest walk first.
    for (let i = 1; i < table.rows.length; i++) expect(table.rows[i - 1]!.length!).toBeGreaterThanOrEqual(table.rows[i]!.length! - 1e-9)
    expect(table.nearest).toBe(true)
  })

  it('every start against every target, or its nearest one only', () => {
    const every = routeTable(survey, { from: { rooms: bedrooms.slice(0, 3) }, to: { use: 'bathroom' }, nearest: false })
    expect(every.rows).toHaveLength(3 * 12)
    expect(every.walked).toBe(36)
    const nearest = routeTable(survey, { from: { rooms: bedrooms.slice(0, 3) }, to: { use: 'bathroom' }, nearest: true })
    expect(nearest.rows).toHaveLength(3)
    for (const row of nearest.rows) {
      expect(baths).toContain(row.to)
      const others = every.rows.filter((r) => r.from === row.from && r.length !== null)
      expect(row.length!).toBeCloseTo(Math.min(...others.map((r) => r.length!)), 9)
    }
  })

  it('gives each route its points, from its start point to its end point', () => {
    const table = routeTable(survey, { from: { rooms: [bedrooms[0]!] }, to: { outside: true }, nearest: true })
    const row = table.rows[0]!
    const single = routeBetween(survey, row.from, 'outside')!
    expect(row.points[0]).toEqual(single.startPoint!.point)
    expect(row.points.at(-1)).toEqual(single.endPoint!.point)
    expect(row.points.length).toBeGreaterThanOrEqual(3)
  })

  it('sets the person\'s figure against each row, and says it is theirs', () => {
    const lengths = routeTable(survey, { from: { use: 'bedroom' }, to: { outside: true }, nearest: true }).rows.map((r) => r.length!)
    const figure = (Math.min(...lengths) + Math.max(...lengths)) / 2
    const table = routeTable(survey, { from: { use: 'bedroom' }, to: { outside: true }, nearest: true, atMost: figure })
    expect(table.over).toBe(lengths.filter((l) => l > figure).length)
    expect(table.over).toBeGreaterThan(0)
    const text = routeTableLines(survey, table, L).join('\n')
    expect(text).toContain(`Your figure, at most ${L(figure)} walked: ${table.over} of 12 routes measured are over it`)
    expect(text).toContain('Over your figure.')
    expect(text).toContain('Within your figure.')
  })

  it('writes the table as CSV rows', () => {
    const table = routeTable(survey, { from: { rooms: bedrooms.slice(0, 2) }, to: { outside: true }, nearest: true })
    expect(routeTableHeader('m')).toEqual(['from id', 'from', 'to id', 'to', 'length m', 'narrowest', 'narrowest m', 'via', 'floors', 'your figure'])
    const rows = routeTableRows(survey, table, (m) => [...m])
    expect(rows).toHaveLength(2)
    expect(rows[0]![2]).toBe('outside')
    expect(rows[0]![4]).toBeCloseTo(table.rows[0]!.length!, 3)
    expect(rows[0]![8]).toBe('l3')
  })

  it('refuses a use with no room, a room not in the plan, and too many routes', () => {
    expect(() => routeTable(survey, { from: { use: 'kitchen' }, to: { outside: true }, nearest: true })).toThrow(RouteTableRefused)
    expect(() => routeTable(survey, { from: { rooms: ['nowhere'] }, to: { outside: true }, nearest: true })).toThrow(/no room "nowhere"/)
    expect(() => withTolerances({ routeTableMost: 20 }, () => routeTable(survey, { from: { use: 'bedroom' }, to: { use: 'bathroom' }, nearest: true }))).toThrow(/144 routes, more than the 20/)
  })

  it('draws each route on a copy of the plan as a drawn route with its length', () => {
    const table = routeTable(survey, { from: { rooms: bedrooms.slice(0, 2) }, to: { outside: true }, nearest: true })
    const drawn = routeArrows(hotel, table, 'l3', L)
    expect(drawn.drawn).toBe(2)
    const lines = drawn.plan.sketch!.filter((s) => s.category === 'walk')
    expect(lines).toHaveLength(2)
    for (const line of lines) {
      const shaft = routeShaft(line)!
      expect(shaft).not.toBeNull()
      expect(routeHead(shaft)).not.toBeNull()
    }
    expect(drawn.plan.annotations!.filter((a) => a.kind === 'tag').map((a) => a.text)).toEqual(table.rows.map((r) => L(r.length!)))
    // The plan given is not changed.
    expect(hotel.sketch ?? []).toHaveLength(0)
  })
})

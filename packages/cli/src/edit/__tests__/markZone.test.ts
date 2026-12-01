/**
 * CMD-75: zones marked inside one open hall by an outline or a strip along a side, with no wall
 * drawn: each is a zone of the hall as every reader reads one, the size asked for, its seats
 * counted in it, and the hall's area and the plan's net as they were.
 */
import { describe, expect, it } from 'vitest'
import { roomZones, indexPlan, validatePlan } from '@ongrid/floorplan/geometry'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planAreas } from '../../quantities/areas'
import { planSeating } from '../../quantities/seats'
import { surveyPlan } from '../../quantities/survey'
import { planAfter } from '../after'
import type { Patch } from '../edits'
import { markZone, removeZone, type ZoneRequest } from '../zones'
import { EditRefused } from '../refused'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, height: 3.5, kind: 'exterior' })
const chair = (id: string, x: number, y: number) => ({ id, kind: 'chair', at: [x, y], size: [0.5, 0.5], height: 0.9 })

/** A 30 × 19 m lounge (29.7 × 18.7 m inside, 555.39 m²) with a bar's stools in its middle and a table with four chairs by its south wall. */
function lounge(): FloorPlan {
  return parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [wall('s', [0, 0], [30, 0]), wall('e', [30, 0], [30, 19]), wall('n', [30, 19], [0, 19]), wall('w', [0, 19], [0, 0])],
    rooms: [{ id: 'lounge', name: 'Lounge', use: 'living', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [{ id: 'door', wall: 's', type: 'door', offset: 14, width: 1.8, height: 2.1 }],
    items: [
      { id: 'stool-1', kind: 'stool', at: [11, 9], size: [0.4, 0.4], height: 0.75 },
      { id: 'stool-2', kind: 'stool', at: [12, 9], size: [0.4, 0.4], height: 0.75 },
      { id: 'stool-3', kind: 'stool', at: [13, 9], size: [0.4, 0.4], height: 0.75 },
      { id: 't1', kind: 'table', at: [5, 2], size: [1.2, 0.8], height: 0.75 },
      chair('t1-n', 5, 2.7), chair('t1-s', 5, 1.3), chair('t1-e', 5.9, 2), chair('t1-w', 4.1, 2),
    ],
  })
}

const BAR: ZoneRequest = { name: 'Bar', use: 'dining', place: { outline: [[10, 8], [16, 8], [16, 12], [10, 12]] } }

function mark(plan: FloorPlan, request: ZoneRequest, room = 'lounge'): { plan: FloorPlan; patch: Patch } {
  const patch = markZone(surveyPlan(plan), room, request)
  return { plan: planAfter(plan, patch), patch }
}

const zoneArea = (plan: FloorPlan, id: string): number | null => planAreas(surveyPlan(plan)).floors[0]!.rooms.find((r) => r.id === id)?.net ?? null
const issues = (plan: FloorPlan): string[] => validatePlan(plan).issues.map((i) => `${i.code} ${i.id}`).sort()

describe('a zone marked in an open room (CMD-75)', () => {
  it('marks a bar by its outline in the middle of the lounge, with the seats standing in it', () => {
    const before = lounge()
    const { plan, patch } = mark(before, BAR)
    expect(roomZones(indexPlan(plan)).zoneOf.get('bar')).toBe('lounge')
    expect(zoneArea(plan, 'bar')).toBeCloseTo(24, 2)
    // The hall is measured as before, and the zone is in no total.
    const [was, now] = [planAreas(surveyPlan(before)), planAreas(surveyPlan(plan))]
    expect(now.net).toBeCloseTo(was.net, 6)
    expect(zoneArea(plan, 'lounge')).toBeCloseTo(555.39, 2)
    expect(planSeating(surveyPlan(plan)).zones.get('bar')).toMatchObject({ seats: 3, desks: 0 })
    expect(issues(plan)).toEqual(issues(before))
    expect(patch.said[0]).toBe('Marked the zone "Bar" ("bar", dining) in "Lounge", by the outline given: 24.00 m², 4.3% of the room.')
    expect(patch.said[2]).toBe('In it: 3 items, 3 seats, 0 desks and 0 covers.')
    expect(patch.extra?.['zone']).toMatchObject({ id: 'bar', room: 'lounge', area: 24, seats: 3, lines: ['bar-line', 'bar-line-2', 'bar-line-3', 'bar-line-4'] })
    expect(patch.guessed).toEqual(['The zone\'s id is "bar", made from its name; pass zone for another.'])
  })

  it('marks a strip by its share along the north side and one by its depth along the south, listing the walls they run along', () => {
    const first = mark(lounge(), { name: 'Window seats', place: { side: 'north', share: 0.25 } })
    expect(zoneArea(first.plan, 'window-seats')).toBeCloseTo(555.39 / 4, 2)
    const window = first.plan.rooms.find((r) => r.id === 'window-seats')!
    expect(window).toMatchObject({ partOf: 'lounge' })
    expect([...window.boundary].sort()).toEqual(['e', 'n', 'w', 'window-seats-line'])
    const second = mark(first.plan, { id: 'dining', name: 'Dining', use: 'dining', place: { side: 'south', depth: 4 } })
    expect(zoneArea(second.plan, 'dining')).toBeCloseTo(29.7 * 4, 2)
    expect(planSeating(surveyPlan(second.plan)).zones.get('dining')).toMatchObject({ seats: 4, covers: 4 })
    expect(second.patch.said[0]).toContain('4.00 m deep from its south side: 118.80 m²')
    expect(roomZones(indexPlan(second.plan)).zones.get('lounge')).toEqual(['window-seats', 'dining'])
    expect(issues(second.plan)).toEqual(issues(lounge()))
  })

  it('marks a zone in a corner by an outline that runs along two of the room\'s walls', () => {
    const { plan } = mark(lounge(), { id: 'work', name: 'Work', use: 'office', place: { outline: [[0.15, 10], [6, 10], [6, 18.85], [0.15, 18.85]] } })
    const work = plan.rooms.find((r) => r.id === 'work')!
    expect([...work.boundary].sort()).toEqual(['n', 'w', 'work-line', 'work-line-2'])
    expect(zoneArea(plan, 'work')).toBeCloseTo(5.85 * 8.85, 2)
    // The lines run on to the walls' centre lines, as a merge's and a split's do.
    const line = plan.walls.find((w) => w.id === 'work-line')!
    expect([line.start, line.end]).toEqual([[0, 10], [6, 10]])
  })

  it('draws a zone anew by its id, and takes one out with its own lines', () => {
    const { plan } = mark(lounge(), BAR)
    const again = mark(plan, { id: 'bar', place: { outline: [[10, 8], [18, 8], [18, 12], [10, 12]] } })
    expect(zoneArea(again.plan, 'bar')).toBeCloseTo(32, 2)
    expect(again.patch.said[0]).toMatch(/^Drew anew the zone "Bar" \("bar", dining\)/)
    expect(again.plan.walls.filter((w) => w.virtual === true)).toHaveLength(4)
    const gone = planAfter(again.plan, removeZone(surveyPlan(again.plan), 'lounge', 'bar'))
    expect(gone.rooms.map((r) => r.id)).toEqual(['lounge'])
    expect(gone.walls.map((w) => w.id)).toEqual(lounge().walls.map((w) => w.id))
  })

  it('refuses, writing nothing, an outline outside the room, an overlap, a zone of a zone and a share of the whole room', () => {
    const refused = (plan: FloorPlan, request: ZoneRequest, room = 'lounge'): string => {
      try {
        markZone(surveyPlan(plan), room, request)
      } catch (error) {
        expect(error).toBeInstanceOf(EditRefused)
        return (error as Error).message
      }
      throw new Error('not refused')
    }
    expect(refused(lounge(), { name: 'Terrace', place: { outline: [[25, 15], [35, 15], [35, 18], [25, 18]] } })).toBe('15.45 m² of the outline given lies outside "Lounge": a zone lies inside its room. Give corners inside the room.')
    const { plan } = mark(lounge(), BAR)
    expect(refused(plan, { name: 'Lounge bar', place: { outline: [[14, 10], [20, 10], [20, 14], [14, 14]] } })).toBe('The zone would share 4.00 m² of floor with "Bar" ("bar"), another zone of "Lounge". Give it an outline clear of that zone, or mark that zone anew.')
    expect(refused(plan, { name: 'Till', place: { outline: [[11, 9], [12, 9], [12, 10]] } }, 'bar')).toMatch(/^"Bar" is a zone of "lounge" itself/)
    expect(refused(plan, { name: 'All', place: { side: 'west', share: 1 } })).toMatch(/^share is the part of the room's floor/)
    expect(refused(plan, { name: 'All', place: { side: 'west', depth: 40 } })).toBe('"Lounge" runs 29.70 m from its west side: a zone 40.00 m deep would take all of it. Give a smaller depth.')
    expect(refused(plan, { id: 'lounge', name: 'X', place: { side: 'west', depth: 2 } })).toBe('"lounge" is a room of the plan; give the zone an id of its own.')
    expect(refused(plan, { place: { side: 'west', depth: 2 } })).toBe('A new zone needs a name.')
  })
})

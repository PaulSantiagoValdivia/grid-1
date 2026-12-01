/**
 * WRT-90: the rest of the ground round a building in rooms text: parking with its bays, lawn,
 * a road with its width, a hedge, a lighting point and the rest, the garden's everyday words for
 * them, `fence` and `garden` lines with no `site` in front, and a word Grid does not know kept as
 * other with its label. A 9 × 10 m house, its outside faces from 0,0 to 9,10.
 */
import { describe, expect, it } from 'vitest'
import { SiteThingSchema, safeParseFloorPlan } from '../../types/floorplan'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'

const HOUSE = ['walls outside 0.3 inside 0.1 height 2.7', 'room living "Living" living 8.4 x 9.4 at 0.3,0.3', 'door front in living south, centred, 0.9 wide, opens in']
const write = (...lines: string[]): ReturnType<typeof compileRoomsText> => compileRoomsText([...HOUSE, ...lines].join('\n'))

describe('more kinds of site thing in rooms text', () => {
  it('writes parking with its bays, a road with its width, a hedge, lawn and a lighting point', () => {
    const result = write(
      'plot 30 x 40 at -10,-20',
      'site parking cp 10,-18 18,-18 18,-10 10,-10 bays 8 "Visitors"',
      'site road r1 -10,-15 20,-15 width 5.5',
      'site hedge 9.5,0 9.5,10',
      'site lawn 0,11 9,11 9,18 0,18',
      'site light l1 at 4,-2',
      'site assembly-point at -8,15',
    )
    expect(result.problems).toEqual([])
    const things = result.plan!.site!.things!
    expect(things.map((t) => [t.id, t.kind])).toEqual([['cp', 'parking'], ['r1', 'road'], ['hedge-1', 'hedge'], ['lawn-1', 'lawn'], ['l1', 'light'], ['assembly-point-1', 'assembly-point']])
    expect(things[0]).toMatchObject({ bays: 8, label: 'Visitors' })
    expect(things[1]!.width).toBe(5.5)
    expect(safeParseFloorPlan(result.plan)).not.toBeNull()
  })

  it('reads the garden\'s words as kinds, keeping the word as the label, and fence and garden lines with no site', () => {
    const result = write('site patio 0,-3 9,-3 9,-0.5 0,-0.5', 'site drive 10,0 13,0 13,10 10,10', 'fence -1,-1 -1,12 10,12', 'garden 0,12.5 9,12.5 9,20 0,20', 'site bed 0,10.5 3,10.5 3,12 0,12', 'site jetty 20,0 22,0 22,8 20,8')
    expect(result.problems).toEqual([])
    expect(result.plan!.site!.things!.map((t) => [t.kind, t.label ?? null])).toEqual([
      ['paving', 'patio'],
      ['paving', 'drive'],
      ['fence', null],
      ['lawn', 'garden'],
      ['planting', 'bed'],
      ['deck', 'jetty'],
    ])
  })

  it('keeps a word Grid does not know as other, with the word as its label, and says so', () => {
    const result = write('site beach 20,-20 40,-20 40,-5 20,-5')
    expect(result.problems).toEqual([])
    expect(result.plan!.site!.things).toEqual([{ id: 'other-1', kind: 'other', label: 'beach', points: [[20, -20], [40, -20], [40, -5], [20, -5]] }])
    expect(result.warnings.find((w) => w.code === 'rooms/site-thing-other')?.message).toContain("'beach' is not a kind of site thing Grid knows")
  })

  it('reads a thing of a kind it does not know in a plan file as other, never dropping it', () => {
    expect(SiteThingSchema.parse({ id: 'b', kind: 'beach', points: [[0, 0], [1, 0], [1, 1]] })).toEqual({ id: 'b', kind: 'other', label: 'beach', points: [[0, 0], [1, 0], [1, 1]] })
    expect(SiteThingSchema.parse({ id: 'b', kind: 'sandpit', label: 'Sand', at: [1, 1] })).toMatchObject({ kind: 'other', label: 'Sand' })
    expect(SiteThingSchema.safeParse({ id: 'b', kind: 'lawn', points: [[0, 0], [1, 0], [1, 1]], bays: 3 }).success).toBe(false)
  })

  it('refuses a car park\'s bays that are not a whole number', () => {
    expect(write('site parking 10,-18 18,-18 18,-10 bays 2.5').problems[0]!.message).toContain("a car park's bays are a whole number")
  })

  it('writes every new kind back as its line and reads it again to the same site', () => {
    const result = write('site parking cp 10,-18 18,-18 18,-10 10,-10 bays 8', 'site road 0,-15 20,-15 width 5.5', 'site kerb 0,-12 20,-12', 'site steps 3,-1 5,-1 5,-0.3 3,-0.3', 'site beach 20,-20 40,-20 40,-5', 'site lamp at 4,-2')
    expect(result.problems).toEqual([])
    const plan = safeParseFloorPlan(result.plan)!
    const back = readRoomsText(plan)
    expect(back.text).toContain('site parking cp 10,-18 18,-18 18,-10 10,-10 bays 8')
    expect(back.text).toContain('site other other-1 20,-20 40,-20 40,-5 "beach"')
    const again = compileRoomsText(back.text)
    expect(again.problems).toEqual([])
    expect(again.plan!.site).toEqual(plan.site)
  })

  it('writes a lane\'s direction and vehicle length back, and reads them again (ARE-89)', () => {
    const result = write('site lane l1 0,-15 20,-15 width 3 direction one-way vehicle 16.5')
    expect(result.problems).toEqual([])
    const plan = safeParseFloorPlan(result.plan)!
    expect(plan.site!.things![0]).toMatchObject({ kind: 'lane', direction: 'one-way', vehicle: 16.5 })
    const back = readRoomsText(plan)
    expect(back.text).toContain('site lane l1 0,-15 20,-15 width 3 direction one-way vehicle 16.5')
    expect(compileRoomsText(back.text).plan!.site).toEqual(plan.site)
  })
})

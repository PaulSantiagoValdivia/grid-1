/** CNT-68: shelf metres counted from the items that state their shelves, per run, room, zone, floor and plan. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { METRES } from '@ongrid/floorplan/types/units'
import { surveyPlan } from '../survey'
import { planShelving, shelvingAnswer } from '../shelving'
import { seatingPlan } from './seatingPlan'

const run = (id: string, x: number, y: number, length: number, shelving?: { shelves: number; sides?: 1 | 2 }, kind = 'shelving') => ({ id, kind, at: [x, y], size: [length, 0.6], height: 2, ...(shelving === undefined ? {} : { shelving }) })

/** Team A (0 to 3) holds a double-sided stack and a wall run; team B a single run; the cafe a bookcase as storage; one run states no shelves. */
const ITEMS = [
  run('a-stack', 1.5, 3, 2.5, { shelves: 6, sides: 2 }),
  run('a-wall', 1.5, 0.5, 2, { shelves: 5 }),
  run('b-run', 4.5, 3, 2, { shelves: 4, sides: 1 }),
  run('cafe-case', 8, 5.5, 1.2, { shelves: 5 }, 'storage'),
  run('bare', 8, 2, 1.8),
]
const survey = (items: unknown[] = ITEMS) => surveyPlan(parseFloorPlan(seatingPlan(items)))

describe('CNT-68: the plan\'s shelf metres', () => {
  const counted = planShelving(survey())

  it('counts each run as its length times its shelves times its sides', () => {
    const metres = Object.fromEntries(counted.rows.map((row) => [row.id, row.metres]))
    expect(metres).toEqual({ 'a-stack': 30, 'a-wall': 10, 'b-run': 8, 'cafe-case': 6 })
    expect(counted.rows.find((row) => row.id === 'a-wall')).toMatchObject({ sides: 1, sidesStated: false })
  })

  it('totals the plan, each floor, each room with its zones\' runs and each zone with its own', () => {
    expect(counted.plan).toEqual({ metres: 54, runs: 4 })
    expect(counted.floors.get('ground')).toEqual(counted.plan)
    expect(counted.rooms.get('open')).toMatchObject({ metres: 48, runs: 3 })
    expect(counted.rooms.get('cafe')).toMatchObject({ metres: 6, runs: 1 })
    expect(counted.zones.get('team-a')).toMatchObject({ metres: 40, runs: 2 })
    expect(counted.zones.get('team-b')).toMatchObject({ metres: 8, runs: 1 })
    expect(counted.rooms.has('team-a')).toBe(false)
    expect(counted.outside).toBe(0)
  })

  it('names a run of shelving that states no shelves, and counts it as no run', () => {
    expect(counted.unstated).toEqual(['bare'])
    expect(counted.rows.some((row) => row.id === 'bare')).toBe(false)
  })

  it('counts a run in no room on the floor and in the plan only', () => {
    const out = planShelving(survey([...ITEMS, run('yard', 20, 20, 3, { shelves: 2 })]))
    expect(out.outside).toBe(1)
    expect(out.plan).toEqual({ metres: 60, runs: 5 })
    expect(out.rooms.get('open')).toMatchObject({ metres: 48 })
  })

  it('counts nothing in a plan with no items', () => {
    expect(planShelving(survey([]))).toMatchObject({ rows: [], plan: { metres: 0, runs: 0 }, unstated: [] })
  })
})

describe('CNT-68: the answer of grid_measure what=shelving', () => {
  it('words the plan, each room and its zones, and the run that states no shelves', () => {
    const { lines, data } = shelvingAnswer(survey(), METRES)
    expect(lines[0]).toBe('In the plan: 54.00 m of shelf on 4 runs.')
    expect(lines).toContain('  "Open office": 48.00 m on 3 runs; its zones "Team A" 40.00 m; "Team B" 8.00 m.')
    expect(lines).toContain('  "Cafe": 6.00 m on 1 run.')
    expect(lines.at(-1)).toMatch(/^Not counted, as they state no shelves: "bare"\./)
    expect(data['plan']).toEqual({ metres: 54, runs: 4 })
  })

  it('gives one zone with its runs', () => {
    const { lines } = shelvingAnswer(survey(), METRES, 'team-a')
    expect(lines[0]).toBe('"Team A" (a zone): 40.00 m of shelf on 2 runs.')
    expect(lines).toContain('  "a-stack": 2.50 m long, 6 shelves high, both sides: 30.00 m.')
    expect(lines).toContain('  "a-wall": 2.00 m long, 5 shelves high, one side, as no sides are stated: 10.00 m.')
  })

  it('says so when no item states its shelves', () => {
    expect(shelvingAnswer(survey([]), METRES).lines).toEqual(['In the plan: no shelf metres, as no item states its shelves.'])
  })
})

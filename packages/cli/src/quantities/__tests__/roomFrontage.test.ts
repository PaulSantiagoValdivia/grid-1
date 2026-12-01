/**
 * ARE-111: each room's frontage onto another room or the outside, from the outline's sides.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { roomSchedule, roomScheduleCsv } from '../schedule'
import { surveyPlan } from '../survey'

function plan(text: string): FloorPlan {
  const out = compileRoomsText(text)
  expect(out.problems).toEqual([])
  return parseFloorPlan(out.plan)
}

const frontages = (text: string): Record<string, Record<string, number>> => {
  const schedule = roomSchedule(surveyPlan(plan(text)), { frontage: true })
  return Object.fromEntries(schedule.rows.map((r) => [r.id, Object.fromEntries((r.frontage ?? []).map((f) => [f.to ?? 'outside', Math.round(f.length * 1000) / 1000]))]))
}

describe('a room schedule with frontage', () => {
  const shops = `plan "Arcade"
walls outside 0.3 inside 0.1 height 3
room shop "Shop" retail 6 x 4 at 0,0
room store "Store" storage 3 x 4 east of shop
room mall "Mall" corridor 9.4 x 2 north of shop
`

  it('gives the length shared with each neighbour and what faces the outside', () => {
    const f = frontages(shops)
    expect(f['shop']!['store']).toBeCloseTo(4, 2)
    expect(f['shop']!['mall']).toBeCloseTo(6, 2)
    expect(f['store']!['shop']).toBeCloseTo(4, 2)
    expect(f['shop']!['outside']).toBeCloseTo(10, 2)
  })

  it('is mutual and, with the outside, adds up to the outline', () => {
    const survey = surveyPlan(plan(shops))
    const rows = roomSchedule(survey, { frontage: true }).rows
    for (const row of rows) {
      const outline = survey.byId.get(row.id)!.edges.reduce((sum, e) => sum + e.length, 0)
      expect((row.frontage ?? []).reduce((sum, f) => sum + f.length, 0)).toBeCloseTo(outline, 2)
      for (const f of row.frontage ?? []) {
        if (f.to === null) continue
        expect(rows.find((r) => r.id === f.to)!.frontage!.find((g) => g.to === row.id)!.length).toBeCloseTo(f.length, 2)
      }
    }
  })

  it('lists the longest first and names each neighbour and the outside', () => {
    const rows = roomSchedule(surveyPlan(plan(shops)), { frontage: true }).rows
    const shop = rows.find((r) => r.id === 'shop')!.frontage!
    expect(shop.map((f) => f.length)).toEqual([...shop.map((f) => f.length)].sort((a, b) => b - a))
    expect(shop.find((f) => f.to === null)!.name).toBe('outside')
    expect(shop.find((f) => f.to === 'mall')!.name).toBe('Mall')
  })

  it('leaves the rows and the CSV as they were when frontage is not asked', () => {
    const survey = surveyPlan(plan(shops))
    const plain = roomSchedule(survey)
    expect(plain.rows.every((r) => r.frontage === undefined)).toBe(true)
    expect(roomScheduleCsv(plain)).not.toContain('frontage')
    const csv = roomScheduleCsv(roomSchedule(survey, { frontage: true }))
    expect(csv.split('\n')[0]).toContain('frontage m')
    expect(csv).toMatch(/Mall 6/)
  })

  it('keeps floors apart', () => {
    const f = frontages(`plan "Two floors"
walls outside 0.3 inside 0.1 height 3
floor ground "Ground" level 0 elevation 0 height 3
room a "A" retail 5 x 4 at 0,0
floor up "Up" level 1 height 3
room b "B" office 5 x 4 at 0,0
`)
    expect(Object.keys(f['a']!)).toEqual(['outside'])
    expect(Object.keys(f['b']!)).toEqual(['outside'])
  })
})

/**
 * ARE-111: grid_schedule of=rooms with frontage gives each room's frontage in text, data and CSV.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { bench, type Bench } from './replay/harness'

let b: Bench
beforeAll(() => {
  const out = compileRoomsText(`plan "Arcade"
walls outside 0.3 inside 0.1 height 3
room shop "Shop" retail 6 x 4 at 0,0
room mall "Mall" corridor 6 x 2 north of shop
`)
  expect(out.problems).toEqual([])
  b = bench({ 'arcade.json': parseFloorPlan(out.plan) })
})
afterAll(() => b.close())

describe('grid_schedule of=rooms frontage=true', () => {
  it('writes each room\'s frontage in the text and the data', async () => {
    const reply = await b.call('grid_schedule', { plan: 'arcade.json', of: 'rooms', frontage: true })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toMatch(/frontage: .*"Mall" 6\.00 m/)
    expect(reply.text).toContain('outside')
    const rows = reply.data!['rows'] as { id: string; frontage: { to: string | null; length: number }[] }[]
    expect(rows.find((r) => r.id === 'shop')!.frontage.map((f) => f.to)).toContain('mall')
  })

  it('adds a CSV column, and no frontage unless asked', async () => {
    const csv = await b.call('grid_schedule', { plan: 'arcade.json', of: 'rooms', frontage: true, format: 'csv' })
    expect(csv.text).toMatch(/frontage m/)
    const plain = await b.call('grid_schedule', { plan: 'arcade.json', of: 'rooms' })
    expect(plain.text).not.toContain('frontage')
  })

  it('refuses frontage with another schedule', async () => {
    const reply = await b.call('grid_schedule', { plan: 'arcade.json', of: 'openings', frontage: true })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('of=rooms')
  })
})

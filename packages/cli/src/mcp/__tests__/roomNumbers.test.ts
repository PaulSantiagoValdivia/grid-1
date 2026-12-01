/**
 * CMD-77: a room is named by its id, the number the plan states for it, or its unique name,
 * wherever a tool takes a room; a word that fits none or several is refused with the rooms listed
 * as the person reads them; the schedule's CSV keeps the stated number apart from Grid's count.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { factsOffice } from '@ongrid/floorplan/test-support/facts'
import '../serveTools'
import { roomArg } from '../toolkit'
import { bench, type Bench } from './replay/harness'

let b: Bench
beforeAll(() => {
  b = bench({ 'office.json': factsOffice() })
})
afterAll(() => b.close())

const onDisk = (file: string): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(b.folder, file), 'utf8')))

function refusal(run: () => unknown): string {
  try {
    run()
  } catch (error) {
    return (error as Error).message
  }
  throw new Error('not refused')
}

describe('a room named by its number or its name (CMD-77)', () => {
  const plan = parseFloorPlan(factsOffice())

  it('resolves an id, a stated number and a unique name to the same room', () => {
    expect(roomArg(plan, 'g-office')).toBe('g-office')
    expect(roomArg(plan, 'G.02')).toBe('g-office')
    expect(roomArg(plan, ' g.02 ')).toBe('g-office')
    expect(roomArg(plan, 'Open office')).toBe('g-office')
    expect(roomArg(plan, 'open OFFICE')).toBe('g-office')
  })

  it('refuses a word that fits no room, listing numbered rooms as number, name and id', () => {
    const text = refusal(() => roomArg(plan, 'G.2'))
    expect(text).toContain('is not a room of this plan')
    expect(text).toContain('G.02 Open office (g-office)')
  })

  it('refuses a number or a name that two rooms share, listing both', () => {
    const twice = { ...plan, rooms: plan.rooms.map((r) => (r.id === 'f-studio' ? { ...r, number: 'G.02' } : r)) } as FloorPlan
    const text = refusal(() => roomArg(twice, 'G.02'))
    expect(text).toContain('fits 2 rooms')
    expect(text).toContain('G.02 Open office (g-office)')
    expect(text).toContain('G.02 Studio (f-studio)')
    const same = { ...plan, rooms: plan.rooms.map((r) => (r.id === 'f-studio' ? { ...r, name: 'Open office' } : r)) } as FloorPlan
    expect(refusal(() => roomArg(same, 'open office'))).toContain('fits 2 rooms')
  })

  it('renames a room by its number', async () => {
    const reply = await b.call('grid_rename_room', { plan: 'office.json', out: 'renamed.json', room: '1.01', name: 'Design studio' })
    expect(reply.isError, reply.text).toBe(false)
    expect(onDisk('renamed.json').rooms.find((r) => r.id === 'f-studio')!.name).toBe('Design studio')
  })

  it('measures a room by its number, and between two rooms by number', async () => {
    const one = await b.call('grid_measure', { plan: 'office.json', what: 'room', room: 'G.02' })
    expect(one.isError, one.text).toBe(false)
    const between = await b.call('grid_measure', { plan: 'office.json', what: 'between', from: 'G.01', to: 'G.03' })
    expect(between.isError, between.text).toBe(false)
  })

  it('crops a view to a room by its number', async () => {
    const reply = await b.call('grid_view', { plan: 'office.json', kind: 'plan', floor: 'first', crop: '1.02' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('f-store')
  })
})

describe('the room schedule CSV (CMD-77)', () => {
  it('keeps the stated number in number and Grid\'s count in a column of its own', async () => {
    const csv = (await b.call('grid_schedule', { plan: 'office.json', of: 'rooms', format: 'csv' })).text.trimEnd().split('\n')
    expect(csv[0]!.startsWith('number,count,room id,')).toBe(true)
    expect(csv.slice(1, 6).map((line) => line.split(',').slice(0, 3).join(','))).toEqual(['G.01,1,g-reception', 'G.02,2,g-office', 'G.03,3,g-meeting', '1.01,4,f-studio', '1.02,5,f-store'])
  })

  it('leaves a plan that states no number as it was', async () => {
    const bare = factsOffice() as { rooms: Record<string, unknown>[] }
    const plain = { ...bare, rooms: bare.rooms.map((r) => Object.fromEntries(Object.entries(r).filter(([key]) => key !== 'number'))) }
    const c = bench({ 'plain.json': plain })
    try {
      const csv = (await c.call('grid_schedule', { plan: 'plain.json', of: 'rooms', format: 'csv' })).text.trimEnd().split('\n')
      expect(csv[0]!.startsWith('number,room id,')).toBe(true)
    } finally {
      c.close()
    }
  })
})

/**
 * LVL-33: volumetric modules through the tools: a row placed and stacked with grid_place_modules,
 * counted and scheduled by type with grid_schedule of=modules, and their checks in grid_check.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modularSchool } from '@ongrid/floorplan/test-support/modules'
import { bench, type Bench, type Reply } from './replay/harness'

let b: Bench
type Rec = Record<string, unknown>
const EMPTY = { version: '1', units: 'm', floors: [{ id: 'ground', name: 'Ground', level: 0 }, { id: 'first', name: 'First', level: 1 }], walls: [], rooms: [], openings: [] }
const file = (name: string): Rec => JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Rec

async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(tool: string, args: Record<string, unknown>): Promise<string> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

beforeAll(() => {
  b = bench({ 'school.json': modularSchool(), 'empty.json': EMPTY })
})
afterAll(() => b.close())

describe('grid_schedule of=modules (LVL-33)', () => {
  it('gives the module count and the schedule by type, by floor and in all', async () => {
    const reply = await ok('grid_schedule', { plan: 'school.json', of: 'modules' })
    expect(reply.text).toContain('Modules: 9, 363.60 m² gross and')
    expect(reply.text).toContain('1. "Classroom module" ("classroom"): 8 × 3.60 m wide, 12.00 m long and 3.20 m high; walls 0.15 m, floor 0.25 m and ceiling 0.20 m thick; a 0.02 m joint; each 43.20 m² gross and 38.61 m² net, in all 345.60 m² gross and 308.88 m² net.')
    expect(reply.text).toContain('By floor: "Ground floor" 4 ("ground-c1", "ground-c2", "ground-c3", "ground-c4"); "First floor" 4')
    expect(reply.text).toContain('the joint between two modules is no area and no wall')
    const data = reply.data as { rows: Rec[]; total: Rec; floors: Rec[] }
    expect(data.rows.map((r) => [r['type'], r['count']])).toEqual([['classroom', 8], ['toilet', 1]])
    expect(data.total).toMatchObject({ count: 9 })
    expect(data.floors.map((f) => [f['floor'], f['count']])).toEqual([['ground', 5], ['first', 4]])
  })

  it('counts one floor, and writes a table', async () => {
    const first = await ok('grid_schedule', { plan: 'school.json', of: 'modules', floor: 'first' })
    expect((first.data as { total: Rec }).total).toMatchObject({ count: 4 })
    const csv = await ok('grid_schedule', { plan: 'school.json', of: 'modules', format: 'csv' })
    expect(csv.text).toMatch(/^number,type,name,width m,length m,height m,wall m,floor m,ceiling m,joint m,count,gross each m2,net each m2,gross m2,net m2,floors\n1,classroom,Classroom module,3\.6,12,3\.2,0\.15,0\.25,0\.2,0\.02,8,43\.2,38\.61,345\.6,308\.88,Ground floor 4; First floor 4\n/)
  })

  it('says a plan with no modules places none', async () => {
    const reply = await ok('grid_schedule', { plan: 'empty.json', of: 'modules' })
    expect(reply.text).toContain('The plan places no modules.')
  })
})

describe('grid_place_modules (LVL-33)', () => {
  it('places a row of a new type with its joint, stacked on two floors', async () => {
    const reply = await ok('grid_place_modules', {
      plan: 'empty.json', group: 'm', type: 'flat', count: 3, x: 0, y: 0, floors: ['ground', 'first'],
      name: 'Flat module', width: 4, length: 10, height: 3.1, wall_thickness: 0.12, floor_thickness: 0.22, ceiling_thickness: 0.18, type_joint: 0.03, out: 'row.json',
    })
    expect(reply.text).toContain('Placed 6 modules of type flat on 2 floor(s) with a 0.03 m joint, m-1 to m-6.')
    expect(reply.text).toContain('Added module type flat')
    const plan = file('row.json')
    expect(plan['moduleTypes']).toEqual([{ id: 'flat', name: 'Flat module', width: 4, length: 10, height: 3.1, wallThickness: 0.12, floorThickness: 0.22, ceilingThickness: 0.18, joint: 0.03 }])
    const modules = plan['modules'] as Rec[]
    expect(modules.map((m) => [m['id'], m['at'], m['floor']])).toEqual([
      ['m-1', [2, 5], 'ground'], ['m-2', [6.03, 5], 'ground'], ['m-3', [10.06, 5], 'ground'],
      ['m-4', [2, 5], 'first'], ['m-5', [6.03, 5], 'first'], ['m-6', [10.06, 5], 'first'],
    ])
    // The row keeps its joint: nothing to say in the check.
    const check = await ok('grid_check', { plan: 'row.json' })
    expect(check.text).not.toContain('plan/module')
    const schedule = await ok('grid_schedule', { plan: 'row.json', of: 'modules' })
    expect((schedule.data as { total: Rec }).total).toMatchObject({ count: 6 })
  })

  it('places more of a type the plan holds, end to end and turned, and a group again replaces its own', async () => {
    await ok('grid_place_modules', { plan: 'row.json', group: 'n', type: 'flat', count: 2, x: 20, y: 0, join: 'end', out: 'more.json' })
    const more = (file('more.json')['modules'] as Rec[]).filter((m) => String(m['id']).startsWith('n-'))
    expect(more.map((m) => m['at'])).toEqual([[22, 5], [22, 15.03]])
    const again = await ok('grid_place_modules', { plan: 'more.json', group: 'n', type: 'flat', count: 1, x: 40, y: 0, turn: 90, out: 'again.json' })
    expect(again.text).toContain('Placed again (replacing 2) 1 modules')
    const turned = (file('again.json')['modules'] as Rec[]).filter((m) => String(m['id']).startsWith('n-'))
    expect(turned).toEqual([{ id: 'n-1', type: 'flat', at: [35, 2], turn: 90 }])
  })

  it('refuses a row closer than its type\'s joint, and the check says one written so by hand', async () => {
    expect(await refused('grid_place_modules', { plan: 'row.json', group: 'm', type: 'flat', count: 2, x: 0, y: 0, joint: 0.01, out: 'tight.json' })).toMatch(/stands 0\.010 m from Module "m-1", closer than the 0\.030 m joint their types state/)
    const tight = { ...file('row.json'), modules: [{ id: 'a', type: 'flat', at: [2, 5] }, { id: 'b', type: 'flat', at: [6.01, 5] }] }
    b.write('tight.json', tight)
    const check = await ok('grid_check', { plan: 'tight.json', full: true })
    expect(check.text).toContain('Two modules stand closer than the joint their types state. Fix: Move one of the two modules apart by the joint')
    // A plan of modules alone is not an empty plan.
    expect(check.text).not.toContain('plan/empty')
  })

  it('refuses a new type without its sizes, sizes for a type the plan holds, and a floor the plan does not have', async () => {
    expect(await refused('grid_place_modules', { plan: 'empty.json', group: 'm', type: 'box', count: 2, x: 0, y: 0, width: 3, out: 'no.json' })).toMatch(/no module type box: give its length, height, wallThickness, floorThickness, ceilingThickness to add it/)
    expect(await refused('grid_place_modules', { plan: 'row.json', group: 'k', type: 'flat', count: 2, x: 0, y: 30, width: 3, out: 'no.json' })).toMatch(/has module type flat already/)
    expect(await refused('grid_place_modules', { plan: 'row.json', group: 'k', type: 'flat', count: 2, x: 0, y: 30, floors: ['roof'], out: 'no.json' })).toMatch(/no floor roof; its floors are ground, first/)
  })
})

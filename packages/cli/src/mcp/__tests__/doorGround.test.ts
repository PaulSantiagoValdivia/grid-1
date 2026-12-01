/**
 * ARE-93: grid_change_opening states the ground a door opens onto (`onto_ground`) and names the
 * plan's front door (`front`), so an agent can say a hillside house is entered from the street on
 * its top floor.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { edit, stairHouse } from '@ongrid/floorplan/test-support/plans'
import { bench, type Bench } from './replay/harness'

const HILLSIDE = edit(stairHouse(), (copy) => {
  copy.openings = copy.openings.filter((o) => o.id !== 'front')
})

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

const read = (folder: string, file: string): { front?: { opening: string }; openings: { id: string; ontoGround?: number }[] } =>
  JSON.parse(readFileSync(join(folder, file), 'utf8'))

describe('grid_change_opening: the ground a door opens onto and the front door (ARE-93)', () => {
  it('writes the level and the front, and the check then takes the street door as the way out', async () => {
    b = bench({ 'plan.json': HILLSIDE })
    const before = await b.call('grid_check', { plan: 'plan.json' })
    expect(before.text).toContain('balcony')
    const changed = await b.call('grid_change_opening', { plan: 'plan.json', opening: 'balcony', onto_ground: 2.95, front: true })
    expect(changed.isError, changed.text).toBe(false)
    expect(changed.text).toContain('opens onto the ground at 2.95 m')
    expect(changed.text).toContain('is now the front door')
    const written = read(b.folder, 'plan.json')
    expect(written.openings.find((o) => o.id === 'balcony')!.ontoGround).toBe(2.95)
    expect(written.front).toEqual({ opening: 'balcony' })
    const after = await b.call('grid_check', { plan: 'plan.json', full: true })
    expect(after.text).not.toMatch(/no way out|not taken as a way out/)
  })

  it('takes the front name off again, and refuses either on a window', async () => {
    b = bench({ 'plan.json': { ...HILLSIDE, front: { opening: 'balcony' } } })
    const off = await b.call('grid_change_opening', { plan: 'plan.json', opening: 'balcony', front: false })
    expect(off.isError, off.text).toBe(false)
    expect(read(b.folder, 'plan.json').front).toBeUndefined()
    const window = HILLSIDE.openings.find((o) => o.type === 'window')!
    const refused = await b.call('grid_change_opening', { plan: 'plan.json', opening: window.id, onto_ground: 0 })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('A window opens onto no ground')
  })
})

/**
 * WRT-103: grid_write_rooms takes `decimal` as the edit tools do, so rooms text typed with a
 * decimal comma is read with it; without it, the comma is refused with one line naming the fix.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

const ROOMS = ['walls outside 0,3 inside 0,1 height 2,7', 'room living "Living" living 3,20 x 2,80 at 0,0', 'room bed "Bed" bedroom 3,10 x 2,80 east of living', 'door d1 between living and bed, centred, 0,9 wide', ''].join('\n')

let b: Bench
beforeAll(() => {
  b = bench({})
})
afterAll(() => b.close())

describe('grid_write_rooms with decimal (WRT-103)', () => {
  it('reads the text with a decimal comma', async () => {
    const written = await b.call('grid_write_rooms', { plan: 'comma.json', rooms: ROOMS, decimal: 'comma' })
    expect(written.isError, written.text).toBe(false)
    const plan = JSON.parse(readFileSync(join(b.folder, 'comma.json'), 'utf8')) as { rooms: unknown[]; openings: Array<{ width: number }> }
    expect(plan.rooms).toHaveLength(2)
    expect(plan.openings[0]!.width).toBeCloseTo(0.9, 9)
  })

  it('refuses it without, naming the decimal comma and the fix', async () => {
    const refused = await b.call('grid_write_rooms', { plan: 'point.json', rooms: ROOMS })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain("'0,3' is written with a decimal comma")
    expect(refused.text).toContain('--decimal comma')
  })
})

/**
 * MSG-38: changes to a block of forty-nine floors and over a thousand rooms, each timed once the
 * plan has been read and checked, as an agent's session goes: a rename, a stretch of one floor and
 * a rename again. The card asks for under five seconds each on a quiet machine.
 *
 * As in the picture timing tests, the times are printed and the guard is generous (five times the
 * target), to catch a change that has become far slower rather than a busy machine.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { tower } from './tower'

const TARGET_MS = 5_000
const GUARD_MS = 5 * TARGET_MS

const plan = tower(7) as { floors: unknown[]; rooms: Array<{ id: string; floor: string }> }
let b: Bench
beforeAll(() => {
  b = bench({ 'plan.json': plan })
})
afterAll(() => b.close())

async function timed(tool: string, args: Record<string, unknown>): Promise<number> {
  const start = performance.now()
  const reply = await b.call(tool, args)
  const ms = performance.now() - start
  expect(reply.isError).toBe(false)
  return ms
}

describe('changes to a block of forty-nine floors (MSG-38)', () => {
  it('has forty-nine floors and over a thousand rooms', () => {
    expect(plan.floors.length).toBe(49)
    expect(plan.rooms.length).toBeGreaterThan(1000)
  })

  it('renames a room, stretches one floor and renames again, each within the guard', async () => {
    // The first call reads the plan and loads the code: not what is timed.
    await timed('grid_check', {})
    const room = plan.rooms[3]!.id
    const upper = plan.rooms[plan.rooms.length - 1]!.floor
    const rename = await timed('grid_rename_room', { room, name: 'Renamed' })
    const stretch = await timed('grid_stretch', { side: 'east', by: 0.2, floor: upper })
    const again = await timed('grid_rename_room', { room, name: 'Renamed again' })
    console.log(`MSG-38 change times, ${plan.floors.length} floors, ${plan.rooms.length} rooms: rename ${rename.toFixed(0)} ms, one-floor stretch ${stretch.toFixed(0)} ms, rename again ${again.toFixed(0)} ms (target ${TARGET_MS} ms)`)
    for (const ms of [rename, stretch, again]) expect(ms).toBeLessThan(GUARD_MS)
  }, 240_000)
})

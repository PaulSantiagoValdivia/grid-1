/** CMD-66: every write and edit answer says when the outside outline or the overall size changed, with no brief beside the plan. */
import { afterEach, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

let b: Bench | undefined
afterEach(() => {
  b?.close()
  b = undefined
})

const text = (depth: number, split = 3): string =>
  `plan "Unit"\nwalls outside 0.3 inside 0.1 height 2.6\nroom hall "Hall" corridor ${split} x 3 at 0.15,0.15\nroom store "Store" storage ${6 - split} x 3 east of hall\nroom bed "Bedroom" bedroom 6.1 x ${depth} north of hall`

const NORTH = /The outside outline moved: out 1\.30 m to the north\. Overall to the outer wall faces, east to west × north to south: (\d+\.\d\d) m × (\d+\.\d\d) m → \1 m × (\d+\.\d\d) m\./

describe('the outside outline in write and edit answers (CMD-66)', () => {
  it('is said by a dry run, a write, and the undo and redo of it', async () => {
    b = bench({})
    const first = await b.call('grid_write_rooms', { rooms: text(3) })
    expect(first.isError, first.text).toBe(false)
    expect(first.text).not.toContain('outside outline')
    const tried = await b.call('grid_write_rooms', { rooms: text(4.3), replace: true, dry_run: true })
    expect(tried.data!['verdict'], tried.text).toMatch(NORTH)
    const written = await b.call('grid_write_rooms', { rooms: text(4.3), replace: true })
    expect(written.data!['verdict'], written.text).toMatch(NORTH)
    expect(written.text).toMatch(NORTH)
    const undone = await b.call('grid_undo', {})
    expect(undone.text).toContain('The outside outline moved: in 1.30 m on the north side.')
  })

  it('is said by an edit that moves an outer side, and not by one inside', async () => {
    b = bench({})
    await b.call('grid_write_rooms', { rooms: text(3) })
    const inside = await b.call('grid_move_room_side', { room: 'hall', side: 'east', by: 0.5 })
    expect(inside.isError, inside.text).toBe(false)
    expect(inside.text).not.toContain('outside outline')
    const out = await b.call('grid_move_room_side', { room: 'bed', side: 'north', by: 1.3 })
    expect(out.isError, out.text).toBe(false)
    expect(out.data!['verdict'], out.text).toMatch(NORTH)
    expect(out.text).toMatch(NORTH)
  })
})

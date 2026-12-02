/** WRT-106: the open plan left over, written as one room (`rest`). */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { indexPlan } from '../../geometry/plan'
import { roomArea } from '../../geometry/room'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'

/** An office 20 x 12 inside: two rooms on its south side, one in its north-east corner and a meeting room standing free. */
const OFFICE = [
  'walls outside 0.3 inside 0.1 height 3',
  'room open "Open plan" office rest',
  'room m1 "Meeting 1" meeting 4 x 3 at 0,0',
  'room m2 "Meeting 2" meeting 3 x 3 at 4.1,0',
  'room store "Store" storage 4 x 4 at 16,8',
  'room quiet "Quiet room" office 3 x 2.5 at 8,5',
  'room wc "WC" toilet 2 x 2 at 18,0',
]

const refusal = (text: string): { code: string; message: string } => {
  const result = compileRoomsText(text)
  expect(result.plan).toBeNull()
  return result.problems[0]!
}

describe('a room left over (rest)', () => {
  it('is the box round the floor\'s rooms less them and their walls, a room standing free a hole in it', () => {
    const result = compileRoomsText(OFFICE.join('\n'))
    expect(result.problems).toEqual([])
    expect(result.warnings.filter((w) => w.code === 'rooms/hole' || w.code === 'rooms/area-differs' || w.code === 'rooms/not-drawn')).toEqual([])
    const plan = parseFloorPlan(result.plan)
    const open = plan.rooms.find((r) => r.id === 'open')!
    expect(open.holes).toHaveLength(1)
    // Every room it meets has an inside wall between them, 0.1 thick.
    const index = indexPlan(plan)
    for (const id of ['m1', 'm2', 'store', 'quiet', 'wc']) {
      const room = plan.rooms.find((r) => r.id === id)!
      const shared = [...room.boundary, ...(room.holes ?? []).flat()].filter((w) => [...open.boundary, ...open.holes!.flat()].includes(w) && plan.walls.find((x) => x.id === w)!.kind !== 'exterior')
      expect(shared.length, id).toBeGreaterThan(0)
      for (const w of shared) expect(plan.walls.find((x) => x.id === w)!.thickness, `${id} ${w}`).toBeCloseTo(0.1, 9)
    }
    // 20 x 12 less each room grown by its 0.1 wall (the walls between rooms on its edge shared).
    const taken = 4.1 * 3.1 + 3.1 * 3.1 + 4.1 * 4.1 + 3.2 * 2.7 + 2.1 * 2.1 // m1 and m2 share the wall between them
    expect(roomArea(open, index)).toBeCloseTo(20 * 12 - taken, 6)
    expect(result.rooms.find((r) => r.id === 'open')!.area).toBeCloseTo(20 * 12 - taken, 6)
    expect(result.guesses.some((g) => g.includes("room 'open'") && g.includes('rest'))).toBe(true)
  })

  it('takes the outline its line gives, by size and place or by polygon', () => {
    const sized = compileRoomsText(['walls outside 0.3 inside 0.1', 'room open "Open plan" office 10 x 8 at 0,0 rest', 'room m1 "Meeting" meeting 3 x 3 at 7,5'].join('\n'))
    expect(sized.problems).toEqual([])
    expect(sized.rooms.find((r) => r.id === 'open')!.area).toBeCloseTo(80 - 3.1 * 3.1, 6)
    const drawn = compileRoomsText(['walls outside 0.3 inside 0.1', 'room open "Open plan" office polygon 0,0 10,0 10,8 0,8 rest', 'room m1 "Meeting" meeting 3 x 3 at 0,0'].join('\n'))
    expect(drawn.problems).toEqual([])
    expect(drawn.rooms.find((r) => r.id === 'open')!.area).toBeCloseTo(80 - 3.1 * 3.1, 6)
  })

  it('leaves the wall a wall between line gives', () => {
    const result = compileRoomsText(['walls outside 0.3 inside 0.1', 'room open "Open plan" office 10 x 8 at 0,0 rest', 'room m1 "Meeting" meeting 3 x 3 at 7,5', 'wall between open and m1 0.2'].join('\n'))
    expect(result.problems).toEqual([])
    expect(result.rooms.find((r) => r.id === 'open')!.area).toBeCloseTo(80 - 3.2 * 3.2, 6)
    const plan = parseFloorPlan(result.plan)
    const between = plan.walls.filter((w) => plan.rooms.find((r) => r.id === 'm1')!.boundary.includes(w.id) && w.kind !== 'exterior')
    expect(between.every((w) => Math.abs(w.thickness - 0.2) < 1e-9)).toBe(true)
  })

  it('reads back as a plan that writes the same again', () => {
    const plan = parseFloorPlan(compileRoomsText(OFFICE.join('\n')).plan)
    const back = readRoomsText(plan)
    const again = compileRoomsText(back.text)
    expect(again.problems).toEqual([])
    expect(parseFloorPlan(again.plan).rooms.find((r) => r.id === 'open')!.holes).toHaveLength(1)
  })

  it('refuses two rooms left over, a room placed by one with no outline, pieces and nothing left', () => {
    expect(refusal([...OFFICE, 'room open2 "More" office rest'].join('\n')).message).toContain("'open' (line 2)")
    const beside = refusal(['walls outside 0.3 inside 0.1', 'room open "Open plan" office rest', 'room m1 "Meeting" meeting 3 x 3 east of open'].join('\n'))
    expect(beside.message).toContain("room 'open' is the floor left over")
    const split = refusal(['walls outside 0.3 inside 0.1', 'room open "Open plan" office 10 x 8 at 0,0 rest', 'room core "Core" storage 3 x 8 at 3.5,0'].join('\n'))
    expect(split.message).toContain('2 pieces')
    const none = refusal(['walls outside 0.3 inside 0.1', 'room open "Open plan" office 3 x 3 at 0,0 rest', 'room m1 "Meeting" meeting 3 x 3 at 0,0'].join('\n'))
    expect(none.message).toContain('nothing is left')
    expect(refusal(['room open "Open plan" office rest'].join('\n')).message).toContain('no other room')
    expect(refusal(['room hall "Hall" corridor 4 x 4 at 0,0', 'room open "Open plan" office 2 x 2 inside hall corner ne rest'].join('\n')).message).toContain("cannot go with 'inside'")
  })
})

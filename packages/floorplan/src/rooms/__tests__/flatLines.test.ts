/** WRT-105: rooms written one by one grouped into a flat by a flat line. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { compileRoomsText } from '../compile'
import { flatOfLine } from '../flatLines'

const ROOMS = [
  'walls outside 0.3 separating 0.24 inside 0.1 height 2.7',
  'room living-a1 "Living" living 5 x 4 at 0,0',
  'room bed-a1 "Bedroom" bedroom 3 x 4 east of living-a1',
  'wall between bed-a1 and living-a2 0.24',
  'room living-a2 "Living" living 5 x 4 east of bed-a1',
  'room bed-a2 "Bedroom" bedroom 3 x 4 east of living-a2',
]

const refusal = (text: string): { code: string; message: string } => {
  const result = compileRoomsText(text)
  expect(result.plan).toBeNull()
  return result.problems[0]!
}

describe('a flat line', () => {
  it('groups rooms written one by one into a flat, its name kept, and parts it from the next flat by a separating wall', () => {
    const result = compileRoomsText([...ROOMS, 'flat A1 "Flat A1" rooms living-a1 bed-a1', 'flat A2 rooms living-a2, bed-a2'].join('\n'))
    expect(result.problems).toEqual([])
    const plan = parseFloorPlan(result.plan)
    expect(plan.flats).toEqual([
      { id: 'A1', name: 'Flat A1', rooms: ['living-a1', 'bed-a1'] },
      { id: 'A2', rooms: ['living-a2', 'bed-a2'] },
    ])
    expect(plan.flatTypes).toBeUndefined()
    const party = plan.walls.filter((w) => w.kind === 'separating')
    expect(party).toHaveLength(1)
    expect(party[0]!.thickness).toBe(0.24)
    expect(result.warnings.filter((w) => w.code === 'rooms/separating-thickness')).toEqual([])
  })

  it('refuses an unknown room with the nearest, a room in two flats and a flat id taken', () => {
    const unknown = refusal([...ROOMS, 'flat A1 rooms living-a1 bed-a1x'].join('\n'))
    expect(unknown.code).toBe('rooms/unknown-room')
    expect(unknown.message).toContain("Did you mean 'bed-a1'")
    expect(refusal([...ROOMS, 'flat A1 rooms living-a1', 'flat A2 rooms living-a1'].join('\n')).message).toContain("already in flat 'A1'")
    expect(refusal([...ROOMS, 'flat A1 rooms living-a1', 'flat A1 rooms bed-a1'].join('\n')).code).toBe('rooms/duplicate-id')
  })

  it('refuses a flat on a room line, a line meant as one, and a flat line with no rooms, with the form and the tool', () => {
    const onRoom = refusal('room a "A" living 4 x 4 at 0,0 flat A1\n').message
    expect(onRoom).toContain('flat <id> ["<name>"] rooms <room>')
    expect(onRoom).toContain('grid_group_flat')
    expect(refusal('room a "A" living 4 x 4 at 0,0\napartment A1 a\n').message).toContain('flat <id> ["<name>"] rooms <room>')
    expect(refusal('room a "A" living 4 x 4 at 0,0\nflat A1 a\n').message).toContain("'a' is not understood on a flat line")
  })

  it('is read the same by the tool', () => {
    expect(flatOfLine('flat A1 "Flat A1" rooms living-a1 bed-a1')).toEqual({ id: 'A1', name: 'Flat A1', rooms: ['living-a1', 'bed-a1'] })
    expect(() => flatOfLine('taped a north 3')).toThrow(/flat line is written/)
  })
})

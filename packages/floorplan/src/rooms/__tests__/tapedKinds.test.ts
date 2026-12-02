/**
 * WRT-107: readings taped on site of every kind: a height, an angle at a corner, a side along its
 * wall's outside face, an overall across two faces of one room or two, each kept with its unit,
 * set against the drawing and given back by the read-back.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText, readRoomsText } from '../index'
import { tapedOfLine } from '../taped'
import { parseFloorPlan, safeParseFloorPlan, TapedSchema, type FloorPlan } from '../../types/floorplan'
import { tapedLengths, tapedWhatText, tapedFiguresText } from '../../geometry/taped'
import { roomHeadroom } from '../../geometry/roofs'

function written(text: string): FloorPlan {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

function refused(text: string): string {
  const result = compileRoomsText(text)
  expect(result.plan).toBeNull()
  return result.problems.map((p) => p.message).join('\n')
}

// The kitchen's inside runs 0 to 4.2 east-west, the hall's 4.3 to 5.5; the outside walls are 0.3.
const KITCHEN = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room kitchen "Kitchen" kitchen 4.2 x 3.6 at 0,0',
  'room hall "Hall" corridor 1.2 x 3.6 east of kitchen',
  'door d1 between kitchen and hall, centred, 0.9 wide',
]

const READINGS = [
  'taped kitchen height 2.5',
  'taped kitchen angle sw 90',
  'taped kitchen south outside 6.1',
  'taped overall kitchen west to hall east 5.5',
  'taped overall kitchen west outside to hall east outside 6.1 within 0.005 id ov',
  'taped kitchen north 4200mm',
]

describe('readings of every kind', () => {
  it('keeps each with its kind and unit, and sets it against the drawing', () => {
    const plan = written([...KITCHEN, ...READINGS].join('\n'))
    const [height, angle, outside, overall, outer, mm] = plan.taped!
    expect(height).toEqual({ room: 'kitchen', kind: 'height', length: 2.5 })
    expect(angle).toMatchObject({ room: 'kitchen', kind: 'angle', length: 90 })
    expect(angle!.corner).toHaveLength(2)
    expect(outside).toMatchObject({ room: 'kitchen', outside: true, length: 6.1 })
    expect(overall).toMatchObject({ room: 'kitchen', kind: 'overall', length: 5.5 })
    expect(overall!.faces!.map((f) => f.room)).toEqual(['kitchen', 'hall'])
    expect(outer!.faces!.every((f) => f.outside === true)).toBe(true)
    expect(mm).toMatchObject({ room: 'kitchen', length: 4.2, unit: 'mm' })
    const rows = tapedLengths(plan)
    const ceiling = roomHeadroom(plan, 'kitchen')!
    expect(rows[0]!.drawn).toBeCloseTo(Math.min(Math.max(2.5, ceiling.lowest), ceiling.highest), 6)
    expect(rows.slice(1).map((r) => [r.kind, r.state])).toEqual([
      ['angle', 'agrees'],
      ['length', 'agrees'],
      ['overall', 'agrees'],
      ['overall', 'agrees'],
      ['length', 'agrees'],
    ])
    expect(rows[1]!.drawn).toBeCloseTo(90, 6)
    expect(rows[2]!.drawn).toBeCloseTo(6.1, 6)
    expect(rows[3]!.drawn).toBeCloseTo(5.5, 6)
    expect(rows[4]!.within).toBe(0.005)
    expect(rows[5]!.unit).toBe('mm')
    expect(tapedWhatText(rows[0]!)).toBe('the height, floor to ceiling')
    expect(tapedWhatText(rows[2]!)).toMatch(/^the outside face along wall "/)
    expect(tapedWhatText(rows[4]!)).toMatch(/^overall from the outside face of wall "[^"]+" to the outside face of wall "/)
    expect(tapedFiguresText({ ...rows[1]!, taped: 91, off: -1 })).toBe('90.0° drawn against 91.0° taped, 1.0° narrower')
  })

  it('says an angle that differs, and faces that are not parallel, as not measured', () => {
    const plan = written([...KITCHEN, 'taped kitchen angle ne 88', 'taped overall kitchen west to kitchen north 3'].join('\n'))
    const [angle, skew] = tapedLengths(plan)
    expect(angle!.state).toBe('differs')
    expect(angle!.within).toBe(0.5)
    expect(skew!.state).toBe('not-measured')
    expect(skew!.missing).toBe('not-parallel')
  })

  it('refuses an angle out of range and an overall with no to, and the schema a height naming a wall', () => {
    expect(refused([...KITCHEN, 'taped kitchen angle sw 400'].join('\n'))).toMatch(/'400' is no angle/)
    expect(refused([...KITCHEN, 'taped overall kitchen west hall east 5'].join('\n'))).toMatch(/taped overall <room> <side> \[outside\] to <room> <side>/)
    expect(TapedSchema.safeParse({ room: 'kitchen', kind: 'height', wall: 'w', length: 2.5 }).success).toBe(false)
    expect(TapedSchema.safeParse({ room: 'kitchen', kind: 'angle', length: 90 }).success).toBe(false)
    expect(TapedSchema.safeParse({ room: 'kitchen', wall: 'w', length: 2, unit: 'deg' }).success).toBe(false)
  })

  it('is read the same by the tool', () => {
    expect(tapedOfLine('taped kitchen angle sw 90deg')).toEqual({ room: 'kitchen', kind: 'angle', corner: 'sw', length: 90 })
    expect(tapedOfLine("taped kitchen height 8'2\"")).toMatchObject({ room: 'kitchen', kind: 'height', unit: 'ft-in' })
    expect(tapedOfLine('taped overall a west outside to b east 9 within 0.01')).toEqual({ room: 'a', kind: 'overall', faces: [{ room: 'a', side: 'west', outside: true }, { room: 'b', side: 'east' }], length: 9, within: 0.01 })
  })
})

describe('the read-back', () => {
  it('writes every kind again, in its unit, and the plan written again keeps the same readings', () => {
    const plan = written([...KITCHEN, ...READINGS].join('\n'))
    const text = readRoomsText(plan).text
    for (const line of READINGS) expect(text).toContain(line)
    expect(safeParseFloorPlan(compileRoomsText(text).plan)!.taped).toEqual(plan.taped)
  })
})

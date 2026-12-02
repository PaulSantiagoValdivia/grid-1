/** WRT-109: opening patterns written on a room's side in rooms text, kept on the wall worked out and read back. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { expandPatterns } from '../../geometry/patterns'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'
import { patternOnStretch, roomSideStretch } from '../sidePatterns'

const SHED = `plan "Cross dock"
walls outside 0.3 inside 0.15 height 8
room wh "Warehouse" storage 200 x 60 at 0,0
room office "Office" office 20 x 10 north of wh align west
`

function written(text: string): { plan: FloorPlan; result: ReturnType<typeof compileRoomsText> } {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return { plan: parseFloorPlan(result.plan), result }
}

const placed = (plan: FloorPlan) => expandPatterns(plan)

describe('a pattern line on a room\'s side', () => {
  it('places sixty dock doors along the warehouse\'s south side, inside its margins', () => {
    const { plan, result } = written(`${SHED}pattern dock in wh south, 60 doors 3 x 3.2, margins 1, roller\n`)
    expect(plan.patterns).toHaveLength(1)
    const pattern = plan.patterns![0]!
    expect(pattern.opening).toMatchObject({ type: 'door', width: 3, height: 3.2, sill: 0, kind: 'roller' })
    expect(pattern.count).toBe(60)
    const expanded = placed(plan)
    expect(expanded.issues).toEqual([])
    const doors = expanded.plan.openings.filter((o) => o.id.startsWith('dock'))
    expect(doors).toHaveLength(60)
    // Every door on the south wall, between the room's inside corners less a metre each end.
    const wall = plan.walls.find((w) => w.id === pattern.wall)!
    const xs = doors.map((d) => {
      const dx = Math.sign(wall.end[0] - wall.start[0])
      return [wall.start[0] + dx * d.offset, wall.start[0] + dx * (d.offset + d.width)].sort((a, b) => a - b)
    })
    expect(Math.min(...xs.map((x) => x[0]!))).toBeCloseTo(1, 6)
    expect(Math.max(...xs.map((x) => x[1]!))).toBeCloseTo(199, 6)
    expect(result.guesses.join(' ')).toContain("pattern 'dock' places 60 doors")
  })

  it('takes a pitch, two margins, a sill and the floors above it', () => {
    const text = `plan "Block"
walls outside 0.3 inside 0.1 height 3
floor g "Ground"
room hall "Hall" office 30 x 10 at 0,0
pattern bays in hall north, windows 1.5 x 1.6, sill 0.8, every 3, margins 2 4, floors f1
floor f1 "First" level 1
room hall2 "Hall" office 30 x 10 at 0,0
`
    const { plan } = written(text)
    const pattern = plan.patterns![0]!
    expect(pattern.spacing).toBe(3)
    expect(pattern.count).toBeUndefined()
    expect(pattern.opening.sill).toBe(0.8)
    expect(pattern.floors).toEqual(['f1'])
    const windows = placed(plan).plan.openings.filter((o) => o.id.startsWith('bays'))
    expect(windows.length).toBeGreaterThan(0)
  })

  it('refuses a side the room does not have, or one that is more than one wall', () => {
    const none = compileRoomsText(`${SHED}pattern p in wh ne, 3 windows 1 x 1\n`)
    expect(none.problems.map((p) => p.code)).toContain('rooms/no-side')
    const two = compileRoomsText(`${SHED}pattern p in wh north, 3 windows 1 x 1\n`)
    expect(two.problems.map((p) => p.message).join(' ')).toContain('runs along 2 walls')
    const unknown = compileRoomsText(`${SHED}pattern p in yard south, 3 windows 1 x 1\n`)
    expect(unknown.problems.map((p) => p.code)).toContain('rooms/unknown-room')
    const howMany = compileRoomsText(`${SHED}pattern p in wh south, doors 3 x 3\n`)
    expect(howMany.problems.map((p) => p.message).join(' ')).toContain('neither how many')
  })

  it('refuses a pattern that does not fit, in the check\'s words', () => {
    const result = compileRoomsText(`${SHED}pattern dock in wh south, 70 doors 3 x 3.2\n`)
    expect(result.problems.map((p) => p.message).join(' ')).toContain('Opening pattern "dock"')
  })

  it('takes raw pattern as the plan file holds it, and refuses a pattern in a unit', () => {
    const { plan } = written(`${SHED}raw pattern {"id": "hi", "wall": "ext-west", "opening": {"type": "window", "width": 1, "height": 1, "sill": 2}, "count": 4}\n`)
    expect(plan.patterns).toEqual([{ id: 'hi', wall: 'ext-west', opening: { type: 'window', width: 1, height: 1, sill: 2 }, count: 4 }])
    const unit = compileRoomsText(`unit bay\nroom r "R" office 4 x 4 at 0,0\npattern p in r south, 2 windows 1 x 1\nend\nplace bay as A at 0,0\n`)
    expect(unit.problems.map((p) => p.message).join(' ')).toContain('a unit cannot hold a pattern line')
  })

  it('is read back on its room\'s side and written again the same', () => {
    const { plan } = written(`${SHED}pattern dock in wh south, 60 doors 3 x 3.2, margins 1, roller\n`)
    const reading = readRoomsText(plan, { prefer: 'rooms' })
    expect(reading.text).toContain('pattern dock in wh south, 60 doors 3 x 3.2, margins 1, roller')
    const again = written(reading.text).plan
    expect(again.patterns).toEqual(plan.patterns)
  })

  it('is read back raw when no room\'s side holds it', () => {
    const { plan } = written(SHED)
    const wall = plan.walls.find((w) => w.id === 'ext-south')!
    const withRaw: FloorPlan = { ...plan, patterns: [{ id: 'x', wall: wall.id, opening: { type: 'window', width: 1, height: 1, sill: 1, hinge: 'start' }, count: 2 }] }
    const reading = readRoomsText(withRaw, { prefer: 'rooms' })
    expect(reading.text).toContain('raw pattern {"id":"x"')
  })
})

describe('the side a tool names', () => {
  it('is the one wall along it, with the stretch the room covers', () => {
    const { plan } = written(SHED)
    const found = roomSideStretch(plan, 'wh', 'south')
    expect('wall' in found).toBe(true)
    if (!('wall' in found)) return
    expect(found.hi - found.lo).toBeCloseTo(200, 6)
    const pattern = patternOnStretch(found, { id: 'p', opening: { type: 'door', width: 3, height: 3, sill: 0 }, count: 2, margins: { low: 1, high: 1 } })
    expect(expandPatterns({ ...plan, patterns: [pattern] }).issues).toEqual([])
  })
})

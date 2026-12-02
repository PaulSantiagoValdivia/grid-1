/** WRT-109: a serving hatch between two rooms, written in rooms text, drawn as a hatch and never warned as a window between rooms. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { buildFloorPlan } from '../../geometry/floorplan'
import { openingSymbol } from '../../geometry/openingSymbol'
import { openingParts } from '../../geometry/openingParts'
import { openingGlazed } from '../../geometry/partTypes'
import { validatePlan } from '../../geometry/validate'
import { planSunTable } from '../../geometry/sun'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'

const ROOMS = `plan "Clinic front"
walls outside 0.3 inside 0.1 height 2.7
room reception "Reception" office 5 x 4 at 0,0
room office "Back office" office 3 x 4 east of reception
door d1 in reception south, centred, 1 wide, opens into reception, hinged left
door d2 between reception and office, 0.5 from south, 0.9 wide, opens into office, hinged left
window w1 in reception west, centred, 1.2 wide
`

function written(text: string): { plan: FloorPlan; warnings: readonly { code: string; message: string }[] } {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return { plan: parseFloorPlan(result.plan), warnings: result.warnings }
}

const hatch = (plan: FloorPlan) => plan.openings.find((o) => o.id === 'h1')!

describe('a serving hatch in rooms text', () => {
  it('is a window of the hatch kind, with its sill and its head', () => {
    const { plan, warnings } = written(`${ROOMS}hatch h1 between reception and office, 2 from south, 1.2 wide, sill 0.9, head 1.5\n`)
    expect(hatch(plan)).toMatchObject({ type: 'window', kind: 'hatch', sill: 0.9, width: 1.2 })
    expect(hatch(plan).height).toBeCloseTo(0.6, 6)
    expect(warnings.map((w) => w.code)).not.toContain('rooms/inside-window')
  })

  it('is the same written as a window line with the hatch kind', () => {
    const one = written(`${ROOMS}hatch h1 between reception and office, 2 from south, 1.2 wide, sill 0.9, head 1.5\n`).plan
    const two = written(`${ROOMS}window h1 between reception and office, 2 from south, 1.2 wide, sill 0.9, height 0.6, hatch\n`).plan
    expect(hatch(two)).toEqual(hatch(one))
  })

  it('takes a window\'s sill when it states none, and refuses a head with a height or under its sill', () => {
    const { plan } = written(`windows sill 1 height 1.2\n${ROOMS}hatch h1 between reception and office, 2 from south, 1 wide, head 1.6\n`)
    expect(hatch(plan).sill).toBe(1)
    expect(hatch(plan).height).toBeCloseTo(0.6, 6)
    const both = compileRoomsText(`${ROOMS}hatch h1 between reception and office, 2 from south, 1 wide, head 1.6, height 0.5\n`)
    expect(both.problems.map((p) => p.message).join(' ')).toContain('head and its height')
    const under = compileRoomsText(`${ROOMS}hatch h1 between reception and office, 2 from south, 1 wide, sill 1, head 0.8\n`)
    expect(under.problems.map((p) => p.message).join(' ')).toContain('not above its sill')
  })

  it('is no window between rooms to the check, and nothing else is said of it', () => {
    const plain = written(`${ROOMS}window h1 between reception and office, 2 from south, 1.2 wide, sill 0.9, height 0.6\n`)
    expect(validatePlan(plain.plan).issues.map((i) => i.code)).toContain('opening/window-between-rooms')
    const { plan } = written(`${ROOMS}hatch h1 between reception and office, 2 from south, 1.2 wide, sill 0.9, head 1.5\n`)
    const about = validatePlan(plan).issues.filter((i) => i.id === 'h1')
    expect(about).toEqual([])
  })

  it('is drawn as a hatch: its jambs and its board, no glass', () => {
    const { plan } = written(`${ROOMS}hatch h1 between reception and office, 2 from south, 1.2 wide, sill 0.9, head 1.5\n`)
    const drawn = buildFloorPlan(plan).openings.find((o) => o.id === 'h1')!
    const symbol = openingSymbol(drawn, hatch(plan))!
    expect(symbol.kind).toBe('hatch')
    const parts = symbol.pieces.map((p) => (p.shape === 'line' ? p.part : 'arc'))
    expect(parts).not.toContain('glass')
    expect(parts.filter((p) => p === 'jamb')).toHaveLength(2)
    expect(parts).toContain('panel')
    const wall = plan.walls.find((w) => w.id === hatch(plan).wall)!
    const boxes = openingParts(hatch(plan), wall)
    expect(boxes.length).toBeGreaterThan(0)
    expect(boxes.every((b) => b.part === 'frame')).toBe(true)
  })

  it('is no glass, and lights no room', () => {
    const { plan } = written(`${ROOMS}hatch h1 between reception and office, 2 from south, 1.2 wide, sill 0.9, head 1.5\n`)
    expect(openingGlazed(plan, hatch(plan))).toBe(false)
    const office = planSunTable(plan).rooms.find((r) => r.room === 'office')!
    expect(office.windowArea).toBe(0)
  })

  it('is read back as it was written', () => {
    const { plan } = written(`${ROOMS}hatch h1 between reception and office, 2 from south, 1.2 wide, sill 0.9, head 1.5\n`)
    const reading = readRoomsText(plan, { prefer: 'rooms' })
    expect(reading.text).toContain('hatch')
    expect(reading.text).not.toContain('raw opening')
    expect(hatch(written(reading.text).plan)).toEqual(hatch(plan))
  })
})

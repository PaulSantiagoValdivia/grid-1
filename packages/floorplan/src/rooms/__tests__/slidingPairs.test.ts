/** WRT-104: two leaves that slide past each other, written as agents write them, are the sliding kind. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { buildFloorPlan } from '../../geometry/floorplan'
import { openingSymbol } from '../../geometry/openingSymbol'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'

const ROOMS = `plan "Washitsu"
walls outside 0.2 inside 0.1 height 2.4
room tatami "Tatami room" bedroom 3.6 x 3.6 at 0,0
room living "Living" living 4 x 3.6 east of tatami
`

const PHRASES = ['sliding double', 'double sliding', 'sliding-double', 'bypass', 'by-pass', 'bypass sliding'] as const

describe('a sliding pair in rooms text', () => {
  it('reads each way of writing it on a door as the sliding kind, and says so once', () => {
    for (const words of PHRASES) {
      const result = compileRoomsText(`${ROOMS}door fusuma between tatami and living, centred, 1.8 wide, ${words}\n`)
      expect(result.problems, words).toEqual([])
      const door = parseFloorPlan(result.plan).openings.find((o) => o.id === 'fusuma')!
      expect(door.kind, words).toBe('sliding')
      expect(door.swing).toBeUndefined()
      expect(result.guesses.filter((g) => g.includes(`'${words}'`) && g.includes('sliding')), words).toHaveLength(1)
    }
  })

  it('reads it on a window as the sliding window, two panes passing', () => {
    const result = compileRoomsText(`${ROOMS}window sash in living east, centred, 2.4 wide, sliding double\n`)
    expect(result.problems).toEqual([])
    expect(parseFloorPlan(result.plan).openings.find((o) => o.id === 'sash')!.kind).toBe('sliding')
  })

  it('is drawn as two leaves offset across the wall, and read back as sliding', () => {
    const plan = parseFloorPlan(compileRoomsText(`${ROOMS}door fusuma between tatami and living, centred, 1.8 wide, bypass\n`).plan)
    const drawn = buildFloorPlan(plan).openings.find((o) => o.id === 'fusuma')!
    const symbol = openingSymbol(drawn)!
    const glass = symbol.pieces.filter((p) => p.shape === 'line' && p.part === 'glass')
    expect(glass).toHaveLength(2)
    const reading = readRoomsText(plan, { prefer: 'rooms' })
    expect(reading.text).toMatch(/door fusuma .*, sliding/)
  })

  it('still refuses a door given a kind twice', () => {
    const result = compileRoomsText(`${ROOMS}door fusuma between tatami and living, centred, 1.8 wide, bypass, pocket\n`)
    expect(result.problems.map((p) => p.message).join(' ')).toContain('two kinds')
  })
})

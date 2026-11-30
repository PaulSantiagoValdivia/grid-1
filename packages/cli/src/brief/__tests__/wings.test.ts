/**
 * CMD-72: a first layout of a big brief in bars of rooms along corridors: rows, wings and a court.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText, type LayoutRoom } from '@ongrid/floorplan/rooms'
import { ARRANGEMENTS, layOutWings, rowDepth, WingsRefused, type Arrangement, type WingsLayout } from '../wings'

/** A school of `n` rooms: classrooms with an inside size, offices and stores by area. */
function school(n: number): LayoutRoom[] {
  return Array.from({ length: n }, (_, i): LayoutRoom => {
    if (i % 5 === 3) return { name: `Office ${i + 1}`, use: 'office', inside: null, area: 12 }
    if (i % 5 === 4) return { name: `Store ${i + 1}`, use: 'storage', inside: null, area: 6 }
    return { name: `Classroom ${i + 1}`, use: 'classroom', inside: [7.2, 8], area: null }
  })
}

const lay = (rooms: readonly LayoutRoom[], arrangement: Arrangement, extra: { floors?: number; shape?: 'tidy' | 'sizes' } = {}): WingsLayout =>
  layOutWings({ rooms, touch: [], hall: null, shape: extra.shape ?? 'tidy', arrangement, floors: extra.floors ?? 1 })

function written(layout: WingsLayout): void {
  const result = compileRoomsText(layout.text)
  expect(result.problems.map((p) => `${p.code}: ${p.message}`), layout.text).toEqual([])
  expect(result.plan).not.toBeNull()
  // The bars meet at the inside wall's thickness, and the court's walls are outside walls.
  expect(result.warnings.filter((w) => w.code === 'rooms/wall-from-gap').map((w) => w.message)).toEqual([])
}

describe('a first layout of a big brief in bars', () => {
  it('takes as deep a row as keeps the most sizes asked', () => {
    expect(rowDepth(school(20))).toBe(7.2)
    expect(rowDepth([{ name: 'A', use: null, inside: null, area: 25 }])).toBe(5)
  })

  for (const arrangement of ARRANGEMENTS) {
    for (const n of [20, 60]) {
      it(`writes ${n} rooms as ${arrangement}, every room of the brief once`, () => {
        const layout = lay(school(n), arrangement)
        written(layout)
        const ofBrief = layout.rooms.filter((room) => room.index !== null).map((room) => room.index)
        expect([...ofBrief].sort((a, b) => a! - b!)).toEqual(Array.from({ length: n }, (_, i) => i))
        expect(layout.rooms.filter((room) => room.added === 'corridor').length).toBeGreaterThan(0)
      })
    }
  }

  it('writes 200 rooms as rows, wings and a court', () => {
    for (const arrangement of ARRANGEMENTS) written(lay(school(200), arrangement))
  }, 60_000)

  it('keeps the classrooms\' sizes, every room 8 m deep', () => {
    const layout = lay(school(20), 'rows')
    const classrooms = layout.rooms.filter((room) => room.name.startsWith('Classroom'))
    expect(classrooms.filter((room) => room.kept).length).toBeGreaterThanOrEqual(classrooms.length - 4)
  })

  it('closes a court round an unroofed courtyard no narrower than the yard', () => {
    const layout = lay(school(40), 'court')
    const court = layout.rooms.find((room) => room.added === 'court')!
    expect(Math.min(court.width, court.depth)).toBeGreaterThanOrEqual(12)
    expect(layout.text).toContain('outdoor courtyard unroofed')
  })

  it('gives the same text for the same brief', () => {
    expect(lay(school(30), 'wings').text).toBe(lay(school(30), 'wings').text)
  })

  it('deals the rooms over floors on one frame', () => {
    const rooms = Array.from({ length: 60 }, (_, i): LayoutRoom => ({ name: `Room ${i + 1}`, use: 'bedroom', inside: [3.6, 7.5], area: null }))
    const layout = lay(rooms, 'rows', { floors: 3 })
    written(layout)
    expect(layout.floors).toHaveLength(3)
    const frame = (floor: string): string => layout.rooms.filter((room) => room.floor === floor).map((room) => `${room.at} ${room.width}x${room.depth}`).join(';')
    expect(frame('floor-1')).toBe(frame('floor-2'))
  })

  it('ends rows where their rooms end with sizes', () => {
    const layout = lay(school(23), 'rows', { shape: 'sizes' })
    written(layout)
    expect(layout.rooms.filter((room) => room.added === 'spare')).toEqual([])
  })

  it('refuses a brief past the most rooms, naming it', () => {
    expect(() => lay(school(201), 'rows')).toThrow(WingsRefused)
    expect(() => lay(school(201), 'rows')).toThrow(/at most 200/)
  })
})

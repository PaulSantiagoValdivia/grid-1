import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { compareBuildings } from '@ongrid/floorplan/geometry'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { comparisonPicture } from '../comparison'
import { pictureToSvg } from '../planSvg'

/**
 * CMD-61: a diff picture fit to send to a client: a title with the plan, the floor and the version
 * compared with; the changes and issues numbered at their parts and listed under the drawing; a
 * rename captioned old to new; a move drawn with an arrow and its distance; a room added labelled;
 * a mirror said; a scale bar and the north.
 */
const flat = (): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(resolve(__dirname, '../../../../floorplan/fixtures'), 'two-bed-flat.json'), 'utf8')))

const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.2, height: 2.6, kind: 'exterior' as const })
/** Two rooms apart, the second `shift` metres east of where it starts. */
const twoRooms = (shift: number): FloorPlan => {
  const box = (p: string, x0: number, x1: number) => [wall(`${p}s`, [x0, 0], [x1, 0]), wall(`${p}e`, [x1, 0], [x1, 3]), wall(`${p}n`, [x1, 3], [x0, 3]), wall(`${p}w`, [x0, 3], [x0, 0])]
  return parseFloorPlan({
    version: '1',
    units: 'm',
    title: 'Rose Cottage',
    walls: [...box('a', 0, 4), ...box('b', 6 + shift, 9 + shift)],
    rooms: [
      { id: 'a', name: 'Studio', boundary: ['as', 'ae', 'an', 'aw'] },
      { id: 'b', name: 'Store', boundary: ['bs', 'be', 'bn', 'bw'] }
    ],
    openings: []
  })
}

beforeAll(async () => {
  await loadLanguage('es')
})

describe('the diff picture fit to send to a client (CMD-61)', () => {
  it('has a title with the plan, the floor and the version compared with and when', () => {
    const before = flat()
    const after: FloorPlan = { ...before, title: 'Flat 4, Harbour Row', openings: before.openings.map((o) => (o.id === 'door-bed1' ? { ...o, width: 0.9 } : o)) }
    const compared = compareBuildings(before, after)
    const picture = comparisonPicture(compared.aligned, after, compared.marks, { heading: { since: { kind: 'marker', name: 'start', at: '2026-11-26 10:00 UTC' } } })
    expect(picture.title).toBe('Flat 4, Harbour Row, Ground floor: compared with marker start of 2026-11-26 10:00 UTC')
    expect(pictureToSvg(picture)).toContain('data-part="comparison-title"')
  })

  it('names the later version too when it is not the plan now', () => {
    const before = flat()
    const after: FloorPlan = { ...before, openings: before.openings.map((o) => (o.id === 'door-bed1' ? { ...o, width: 0.9 } : o)) }
    const compared = compareBuildings(before, after)
    const picture = comparisonPicture(compared.aligned, after, compared.marks, { heading: { since: { kind: 'git', name: '3f9a0c1', at: null }, to: { kind: 'revision', name: '3f9a0c12be47', at: '2026-11-27 09:00 UTC' } } })
    expect(picture.title).toBe('Plan, Ground floor: version 3f9a0c12be47 of 2026-11-27 09:00 UTC, compared with commit 3f9a0c1')
  })

  it('draws a scale bar, and says the north is not stated when the plan states none', () => {
    const before = flat()
    const after: FloorPlan = { ...before, openings: before.openings.map((o) => (o.id === 'door-bed1' ? { ...o, width: 0.9 } : o)) }
    const compared = compareBuildings(before, after)
    const svg = pictureToSvg(comparisonPicture(compared.aligned, after, compared.marks))
    expect(svg).toMatch(/data-part="scale-bar" data-metres="[125]"/)
    expect(svg).toContain('North not stated')
    expect(svg).not.toContain('data-part="north-arrow"')
  })

  it('draws the north arrow when the plan states its north, and says nothing of it then', () => {
    const before = parseFloorPlan({ ...flat(), north: 30 })
    const after: FloorPlan = { ...before, openings: before.openings.map((o) => (o.id === 'door-bed1' ? { ...o, width: 0.9 } : o)) }
    const compared = compareBuildings(before, after)
    const svg = pictureToSvg(comparisonPicture(compared.aligned, after, compared.marks))
    expect(svg).toContain('data-part="north-arrow"')
    expect(svg).not.toContain('North not stated')
  })

  it('captions a room only renamed from its old name to its new one, never as its size to the same size', () => {
    const before = flat()
    const after: FloorPlan = { ...before, rooms: before.rooms.map((r) => (r.id === 'bed2' ? { ...r, name: 'Study' } : r)) }
    const compared = compareBuildings(before, after)
    const label = compared.marks.changedRooms.find((r) => r.room === 'bed2')!.label
    expect(label).toMatch(/^Bedroom 2 to Study: [\d.]+ m²$/)
    const svg = pictureToSvg(comparisonPicture(compared.aligned, after, compared.marks))
    expect(svg).toContain(label)
    expect(svg).not.toMatch(/Study: ([\d.]+ m²) to \1/)
  })

  it('labels a room added with its name and area', () => {
    const after = flat()
    const before: FloorPlan = { ...after, rooms: after.rooms.filter((r) => r.id !== 'bath') }
    const compared = compareBuildings(before, after)
    expect(compared.marks.addedRooms.map((r) => r.room)).toEqual(['bath'])
    const svg = pictureToSvg(comparisonPicture(compared.aligned, after, compared.marks))
    expect(svg).toMatch(/data-part="added-label"[\s\S]*?Bathroom: added, [\d.]+ m²/)
  })

  it('draws a room that moved as it was with an arrow from where it stood and the distance', () => {
    const before = twoRooms(0)
    const after = twoRooms(1.5)
    const compared = compareBuildings(before, after)
    expect(compared.marks.moves).toEqual([{ room: 'b', by: [1.5, 0] }])
    const svg = pictureToSvg(comparisonPicture(compared.aligned, after, compared.marks))
    expect(svg).toMatch(/data-part="move-arrow" data-id="b" data-metres="1.5"/)
    expect(svg).toMatch(/data-part="move-distance"[\s\S]*?1\.50 m/)
  })

  it('numbers each change at its parts and lists it under the drawing by the same number, and marks each issue', () => {
    const before = flat()
    const after: FloorPlan = { ...before, openings: before.openings.map((o) => (o.id === 'door-bed1' ? { ...o, width: 0.9 } : o)) }
    const compared = compareBuildings(before, after)
    const svg = pictureToSvg(
      comparisonPicture(compared.aligned, after, compared.marks, {
        changes: { lines: [{ number: 1, text: 'Door "door-bed1" widened 0.80 → 0.90 m', entities: [{ type: 'opening', id: 'door-bed1' }] }], more: 2 },
        issues: { lines: [{ number: 1, text: 'Door "door-bed1" now opens onto the bathroom', entities: [{ type: 'room', id: 'bath' }] }] }
      })
    )
    expect(svg).toMatch(/data-part="change-number" data-number="1" data-id="door-bed1"/)
    expect(svg).toMatch(/data-part="issue-mark" data-number="1" data-id="bath"[\s\S]*?!1/)
    expect(svg).toContain('data-part="comparison-changes"')
    // The arrow the picture's fonts lack is written as the word.
    expect(svg).toContain('Door "door-bed1" widened 0.80 to 0.90 m')
    expect(svg).toContain("… and 2 more, in the answer's list")
    expect(svg).toContain('data-part="comparison-issues"')
  })

  it('says a mirror under the title', () => {
    const before = flat()
    const compared = compareBuildings(before, before)
    const svg = pictureToSvg(comparisonPicture(compared.aligned, before, compared.marks, { turn: 'mirror-left-right' }))
    expect(svg).toMatch(/data-part="comparison-turn"[^>]*>Mirrored left to right: east and west swap/)
  })

  it('writes its title, captions and lists in Spanish when asked', () => {
    const before = flat()
    const after: FloorPlan = { ...before, rooms: before.rooms.map((r) => (r.id === 'bed2' ? { ...r, name: 'Estudio' } : r)) }
    const compared = compareBuildings(before, after)
    const picture = comparisonPicture(compared.aligned, after, compared.marks, { language: 'es', heading: { since: { kind: 'phase', name: null, at: null } }, turn: 'turn-180' })
    expect(picture.title).toBe('Plano, Ground floor: comparado con el plano antes de su obra')
    const svg = pictureToSvg(picture)
    expect(svg).toContain('Norte sin indicar')
    expect(svg).toContain('Girado media vuelta')
    expect(svg).toMatch(/Bedroom 2 pasa a Estudio: [\d,]+ m²/)
  })
})

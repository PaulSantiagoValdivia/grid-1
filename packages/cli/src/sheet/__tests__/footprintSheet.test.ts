import { describe, expect, it } from 'vitest'
import { validatePlan, type FloorPlan } from '@ongrid/floorplan/geometry'
import { exterior, room } from '@ongrid/floorplan/test-support/plans'
import { drawingSheet } from '../drawingSheet'
import { sheetMeasure } from '../drawingFiles'

/**
 * VEW-108: a floor whose flats are drawn as footprints is titled a site plan on its sheet, not the
 * floor's plan.
 */

const loaded = (plan: FloorPlan) => ({ file: 'plan.json', plan, ...validatePlan(plan) })
const measure = await sheetMeasure()
const date = new Date('2026-12-01T12:00:00Z')

/** `count` one-room chalets, 6 by 5 m, in a row `spacing` metres apart, each a flat. */
function chalets(count: number, spacing: number): FloorPlan {
  const one = (i: number) => {
    const x = i * spacing
    const id = `c${i + 1}`
    return {
      walls: [exterior(`${id}-s`, [x, 0], [x + 6, 0]), exterior(`${id}-e`, [x + 6, 0], [x + 6, 5]), exterior(`${id}-n`, [x + 6, 5], [x, 5]), exterior(`${id}-w`, [x, 5], [x, 0])],
      room: room(`${id}-r`, 'Studio', [`${id}-s`, `${id}-e`, `${id}-n`, `${id}-w`]),
    }
  }
  const all = Array.from({ length: count }, (_, i) => one(i))
  return {
    version: '1',
    units: 'm',
    walls: all.flatMap((c) => c.walls),
    rooms: all.map((c) => c.room),
    openings: [],
    flats: all.map((_, i) => ({ id: `c${i + 1}`, name: `Chalet ${i + 1}`, rooms: [`c${i + 1}-r`] })),
  }
}

describe('the sheet of a site of small flats (VEW-108)', () => {
  it('is titled a site plan', () => {
    const sheet = drawingSheet(loaded(chalets(8, 20)), {}, { project: 'Chalets', date, measure })
    expect(sheet.words.drawing).toBe('Site plan')
  })

  it('keeps the floor plan title for flats large against the drawing', () => {
    const sheet = drawingSheet(loaded(chalets(2, 7)), {}, { project: 'Chalets', date, measure })
    expect(sheet.words.drawing).toBe('Ground floor plan')
  })
})

/** ARE-120: a client sheet's cover carries the areas by kind of building, or by zone, the core apart. */
import { describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { LoadedPlan } from '../../command/plan'
import { mixedTower } from '../../quantities/__tests__/areasByPlan'
import { sheetPages } from '../pages'

const date = new Date('2026-12-01T12:00:00Z')

function cover(raw: unknown) {
  const plan = parseFloorPlan(raw)
  const { issues, broken } = validatePlan(plan)
  const loaded: LoadedPlan = { file: 'tower', plan, issues, broken }
  return sheetPages(loaded, null, 'client', { name: 'tower', date }).pages[0]!
}

describe('ARE-120: the cover of a building of mixed use', () => {
  it('tables the net per kind of building, its gross and core share, the core and the rule', () => {
    const table = cover(mixedTower()).table!
    expect(table.heading).toBe('Areas by kind of building / m²')
    expect(table.rows.map((r) => r.name)).toEqual(['shop', 'hotel', 'flats', 'Shared core and plant'])
    expect(table.rows[1]!.detail).toMatch(/^gross internal [\d.]+ m²; with its share of the core, net [\d.]+ m²$/)
    const sum = table.rows.reduce((total, r) => total + Number(r.area), 0)
    expect(sum).toBeCloseTo(Number(table.total!.area), 2)
    expect(table.note).toContain('shared core and plant')
  })

  it('tables by zone when the floors state no two kinds but rooms state zones', () => {
    const table = cover(mixedTower({ kinds: false, zones: true })).table!
    expect(table.heading).toBe('Areas by zone / m²')
    expect(table.rows.map((r) => r.name)).toEqual(['Retail', 'no zone stated', 'Hotel', 'Residences', 'Shared core and plant'])
  })

  it('has no table on a building of one kind', () => {
    expect(cover(mixedTower({ kinds: false })).table).toBeNull()
  })
})

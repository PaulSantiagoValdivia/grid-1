/**
 * ARE-116: Germany, Austria and Switzerland quote a building's gross area to the outside face of
 * its walls first, whatever the building; the area under air still leads only in the US.
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { planAreaFigures, usualGross } from '../areas'
import { outsideFaceFirst, outsideFaceFirstPlace } from '../placeMeasures'

const plan = (): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(resolve(__dirname, '../../../fixtures'), 'two-bed-flat.json'), 'utf8')))

describe('ARE-116 the outside face first in Germany, Austria and Switzerland', () => {
  it('names the three places, however the code is written', () => {
    expect(['DE', 'at', ' ch '].map(outsideFaceFirst)).toEqual([true, true, true])
    expect(['GB', 'US', 'FR', '', null, undefined].map(outsideFaceFirst)).toEqual([false, false, false, false, false, false])
    expect(outsideFaceFirstPlace('de')).toBe('DE')
  })

  it('makes the outside face the usual gross measure there', () => {
    expect(usualGross('DE')).toBe('grossExternal')
    expect(usualGross('AT')).toBe('grossExternal')
    expect(usualGross('CH')).toBe('grossExternal')
    expect(usualGross('FR')).toBe('grossInternal')
  })

  it('gives both gross measures, the outside face first, with its reason, and not the area under air first', () => {
    const reader = planAreaFigures(plan(), { country: 'DE' }).reader
    expect(reader).toMatchObject({ gross: ['grossExternal', 'grossInternal'], chosen: 'country', country: 'DE', underAirFirst: false })
    expect(reader.why).toBe('For DE Grid gives the gross area to the outside face of the walls first, for every kind of building, and the one to the inside face of the outer walls after it; either can be asked for alone.')
    expect(planAreaFigures(plan(), { country: 'CH', gross: 'both' }).reader.gross).toEqual(['grossExternal', 'grossInternal'])
    expect(planAreaFigures(plan(), { country: 'AT', gross: 'grossInternal' }).reader.gross).toEqual(['grossInternal'])
    // Elsewhere as before: the US leads with the area under air, the UK with the inside face alone.
    expect(planAreaFigures(plan(), { country: 'US' }).reader).toMatchObject({ gross: ['grossExternal'], underAirFirst: true })
    expect(planAreaFigures(plan(), { country: 'GB' }).reader).toMatchObject({ gross: ['grossInternal'], underAirFirst: false })
  })
})

/**
 * VEW-104: the DXF puts each new door, window and opening on its kind's layer for new work, and
 * writes the stretch of an existing wall taken out for a new opening as a wall to be demolished.
 */
import { describe, expect, it } from 'vitest'
import { exportPlan } from '../planExport'
import { refurbishment } from '../../test-support/phases'
import { flat } from '../../test-support/plans'
import { parseFloorPlan } from '../../types/floorplan'
import { readDxf } from '../../geometry/export/__tests__/dxf-reader'
import { NEUTRAL_DXF_PROFILE } from '../../geometry/export/dxfProfile'

const OPTIONS = { projectId: 'refurb', projectName: 'Refurbishment', now: new Date('2026-11-21T12:00:00.000Z') }
const text = (data: string | Uint8Array): string => (typeof data === 'string' ? data : new TextDecoder().decode(data))

describe('openings by phase in the DXF (VEW-104)', () => {
  it('puts the new doors and windows on layers of their own, and the stretches taken out with the demolished walls', () => {
    const read = readDxf(text(exportPlan(refurbishment(), 'dxf', OPTIONS).data))
    const on = (layer: string) => read.entities.filter((e) => e.layer === layer && e.type !== 'ATTRIB' && e.type !== 'SEQEND')
    // The widened bathroom door and the study's door; the new living-room window.
    expect(on('GRID-DOORS-NEW').map((e) => e.type)).toEqual(['INSERT', 'INSERT'])
    expect(on('GRID-WINDOWS-NEW').map((e) => e.type)).toEqual(['INSERT'])
    // The front door and the living-room door stand before and after.
    expect(on('GRID-DOORS').map((e) => e.type)).toEqual(['INSERT', 'INSERT'])
    expect(on('GRID-WINDOWS').map((e) => e.type)).toEqual(['INSERT', 'INSERT', 'INSERT'])
    // The demolished kitchen wall's outline, and the two stretches taken out of existing walls.
    const plain = readDxf(text(exportPlan({ ...refurbishment(), openings: refurbishment().openings.map((o) => (o.id === 'd-bath' || o.id === 'win-living' ? { ...o, phase: 'existing' as const } : o)) }, 'dxf', OPTIONS).data))
    const demolished = (doc: typeof read) => doc.entities.filter((e) => e.layer === 'GRID-WALLS-DEMOLISHED' && e.type === 'LWPOLYLINE').length
    expect(demolished(read) - demolished(plain)).toBe(2)
  })

  it('lets a profile rename the new layers', () => {
    const pens = { ...NEUTRAL_DXF_PROFILE.pens, 'doors-new': { ...NEUTRAL_DXF_PROFILE.pens['doors-new'], layer: 'A-DOOR-N' } }
    const read = readDxf(text(exportPlan(refurbishment(), 'dxf', { ...OPTIONS, dxfProfile: { ...NEUTRAL_DXF_PROFILE, pens } }).data))
    expect(read.entities.filter((e) => e.layer === 'A-DOOR-N' && e.type === 'INSERT')).toHaveLength(2)
    expect(read.entities.filter((e) => e.layer === 'GRID-DOORS-NEW')).toHaveLength(0)
  })

  it('writes a plan with no phases on the plain layers only', () => {
    const read = readDxf(text(exportPlan(parseFloorPlan(flat()), 'dxf', OPTIONS).data))
    expect(read.entities.filter((e) => /-NEW$|-DEMOLISHED$/.test(e.layer))).toEqual([])
  })
})

/**
 * VEW-100: a stated stair is in the DXF on both floors it joins, cut on its lower floor and whole
 * on its upper, each part on a layer of its own; a lift shaft and a void on theirs.
 */
import { describe, expect, it } from 'vitest'
import { exportPlan } from '../../../export/planExport'
import { parseFloorPlan } from '../../../types/floorplan'
import { edit, stairHouse, stairRoomHouse, twoFloorHouse } from '../../../test-support/plans'
import type { FloorPlan } from '../../plan'
import { buildFloorPlan } from '../../floorplan'
import { planForFloor } from '../../floors'
import { dxfProblems, gridPartOf, modelEntities, readDxf, valueOf, type DxfObject } from './dxf-reader'
import { readDxfProfile, toDxf } from '../dxf'

const options = { projectId: 'p', projectName: 'House', now: new Date('2026-12-01T12:00:00Z') }

const text = (data: string | Uint8Array): string => (typeof data === 'string' ? data : new TextDecoder().decode(data))
const dxfOf = (plan: FloorPlan, floorId?: string): string => text(exportPlan(plan, 'dxf', { ...options, ...(floorId === undefined ? {} : { floorId }) }).data)
const on = (dxf: string, layer: string): DxfObject[] => modelEntities(dxf).filter((e) => valueOf(e, 8) === layer)
const layers = (dxf: string): string[] => readDxf(dxf).tables.get('LAYER')!.records.map((r) => valueOf(r, 2)!)

const STAIR_LAYERS = ['GRID-STAIRS', 'GRID-STAIR-TREADS', 'GRID-STAIR-WALKLINE', 'GRID-STAIR-ARROWS', 'GRID-STAIR-CUT', 'GRID-STAIRS-ABOVE', 'GRID-STAIR-TREADS-ABOVE', 'GRID-STAIR-WALKLINE-ABOVE']

describe('a stair in the DXF (VEW-100)', () => {
  const plan = parseFloorPlan(stairHouse())
  const ground = dxfOf(plan, 'ground')
  const first = dxfOf(plan, 'first')
  const drawn = buildFloorPlan(planForFloor(plan, 'ground')).stairs[0]!
  const risers = drawn.flights.reduce((sum, flight) => sum + flight.riserLines.length, 0)

  it('holds together on both floors', () => {
    expect(dxfProblems(ground)).toEqual([])
    expect(dxfProblems(first)).toEqual([])
  })

  it('cuts it on the floor it rises from: a break line, and what lies above the cut dashed', () => {
    for (const layer of STAIR_LAYERS) expect(on(ground, layer).length, layer).toBeGreaterThan(0)
    expect(on(ground, 'GRID-STAIR-CUT').map((e) => e.type)).toEqual(['LWPOLYLINE'])
    // Every riser's line, split where the break crosses it, on the treads layers.
    const treads = [...on(ground, 'GRID-STAIR-TREADS'), ...on(ground, 'GRID-STAIR-TREADS-ABOVE')]
    expect(treads.length).toBeGreaterThanOrEqual(risers)
    expect(treads.every((e) => e.type === 'LINE')).toBe(true)
    // The walking line in two, below and above the cut.
    expect(on(ground, 'GRID-STAIR-WALKLINE').length).toBe(1)
    expect(on(ground, 'GRID-STAIR-WALKLINE-ABOVE').length).toBe(1)
  })

  it('draws it whole on the floor it arrives on, with nothing above a cut', () => {
    for (const layer of ['GRID-STAIRS', 'GRID-STAIR-TREADS', 'GRID-STAIR-WALKLINE', 'GRID-STAIR-ARROWS']) expect(on(first, layer).length, layer).toBeGreaterThan(0)
    for (const layer of ['GRID-STAIR-CUT', 'GRID-STAIRS-ABOVE', 'GRID-STAIR-TREADS-ABOVE', 'GRID-STAIR-WALKLINE-ABOVE']) expect(on(first, layer), layer).toEqual([])
    expect(on(first, 'GRID-STAIR-TREADS').length).toBe(risers)
    expect(layers(first)).not.toContain('GRID-STAIR-CUT')
  })

  it('ends the walking line in a filled arrow head on both floors', () => {
    for (const dxf of [ground, first]) {
      const arrow = on(dxf, 'GRID-STAIR-ARROWS')
      expect(arrow.map((e) => e.type).sort()).toEqual(['HATCH', 'LWPOLYLINE'])
      const outline = arrow.find((e) => e.type === 'LWPOLYLINE')!
      expect(valueOf(outline, 90)).toBe('3')
      expect(valueOf(outline, 70)).toBe('1')
    }
  })

  it("names the stair in Grid's extended data", () => {
    for (const layer of STAIR_LAYERS) for (const e of on(ground, layer)) expect(gridPartOf(e)).toEqual({ kind: 'stair', ids: ['s1'] })
  })

  it('draws it on both floors of a file of every floor', () => {
    const all = dxfOf(plan)
    expect(dxfProblems(all)).toEqual([])
    expect(on(all, 'GRID-STAIR-ARROWS').filter((e) => e.type === 'HATCH').length).toBe(2)
    expect(on(all, 'GRID-STAIR-CUT').length).toBe(1)
  })

  it("puts a part on the layer an office's profile names", () => {
    const read = readDxfProfile({ layers: { 'stair-treads': { layer: 'A-STAIR-TREAD' } } })
    if (!('profile' in read)) throw new Error(read.problems.join('; '))
    const dxf = toDxf(buildFloorPlan(planForFloor(plan, 'first')), { profile: read.profile })
    expect(on(dxf, 'A-STAIR-TREAD').length).toBe(risers)
    expect(on(dxf, 'GRID-STAIR-TREADS')).toEqual([])
  })
})

describe('lift shafts and voids in the DXF (VEW-100)', () => {
  it('draws a lift shaft, its outline and its cross, on every floor it is on', () => {
    const plan = parseFloorPlan(stairRoomHouse({ use: 'lift' }))
    const all = dxfOf(plan)
    expect(dxfProblems(all)).toEqual([])
    const shaft = on(all, 'GRID-LIFT-SHAFTS')
    expect(shaft.filter((e) => e.type === 'LWPOLYLINE').length).toBe(3)
    expect(shaft.filter((e) => e.type === 'LINE').length).toBe(6)
    expect([...new Set(shaft.map((e) => gridPartOf(e)!.ids[0]))].sort()).toEqual(['first-stair', 'ground-stair', 'second-stair'])
    expect(shaft.every((e) => gridPartOf(e)!.kind === 'room')).toBe(true)
  })

  it('draws a void, its outline and a cross, on its own floor only', () => {
    const plan = parseFloorPlan(edit(twoFloorHouse(), (p) => { p.rooms = p.rooms.map((r) => (r.id === 'landing' ? { ...r, void: true } : r)) }))
    const first = dxfOf(plan, 'first')
    expect(dxfProblems(first)).toEqual([])
    const voids = on(first, 'GRID-VOIDS')
    expect(voids.map((e) => e.type)).toEqual(['LWPOLYLINE', 'LINE', 'LINE'])
    expect(voids.every((e) => JSON.stringify(gridPartOf(e)) === JSON.stringify({ kind: 'room', ids: ['landing'] }))).toBe(true)
    expect(on(dxfOf(plan, 'ground'), 'GRID-VOIDS')).toEqual([])
  })

  it('writes none of the new layers for a plan with no stair, lift or void', () => {
    const dxf = dxfOf(parseFloorPlan(twoFloorHouse()))
    for (const layer of [...STAIR_LAYERS, 'GRID-LIFT-SHAFTS', 'GRID-VOIDS']) expect(dxf).not.toContain(layer)
  })
})

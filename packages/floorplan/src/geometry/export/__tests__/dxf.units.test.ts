import { describe, expect, it } from 'vitest'
import { exportPlan } from '../../../export/planExport'
import { parseFloorPlan, type FloorPlan } from '../../../types/floorplan'
import { readDxfProfile, type DxfUnit } from '../dxfProfile'
import { dxfProblems, modelEntities, readDxf, valueOf } from './dxf-reader'

/**
 * CMD-70: a DXF is written in the units the plan is shown in, with a dimension style that reads
 * and prints in them, and a profile's `units` wins over the display.
 */
const OPTIONS = { projectId: 'p', projectName: 'p', now: new Date('2026-11-22T00:00:00Z') } as const

const plan = (display?: { length: 'm' | 'cm' | 'mm' | 'ft-in' }): FloorPlan =>
  parseFloorPlan({
    version: '1',
    units: 'm',
    ...(display === undefined ? {} : { display }),
    walls: [
      { id: 'w1', start: [0, 0], end: [4, 0], thickness: 0.2, height: 2.5, kind: 'exterior' },
      { id: 'w2', start: [4, 0], end: [4, 3], thickness: 0.2, height: 2.5, kind: 'exterior' },
      { id: 'w3', start: [4, 3], end: [0, 3], thickness: 0.2, height: 2.5, kind: 'exterior' },
      { id: 'w4', start: [0, 3], end: [0, 0], thickness: 0.2, height: 2.5, kind: 'exterior' }
    ],
    rooms: [{ id: 'r1', name: 'Living room', boundary: ['w1', 'w2', 'w3', 'w4'] }],
    openings: [{ id: 'd1', wall: 'w1', type: 'door', offset: 1.5, width: 0.9, sill: 0, height: 2.1 }]
  })

const dxfOf = (p: FloorPlan, units?: DxfUnit): string => {
  const reading = units === undefined ? null : readDxfProfile({ units })
  if (reading !== null && !('profile' in reading)) throw new Error(reading.problems.join('; '))
  return exportPlan(p, 'dxf', { ...OPTIONS, ...(reading === null ? {} : { dxfProfile: reading.profile }) }).data as string
}

const header = (dxf: string, name: string): string | undefined => {
  const pairs = readDxf(dxf).header.get(name)
  return pairs?.[0]?.value
}

/** Every vertex number (x and y) of the model's outlines, in file order. */
const vertices = (dxf: string): number[] => modelEntities(dxf, 'LWPOLYLINE').flatMap((e) => e.pairs.filter((p) => p.code === 10 || p.code === 20).map((p) => Number(p.value)))

const dimStyle = (dxf: string): Record<number, string> => {
  const record = readDxf(dxf).tables.get('DIMSTYLE')!.records.find((r) => valueOf(r, 2) === 'GRID')!
  return Object.fromEntries(record.pairs.map((p) => [p.code, p.value]))
}

describe('the DXF in the plan\'s units (CMD-70)', () => {
  const metres = dxfOf(plan())

  it.each([
    ['mm', 1000, '4'],
    ['cm', 100, '5'],
    ['m', 1, '6']
  ] as const)('a plan shown in %s is written in %s: every coordinate and the header', (length, k, insunits) => {
    const dxf = dxfOf(plan({ length }))
    expect(dxfProblems(dxf, 'AC1027', insunits)).toEqual([])
    expect(header(dxf, '$INSUNITS')).toBe(insunits)
    const here = vertices(dxf)
    const there = vertices(metres)
    expect(here.length).toBe(there.length)
    here.forEach((v, i) => expect(v).toBeCloseTo(there[i]! * k, 4))
    expect(Math.max(...here)).toBeCloseTo(4.1 * k, 4)
  })

  it('keeps the file in metres when the plan states no unit, byte for byte', () => {
    expect(dxfOf(plan({ length: 'm' }))).toBe(metres)
    expect(header(metres, '$INSUNITS')).toBe('6')
  })

  it('a millimetre plan has dimensions with the millimetres in their text and no decimals', () => {
    const dxf = dxfOf(plan({ length: 'mm' }))
    const style = dimStyle(dxf)
    expect(style[271]).toBe('0')
    expect(style[277]).toBe('2')
    const texts = readDxf(dxf).blocks.flatMap((b) => b.entities).filter((e) => e.type === 'TEXT').map((e) => valueOf(e, 1))
    expect(texts).toContain('4200')
    // The measured value of a dimension is in millimetres too.
    const measured = readDxf(dxf).entities.filter((e) => e.type === 'DIMENSION').map((e) => Number(valueOf(e, 42)))
    expect(measured).toContain(4200)
    // Text and the dimension's ticks keep their size on paper: 2 mm at 1:100 is 200 mm.
    expect(Number(style[140])).toBeCloseTo(200, 3)
  })

  it('a feet and inches plan is written in inches with an architectural dimension style', () => {
    const dxf = dxfOf(plan({ length: 'ft-in' }))
    expect(dxfProblems(dxf, 'AC1027', '1')).toEqual([])
    expect(header(dxf, '$MEASUREMENT')).toBe('0')
    expect(header(dxf, '$LUNITS')).toBe('4')
    expect(dimStyle(dxf)[277]).toBe('6')
    expect(Math.max(...vertices(dxf))).toBeCloseTo((4.1 * 10_000) / 254, 3)
    const texts = readDxf(dxf).blocks.flatMap((b) => b.entities).filter((e) => e.type === 'TEXT').map((e) => valueOf(e, 1))
    expect(texts).toContain('13\'-9 3/8"')
  })

  it('a profile\'s units win over the display, and inches are plain inches', () => {
    const dxf = dxfOf(plan({ length: 'mm' }), 'in')
    expect(header(dxf, '$INSUNITS')).toBe('1')
    expect(dimStyle(dxf)[277]).toBe('7')
    expect(dimStyle(dxf)[3]).toBe('<>"')
    expect(Math.max(...vertices(dxf))).toBeCloseTo((4.1 * 10_000) / 254, 3)
    expect(dxfOf(plan({ length: 'mm' }), 'm')).toBe(metres)
  })

  it('keeps every Grid id and handle as they were in metres', () => {
    const ids = (dxf: string): string[] => readDxf(dxf).entities.map((e) => `${e.type}:${e.handle}:${e.pairs.filter((p) => p.code === 1000).map((p) => p.value).join(',')}`)
    expect(ids(dxfOf(plan({ length: 'mm' })))).toEqual(ids(metres))
  })

  it('reads the profile key and refuses a unit it does not know, without repeating it', () => {
    expect(readDxfProfile({ units: 'ft-in' })).toMatchObject({ profile: { units: 'ft-in' } })
    const bad = readDxfProfile({ units: 'furlongs' })
    expect(bad).toEqual({ problems: ['units must be one of mm, cm, m, in, ft-in'] })
    expect(readDxfProfile({}) as object).not.toHaveProperty('profile.units')
  })
})

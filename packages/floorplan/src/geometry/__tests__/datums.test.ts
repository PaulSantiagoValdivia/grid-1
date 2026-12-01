/**
 * ARE-91: the site's named datums read, every floor's finished floor set against them (a
 * building's pad counted), and the floors below the highest flood level the person gave.
 */
import { describe, expect, it } from 'vitest'
import { FloorPlanSchema, parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { datumReference, facadeDatums, floodDatum, floorsAgainstDatums, floorsBelowFlood, planDatums } from '../datums'
import { planFacade } from '../facade'

const wall = (id: string, floor: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 2.7, floor })
const box = (floor: string) => [wall(`${floor}-s`, floor, [0, 0], [10, 0]), wall(`${floor}-e`, floor, [10, 0], [10, 8]), wall(`${floor}-n`, floor, [10, 8], [0, 8]), wall(`${floor}-w`, floor, [0, 8], [0, 0])]
const room = (floor: string) => ({ id: `r-${floor}`, name: floor, boundary: box(floor).map((w) => w.id), floor })

const plan = (site: Record<string, unknown>, extra: Record<string, unknown> = {}): FloorPlan =>
  parseFloorPlan({
    version: '1',
    floors: [
      { id: 'b', name: 'Basement', level: -1, elevation: -3 },
      { id: 'g', name: 'Ground', level: 0 },
    ],
    walls: [...box('b'), ...box('g')],
    rooms: [room('b'), room('g')],
    openings: [],
    site,
    ...extra,
  })

const DATUMS = [
  { id: 'flood', kind: 'flood', level: -0.5, name: 'Design flood level' },
  { id: 'crown', kind: 'street-crown', level: -1.2 },
  { id: 'flood-2', kind: 'flood', level: -3.5, name: 'Old flood level' },
]

describe('named site datums (ARE-91)', () => {
  it('reads each datum, lowest first, with its level in the person\'s reference', () => {
    const p = plan({ datums: DATUMS, datumReference: { name: 'NAVD88', zero: 2.5 } })
    expect(planDatums(p).map((d) => [d.id, d.name, d.level, d.inReference])).toEqual([
      ['flood-2', 'Old flood level', -3.5, -1],
      ['crown', 'crown', -1.2, 1.3],
      ['flood', 'Design flood level', -0.5, 2],
    ])
    expect(datumReference(p)).toEqual({ name: 'NAVD88', zero: 2.5 })
    expect(floodDatum(p)?.id).toBe('flood')
  })

  it('sets every floor against each datum and finds the floors below the highest flood level', () => {
    const p = plan({ datums: DATUMS })
    const floors = floorsAgainstDatums(p)
    expect(floors.map((f) => f.floor)).toEqual(['b', 'g'])
    expect(floors[1]!.against).toEqual([{ datum: 'flood-2', above: 3.5 }, { datum: 'crown', above: 1.2 }, { datum: 'flood', above: 0.5 }])
    expect(floors[1]!.inReference).toBeNull()
    expect(floorsBelowFlood(p).map((f) => [f.floor, f.below, f.datum.id])).toEqual([['b', 2.5, 'flood']])
  })

  it('counts a building\'s pad, and holds a floor at a datum within the tolerance as at it', () => {
    const p = plan({ datums: [{ id: 'flood', kind: 'flood', level: 0.302 }] }, { buildings: [{ id: 'tower', floors: ['b', 'g'], pad: 0.3 }] })
    const ground = floorsAgainstDatums(p).find((f) => f.floor === 'g')!
    expect(ground.level).toBe(0.3)
    expect(ground.building).toBe('tower')
    expect(floorsBelowFlood(p).map((f) => f.floor)).toEqual(['b'])
  })

  it('reads a plan with no datum exactly as before', () => {
    const p = plan({})
    expect(planDatums(p)).toEqual([])
    expect(floorsAgainstDatums(p)).toEqual([])
    expect(floorsBelowFlood(p)).toEqual([])
    expect(facadeDatums(p)).toEqual({})
    expect(planFacade(p, 'south').datums).toBeUndefined()
  })

  it('carries the datums on a facade', () => {
    expect(planFacade(plan({ datums: DATUMS }), 'south').datums?.map((d) => d.id)).toEqual(['flood-2', 'crown', 'flood'])
  })

  it('refuses a datum of no known kind and a second datum with one id', () => {
    const raw = (site: Record<string, unknown>) => FloorPlanSchema.safeParse({ version: '1', walls: [], rooms: [], openings: [], site })
    expect(raw({ datums: [{ id: 'x', kind: 'tide', level: 1 }] }).success).toBe(false)
    const twice = raw({ datums: [{ id: 'x', kind: 'flood', level: 1 }, { id: 'x', kind: 'grade', level: 0 }] })
    expect(twice.success).toBe(false)
    expect(JSON.stringify(twice.error?.issues)).toContain('is the id of another datum')
    expect(raw({ datums: DATUMS, datumReference: { name: 'NAVD88', zero: 2.5 } }).success).toBe(true)
  })
})

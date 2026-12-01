/**
 * ARE-87: openings found and counted by kind, type and side through grid_fields, grid_find and
 * grid_count.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { bench } from './replay/harness'

const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 6, kind: 'exterior' as const })

/** A 20 by 10 m store, north set up the drawing, with docks on its south and east sides. */
function store(): Record<string, unknown> {
  const dock = (id: string, w: string, offset: number, extra: Record<string, unknown> = {}) => ({ id, wall: w, type: 'door', offset, width: 2.4, sill: 0, height: 3, ...extra })
  return {
    version: '1',
    units: 'm',
    walls: [wall('s', [0, 0], [20, 0]), wall('e', [20, 0], [20, 10]), wall('n', [20, 10], [0, 10]), wall('w', [0, 10], [0, 0])],
    rooms: [{ id: 'store', name: 'Store', use: 'storage', boundary: ['s', 'e', 'n', 'w'] }],
    types: { doors: [{ id: 'dd', name: 'Dock door', kind: 'roller' }, { id: 'gd', name: 'Garage door', kind: 'garage' }] },
    openings: [
      dock('d1', 's', 1, { doorType: 'dd' }),
      dock('d2', 's', 5, { doorType: 'dd' }),
      dock('d3', 's', 9, { doorType: 'dd' }),
      dock('d4', 'e', 2, { doorType: 'gd' }),
      dock('d5', 'e', 6, { kind: 'sliding' }),
      dock('d6', 'n', 3),
      { id: 'w1', wall: 'n', type: 'window', offset: 10, width: 1.2, sill: 1, height: 1 },
    ],
  }
}

describe('openings by kind, type and side (ARE-87)', () => {
  const b = bench({ 'store.json': store() })
  afterAll(() => b.close())
  const groups = (data: Record<string, unknown> | undefined): Record<string, number> =>
    Object.fromEntries((data!['groups'] as { value: unknown; count: number }[]).map((g) => [String(g.value), g.count]))

  it('lists the three fields for doors and windows', async () => {
    const reply = await b.call('grid_fields', { plan: 'store.json', kind: ['door'] })
    expect(reply.isError).toBe(false)
    const names = (reply.data!['fields'] as { name: string }[]).map((f) => f.name)
    expect(names).toEqual(expect.arrayContaining(['opening kind', 'opening type', 'side']))
  })

  it('counts doors by kind, the kind a type fills included', async () => {
    const reply = await b.call('grid_count', { plan: 'store.json', kind: ['door'], by: 'opening kind' })
    expect(reply.isError).toBe(false)
    expect(groups(reply.data)).toEqual({ roller: 3, garage: 1, sliding: 1, null: 1 })
  })

  it('counts doors by type name, and by the words door type and door kind', async () => {
    const byType = await b.call('grid_count', { plan: 'store.json', kind: ['door'], by: 'door type' })
    expect(groups(byType.data)).toEqual({ 'Dock door': 3, 'Garage door': 1, null: 2 })
    const byKind = await b.call('grid_count', { plan: 'store.json', kind: ['door'], by: 'door kind' })
    expect(groups(byKind.data)).toEqual({ roller: 3, garage: 1, sliding: 1, null: 1 })
  })

  it('finds the garage doors and the dock doors by kind and type', async () => {
    const garage = await b.call('grid_find', { plan: 'store.json', where: ['opening kind = garage'], fields: ['opening type', 'side'] })
    expect(garage.data!['rows']).toEqual([expect.objectContaining({ id: 'd4', 'opening type': 'Garage door', side: 'east' })])
    const docks = await b.call('grid_find', { plan: 'store.json', where: ['opening type = dock door'] })
    expect((docks.data!['rows'] as { id: string }[]).map((r) => r.id)).toEqual(['d1', 'd2', 'd3'])
  })

  it('counts openings by the side of the building, with their ids for a colour view', async () => {
    const reply = await b.call('grid_count', { plan: 'store.json', kind: ['door'], by: 'side' })
    expect(groups(reply.data)).toEqual({ north: 1, south: 3, east: 2 })
    const south = (reply.data!['groups'] as { value: string; ids: string[] }[]).find((g) => g.value === 'south')!
    expect(south.ids).toEqual(['d1', 'd2', 'd3'])
    expect(reply.data!['view']).toBeDefined()
  })

  it('counts by wall beside side, and leaves a window out when asked for doors', async () => {
    const reply = await b.call('grid_count', { plan: 'store.json', kind: ['door'], by: 'wall' })
    expect(groups(reply.data)).toEqual({ s: 3, e: 2, n: 1 })
  })
})

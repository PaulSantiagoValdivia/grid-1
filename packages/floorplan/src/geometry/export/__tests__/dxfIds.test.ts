import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../../../types/floorplan'
import { exportPlan } from '../../../export/planExport'
import { DXF_LAYERS, DXF_ROOM_TAG } from '../dxf'
import { dxfProblems, gridPartOf, modelEntities, readDxf, valueOf, type DxfObject } from './dxf-reader'

/** CMD-62: every thing that draws a part names it, and an unchanged part keeps its handle. */

const wall = (id: string, start: [number, number], end: [number, number], kind: 'exterior' | 'interior' = 'exterior') => ({ id, start, end, thickness: 0.2, height: 2.7, kind })

/** Two rooms side by side, a door between them, a window, an item and a room with facts. */
function plan(): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [
      wall('south', [0, 0], [4, 0]),
      wall('south-east', [4, 0], [8, 0]),
      wall('east', [8, 0], [8, 3]),
      wall('north-east', [8, 3], [4, 3]),
      wall('north', [4, 3], [0, 3]),
      wall('west', [0, 3], [0, 0]),
      wall('middle', [4, 0], [4, 3], 'interior')
    ],
    rooms: [
      { id: 'kitchen', name: 'Kitchen', boundary: ['south', 'middle', 'north', 'west'], properties: { paint: 'white' } },
      { id: 'study', name: 'Study', boundary: ['south-east', 'east', 'north-east', 'middle'] }
    ],
    openings: [
      { id: 'door-1', wall: 'middle', type: 'door', offset: 1, width: 0.9, sill: 0, height: 2.1, hinge: 'start', swing: 'left' },
      { id: 'window-1', wall: 'north', type: 'window', offset: 1, width: 1.2, sill: 0.9, height: 1.2 }
    ],
    items: [{ id: 'wc', kind: 'toilet', at: [1, 1], size: [0.4, 0.65], height: 0.4, turn: 0 }]
  } as unknown as FloorPlan
}

/** The same building after three edits: a room renamed, a shed added and a window put in the shed. */
function edited(): FloorPlan {
  const before = plan()
  return {
    ...before,
    walls: [...before.walls, wall('shed-south', [20, 0], [23, 0]), wall('shed-east', [23, 0], [23, 3]), wall('shed-north', [23, 3], [20, 3]), wall('shed-west', [20, 3], [20, 0])],
    rooms: [
      before.rooms[0]!,
      { ...before.rooms[1]!, name: 'Library' },
      { id: 'shed', name: 'Shed', boundary: ['shed-south', 'shed-east', 'shed-north', 'shed-west'] }
    ],
    openings: [...before.openings, { id: 'a-window', wall: 'shed-east', type: 'window', offset: 1, width: 0.8, sill: 0.9, height: 1.2 }]
  } as unknown as FloorPlan
}

const dxfOf = (of: FloorPlan): string => exportPlan(of, 'dxf', { projectId: 'p', projectName: 'plan', now: new Date(0) }).data as string

const naming = (dxf: string, kind: string, id: string): DxfObject[] =>
  modelEntities(dxf).filter((e) => {
    const part = gridPartOf(e)
    return part !== null && part.kind === kind && part.ids.includes(id)
  })

/** Each thing as its handle, type, part and layer, so two files can be set against each other. */
const handlesOf = (dxf: string, kind: string, id: string): string[] => naming(dxf, kind, id).map((e) => `${e.type} ${e.layer} ${e.handle}`).sort()

describe('Grid ids in the DXF (CMD-62)', () => {
  const dxf = dxfOf(plan())

  it('holds together, with Grid declared as an application', () => {
    expect(dxfProblems(dxf)).toEqual([])
    expect(readDxf(dxf).tables.get('APPID')!.records.map((r) => valueOf(r, 2))).toEqual(['ACAD', 'GRID'])
  })

  it('names each room, door, window and item on what draws it', () => {
    const types = (kind: string, id: string): string[] => naming(dxf, kind, id).map((e) => `${e.type} ${e.layer}`).sort()
    expect(types('room', 'kitchen')).toEqual([`INSERT ${DXF_LAYERS.roomTags}`, `LWPOLYLINE ${DXF_LAYERS.rooms}`, `TEXT ${DXF_LAYERS.facts}`])
    expect(types('door', 'door-1')).toEqual([`INSERT ${DXF_LAYERS.doors}`])
    expect(types('window', 'window-1')).toEqual([`INSERT ${DXF_LAYERS.windows}`])
    expect(types('item', 'wc')).toEqual([`INSERT ${DXF_LAYERS.fixtures}`])
  })

  it('names every wall on an outline and a fill, and only walls that run along each', () => {
    for (const { id } of plan().walls) {
      expect(naming(dxf, 'wall', id).map((e) => e.type), id).toContain('LWPOLYLINE')
      expect(naming(dxf, 'wall', id).map((e) => e.type), id).toContain('HATCH')
    }
    // The inside wall is on a layer of its own, so its outlines name it alone, and the outside
    // walls' outlines do not name it.
    for (const e of modelEntities(dxf, 'LWPOLYLINE')) {
      const part = gridPartOf(e)
      if (part?.kind !== 'wall') continue
      expect(part.ids.includes('middle'), part.ids.join()).toBe(e.layer === DXF_LAYERS.wallInterior)
      if (e.layer === DXF_LAYERS.wallInterior) expect(part.ids).toEqual(['middle'])
    }
  })

  it('names on a ring only the walls with a face along it', () => {
    // With no door, the two inside faces are two rings: each names the walls round its own room.
    const closed = { ...plan(), walls: plan().walls.map((w) => ({ ...w, kind: 'exterior' as const })), openings: [] }
    const rings = modelEntities(dxfOf(closed), 'LWPOLYLINE').flatMap((e) => (gridPartOf(e)?.kind === 'wall' ? [gridPartOf(e)!.ids.join()] : []))
    expect(rings.sort()).toEqual([
      'east,middle,north-east,south-east',
      'east,north,north-east,south,south-east,west',
      'middle,north,south,west'
    ])
  })

  it('leaves nothing that draws a part unnamed', () => {
    const unnamed = modelEntities(dxf).filter((e) => !['ATTRIB', 'SEQEND', 'DIMENSION'].includes(e.type) && e.layer !== DXF_LAYERS.labels && gridPartOf(e) === null)
    expect(unnamed.map((e) => `${e.type} ${e.layer}`)).toEqual([])
  })
})

describe('handles that stay put (CMD-62)', () => {
  const before = dxfOf(plan())
  const after = dxfOf(edited())

  it('gives the same plan the same bytes', () => {
    expect(dxfOf(plan())).toBe(before)
  })

  it('keeps every handle once and the seed past them after an edit', () => {
    expect(dxfProblems(after)).toEqual([])
  })

  it('keeps the handles of the parts an edit did not touch', () => {
    for (const [kind, id] of [['room', 'kitchen'], ['room', 'study'], ['door', 'door-1'], ['window', 'window-1'], ['item', 'wc'], ['wall', 'west'], ['wall', 'middle']] as const) {
      expect(handlesOf(before, kind, id).length, id).toBeGreaterThan(0)
      expect(handlesOf(after, kind, id), id).toEqual(expect.arrayContaining(kind === 'wall' ? [] : handlesOf(before, kind, id)))
    }
    // No edit touched the house's walls: the outlines they make are the same things.
    expect(handlesOf(after, 'wall', 'west')).toEqual(handlesOf(before, 'wall', 'west'))
  })

  it('keeps the attributes of an untouched insert, the blocks and the tables', () => {
    const handles = (dxf: string): Map<string, string> => {
      const doc = readDxf(dxf)
      const out = new Map<string, string>()
      for (const b of doc.blocks) if (!b.name.startsWith('*')) out.set(`block ${b.name}`, [b.begin, ...b.entities].map((e) => e.handle).join())
      for (const t of doc.tables.values()) for (const r of t.records) if (!(valueOf(r, 2) ?? '').startsWith('*D')) out.set(`${t.name} ${valueOf(r, 2)}`, r.handle)
      let insert = ''
      for (const e of doc.entities) {
        if (e.type === 'INSERT') insert = e.handle
        if (e.type === 'ATTRIB') out.set(`attribute ${insert} ${valueOf(e, 2)}`, e.handle)
      }
      return out
    }
    const now = handles(after)
    for (const [name, handle] of handles(before)) expect(now.get(name), name).toBe(handle)
  })

  it('keeps an unchanged dimension its handle and its block', () => {
    const dimensions = (dxf: string): Map<string, string> => new Map(modelEntities(dxf, 'DIMENSION').map((e) => [`${valueOf(e, 13)},${valueOf(e, 23)};${valueOf(e, 14)},${valueOf(e, 24)};${valueOf(e, 10)},${valueOf(e, 20)}`, `${e.handle} ${valueOf(e, 2)}`]))
    const now = dimensions(after)
    const kept = [...dimensions(before)].filter(([measured]) => now.has(measured))
    expect(kept.length).toBeGreaterThan(0)
    for (const [measured, held] of kept) expect(now.get(measured), measured).toBe(held)
  })

  it('does not hang a handle on what else the file holds', () => {
    const without = dxfOf({ ...plan(), items: [] })
    expect(handlesOf(without, 'door', 'door-1')).toEqual(handlesOf(before, 'door', 'door-1'))
    expect(modelEntities(without, 'INSERT').some((e) => valueOf(e, 2) === DXF_ROOM_TAG.block)).toBe(true)
  })

  it('keeps a floor its handles when a floor is added below it', () => {
    const upper = (of: FloorPlan, floors: unknown[]): FloorPlan => ({ ...of, floors } as unknown as FloorPlan)
    const ground = { id: 'ground', name: 'Ground', level: 0 }
    const onGround = (of: FloorPlan): FloorPlan => ({ ...of, walls: of.walls.map((w) => ({ ...w, floor: 'ground' })), rooms: of.rooms.map((r) => ({ ...r, floor: 'ground' })) } as unknown as FloorPlan)
    const one = dxfOf(upper(onGround(plan()), [ground]))
    const base = onGround(plan())
    const two = dxfOf(upper({ ...base, walls: [...base.walls, { ...wall('cellar', [0, 0], [4, 0]), floor: 'cellar' }] } as unknown as FloorPlan, [{ id: 'cellar', name: 'Cellar', level: -1 }, ground]))
    expect(handlesOf(two, 'room', 'kitchen')).toEqual(handlesOf(one, 'room', 'kitchen'))
    expect(dxfProblems(two)).toEqual([])
  })
})

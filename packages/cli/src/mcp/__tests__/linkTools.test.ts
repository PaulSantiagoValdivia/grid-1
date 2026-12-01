/**
 * LVL-37: typical floors and unit types named with grid_link, and every change tool's change made
 * on each copy: a lift shaft moved on one floor moves on all, a core linked through floors moves
 * as one, a door changed in one unit changes in its mirrored twin, a copy changed apart or kept as
 * its own is left, and one unit taken out of one copied floor stays on the others.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

type Part = Record<string, unknown>
type Plan = Record<string, unknown>
type P = [number, number]

const wall = (id: string, start: P, end: P, floor: string, kind = 'exterior', thickness = 0.2): Part => ({ id, start, end, thickness, height: 2.7, kind, floor })

/**
 * Three floors, each an office and a lift shaft apart from it with a door, and a WC in the office;
 * the ids of floor f2's and f3's parts start with their floor, as a copied floor's do.
 */
function tower(): Plan {
  const walls: Part[] = []
  const rooms: Part[] = []
  const openings: Part[] = []
  const items: Part[] = []
  for (const f of ['f1', 'f2', 'f3']) {
    const p = (id: string): string => (f === 'f1' ? id : `${f}-${id}`)
    walls.push(wall(p('o-s'), [0, 0], [10, 0], f), wall(p('o-e'), [10, 0], [10, 6], f), wall(p('o-n'), [10, 6], [0, 6], f), wall(p('o-w'), [0, 6], [0, 0], f))
    walls.push(wall(p('l-s'), [12, 0], [14, 0], f), wall(p('l-e'), [14, 0], [14, 2], f), wall(p('l-n'), [14, 2], [12, 2], f), wall(p('l-w'), [12, 2], [12, 0], f))
    rooms.push({ id: p('office'), name: 'Office', use: 'office', floor: f, boundary: [p('o-s'), p('o-e'), p('o-n'), p('o-w')] })
    rooms.push({ id: p('lift'), name: 'Lift', use: 'lift', floor: f, boundary: [p('l-s'), p('l-e'), p('l-n'), p('l-w')] })
    openings.push({ id: p('d-lift'), wall: p('l-s'), type: 'door', offset: 0.5, width: 0.9, sill: 0, height: 2.1 })
    openings.push({ id: p('d-office'), wall: p('o-s'), type: 'door', offset: 1, width: 0.9, sill: 0, height: 2.1, hinge: 'start', swing: 'left' })
    items.push({ id: p('wc'), kind: 'toilet', at: [9.5, 5.5], size: [0.4, 0.65], height: 0.8, floor: f })
  }
  return {
    version: '1',
    units: 'm',
    floors: [{ id: 'f1', name: 'Level 1', level: 0 }, { id: 'f2', name: 'Level 2', level: 1 }, { id: 'f3', name: 'Level 3', level: 2 }],
    walls,
    rooms,
    openings,
    items,
  }
}

/** Two studios side by side on one floor, the second the first's mirror image east-west. */
function studios(): Plan {
  const walls = [
    wall('a-s', [0, 0], [4, 0], 'g'), wall('mid', [4, 0], [4, 5], 'g', 'interior'), wall('a-n', [4, 5], [0, 5], 'g'), wall('a-w', [0, 5], [0, 0], 'g'),
    wall('b-s', [4, 0], [8, 0], 'g'), wall('b-e', [8, 0], [8, 5], 'g'), wall('b-n', [8, 5], [4, 5], 'g'),
  ]
  return {
    version: '1',
    units: 'm',
    floors: [{ id: 'g', name: 'Ground', level: 0 }],
    walls,
    rooms: [
      { id: 'room-a', name: 'Studio A', use: 'living', floor: 'g', boundary: ['a-s', 'mid', 'a-n', 'a-w'] },
      { id: 'room-b', name: 'Studio B', use: 'living', floor: 'g', boundary: ['b-s', 'b-e', 'b-n', 'mid'] },
    ],
    openings: [
      // A's door 1 m from its west corner; B's, mirrored, 1 m from its east corner.
      { id: 'door-a', wall: 'a-s', type: 'door', offset: 0.9, width: 0.9, sill: 0, height: 2.1, hinge: 'start', swing: 'left' },
      { id: 'door-b', wall: 'b-s', type: 'door', offset: 2.2, width: 0.9, sill: 0, height: 2.1, hinge: 'end', swing: 'left' },
    ],
  }
}

let b: Bench
const file = (name: string): Plan => JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Plan
const list = (plan: Plan, key: string): Part[] => (plan[key] as Part[] | undefined) ?? []
const byId = (plan: Plan, key: string, id: string): Part | undefined => list(plan, key).find((p) => p['id'] === id)
async function call(name: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(name, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(name: string, args: Record<string, unknown>): Promise<string> {
  const reply = await b.call(name, args)
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

beforeAll(() => {
  b = bench({ 'tower.json': tower(), 'studios.json': studios() })
})
afterAll(() => b.close())

describe('grid_link: typical floors', () => {
  it('names a typical floor over a range of floors, by id or by name', async () => {
    const reply = await call('grid_link', { plan: 'tower.json', action: 'floors', name: 'Typical office floor', floors: 'f1-Level 3', out: 'typical.json' })
    expect(file('typical.json')['floorTypes']).toEqual([{ id: 'typical-office-floor', name: 'Typical office floor', floors: ['f1', 'f2', 'f3'] }])
    expect(reply.text).toContain('3 floors')
  })

  it('refuses a range that names no floor, naming the floors there are', async () => {
    const text = await refused('grid_link', { plan: 'tower.json', action: 'floors', floors: 'l04-l33', out: 'no.json' })
    expect(text).toContain('"l04-l33"')
    expect(text).toContain('"f1"')
  })

  it('moves the lift shaft on every floor when it is moved on one', async () => {
    const reply = await call('grid_move', { plan: 'typical.json', ids: ['f2-lift'], dx: 1, out: 'lift-moved.json' })
    const plan = file('lift-moved.json')
    for (const id of ['l-s', 'f2-l-s', 'f3-l-s']) expect(byId(plan, 'walls', id)!['start'], id).toEqual([13, 0])
    // The office stays where it was, and the door stays in its wall.
    expect(byId(plan, 'walls', 'f3-o-s')!['start']).toEqual([0, 0])
    expect(byId(plan, 'openings', 'f3-d-lift')!['offset']).toBe(0.5)
    expect(reply.text).toContain('Made on the copies too')
  })

  it('changes a door on every floor, and moves a fixture on every floor', async () => {
    await call('grid_change_opening', { plan: 'typical.json', opening: 'd-office', width: 1.2, keep: 'start', out: 'wider.json' })
    const plan = file('wider.json')
    for (const id of ['d-office', 'f2-d-office', 'f3-d-office']) expect(byId(plan, 'openings', id)!['width'], id).toBe(1.2)
    await call('grid_move_item', { plan: 'typical.json', id: 'f3-wc', dx: 0, dy: -4.5, out: 'wc.json' })
    const moved = file('wc.json')
    for (const id of ['wc', 'f2-wc', 'f3-wc']) expect(byId(moved, 'items', id)!['at'], id).toEqual([9.5, 1])
  })

  it('adds a window on every floor, and splits a room on every floor, each part with an id of its floor', async () => {
    await call('grid_add_opening', { plan: 'typical.json', type: 'window', room: 'f2-office', side: 'north', out: 'windows.json' })
    const windows = list(file('windows.json'), 'openings').filter((o) => o['type'] === 'window')
    expect(windows.map((o) => o['wall']).sort()).toEqual(['f2-o-n', 'f3-o-n', 'o-n'])
    expect(new Set(windows.map((o) => o['offset'])).size).toBe(1)
    await call('grid_split_room', { plan: 'typical.json', room: 'office', side: 'east', size: 3, new_room: 'meeting', new_name: 'Meeting', new_use: 'meeting', out: 'split.json' })
    const plan = file('split.json')
    const meetings = list(plan, 'rooms').filter((r) => r['name'] === 'Meeting')
    expect(meetings.map((r) => [r['id'], r['floor']]).sort()).toEqual([['f2-meeting', 'f2'], ['f3-meeting', 'f3'], ['meeting', 'f1']])
    const offices = ['office', 'f2-office', 'f3-office'].map((id) => (byId(plan, 'rooms', id)!['boundary'] as string[]).length)
    expect(new Set(offices).size).toBe(1)
  })

  it('leaves a copy changed apart, and says it did', async () => {
    const plan = file('typical.json')
    for (const id of ['f2-l-s', 'f2-l-e', 'f2-l-n', 'f2-l-w']) {
      const w = byId(plan, 'walls', id)!
      w['start'] = [(w['start'] as P)[0], (w['start'] as P)[1] + 0.5]
      w['end'] = [(w['end'] as P)[0], (w['end'] as P)[1] + 0.5]
    }
    b.write('apart.json', plan)
    const reply = await call('grid_move', { plan: 'apart.json', ids: ['lift'], dx: 1, out: 'apart-moved.json' })
    const after = file('apart-moved.json')
    expect(byId(after, 'walls', 'f3-l-s')!['start']).toEqual([13, 0])
    expect(byId(after, 'walls', 'f2-l-s')!['start']).toEqual([12, 0.5])
    expect(reply.text).toContain('Not made on')
    expect(reply.text).toContain('f2')
  })

  it('keeps a room as one floor\'s own, and shares it again', async () => {
    await call('grid_link', { plan: 'typical.json', action: 'own', id: 'typical-office-floor', parts: ['f3-lift'], out: 'own.json' })
    const own = file('own.json')['floorTypes'] as Array<{ own?: string[] }>
    expect(own[0]!.own).toEqual(expect.arrayContaining(['f3-lift', 'f3-l-s', 'f3-d-lift']))
    await call('grid_move', { plan: 'own.json', ids: ['lift'], dx: 1, out: 'own-moved.json' })
    const after = file('own-moved.json')
    expect(byId(after, 'walls', 'f2-l-s')!['start']).toEqual([13, 0])
    expect(byId(after, 'walls', 'f3-l-s')!['start']).toEqual([12, 0])
    await call('grid_link', { plan: 'own.json', action: 'share', id: 'typical-office-floor', parts: ['f3-lift'], out: 'shared.json' })
    expect((file('shared.json')['floorTypes'] as Array<{ own?: string[] }>)[0]!.own).toBeUndefined()
  })

  it('links a core of named rooms through the floors, and moves it as one', async () => {
    await call('grid_link', { plan: 'tower.json', action: 'floors', id: 'core', name: 'Core', floors: 'all', rooms: ['lift'], out: 'core.json' })
    expect((file('core.json')['floorTypes'] as Array<{ rooms?: string[] }>)[0]!.rooms).toEqual(['lift'])
    await call('grid_move', { plan: 'core.json', ids: ['lift'], dy: 0.5, out: 'core-moved.json' })
    const plan = file('core-moved.json')
    for (const id of ['l-s', 'f2-l-s', 'f3-l-s']) expect(byId(plan, 'walls', id)!['start'], id).toEqual([12, 0.5])
    // Only the core: the office's door is not a typical part, so changing it stays on its floor.
    await call('grid_change_opening', { plan: 'core.json', opening: 'd-office', width: 1.2, keep: 'start', out: 'core-door.json' })
    expect(byId(file('core-door.json'), 'openings', 'f2-d-office')!['width']).toBe(0.9)
  })

  it('takes one room out of one copied floor, and the other floors keep theirs', async () => {
    const reply = await call('grid_link', { plan: 'typical.json', action: 'remove', rooms: ['lift'], floors: 'Level 3', out: 'removed.json' })
    const plan = file('removed.json')
    expect(byId(plan, 'rooms', 'f3-lift')).toBeUndefined()
    expect(byId(plan, 'walls', 'f3-l-s')).toBeUndefined()
    expect(byId(plan, 'openings', 'f3-d-lift')).toBeUndefined()
    expect(byId(plan, 'rooms', 'lift')).toBeDefined()
    expect(byId(plan, 'rooms', 'f2-lift')).toBeDefined()
    expect(reply.text).toContain('Took out 1 rooms')
    // A later change to the lift reaches the floors that still have it, and says f3 has none.
    const moved = await call('grid_move', { plan: 'removed.json', ids: ['lift'], dx: 1, out: 'removed-moved.json' })
    expect(byId(file('removed-moved.json'), 'walls', 'f2-l-s')!['start']).toEqual([13, 0])
    expect(moved.text).toContain('Not made on')
  })

  it('forgets a type and keeps every part, so a change stays on its floor', async () => {
    await call('grid_link', { plan: 'typical.json', action: 'unlink', id: 'typical-office-floor', out: 'unlinked.json' })
    expect(file('unlinked.json')['floorTypes']).toBeUndefined()
    await call('grid_move', { plan: 'unlinked.json', ids: ['lift'], dx: 1, out: 'unlinked-moved.json' })
    expect(byId(file('unlinked-moved.json'), 'walls', 'f2-l-s')!['start']).toEqual([12, 0])
  })
})

describe('grid_link: unit types', () => {
  it('names a unit type from its placements, the second mirrored', async () => {
    await call('grid_link', { plan: 'studios.json', action: 'unit', name: 'Studio', placements: ['a: room-a', 'b: room-b mirror east-west'], out: 'unit.json' })
    expect(file('unit.json')['unitTypes']).toEqual([{ id: 'studio', name: 'Studio', placements: [{ id: 'a', floor: 'g', rooms: ['room-a'] }, { id: 'b', floor: 'g', rooms: ['room-b'], mirror: 'east-west' }] }])
  })

  it('refuses a placement written otherwise, and a room in two placements', async () => {
    expect(await refused('grid_link', { plan: 'studios.json', action: 'unit', placements: ['a room-a', 'b: room-b'], out: 'no.json' })).toContain('<id>: <room>')
    expect(await refused('grid_link', { plan: 'studios.json', action: 'unit', placements: ['a: room-a', 'b: room-a'], out: 'no.json' })).toContain('"room-a"')
  })

  it('moves a door in one studio, and its mirrored twin moves the mirrored way', async () => {
    await call('grid_change_opening', { plan: 'unit.json', opening: 'door-a', from: 'start', distance: 0.5, out: 'unit-door.json' })
    const plan = file('unit-door.json')
    expect(byId(plan, 'openings', 'door-a')!['offset']).toBeCloseTo(0.5, 6)
    // B's door keeps 0.5 m from its east corner: its wall runs west to east, 4 m long.
    expect(byId(plan, 'openings', 'door-b')!['offset']).toBeCloseTo(4 - 0.5 - 0.9 + 0, 2)
  })

  it('adds a window to one studio, and its mirrored twin gets the mirrored window', async () => {
    await call('grid_add_opening', { plan: 'unit.json', type: 'window', room: 'room-a', side: 'north', from: 'west', distance: 0.5, width: 1.2, out: 'unit-window.json' })
    const windows = list(file('unit-window.json'), 'openings').filter((o) => o['type'] === 'window')
    expect(windows.map((o) => o['wall']).sort()).toEqual(['a-n', 'b-n'])
    // Both walls run east to west: A's from x 4, its window 0.5 m from A's west face (x 0.1); B's
    // from x 8, its window 0.5 m from B's east face (x 7.9).
    const a = windows.find((o) => o['wall'] === 'a-n')!
    const b2 = windows.find((o) => o['wall'] === 'b-n')!
    expect(4 - (a['offset'] as number) - 1.2).toBeCloseTo(0.6, 6)
    expect(b2['offset'] as number).toBeCloseTo(0.6, 6)
  })

  it('takes one placement out with its walls and door, and leaves the unit type its other placement', async () => {
    await call('grid_link', { plan: 'unit.json', action: 'remove', id: 'studio', placement: 'b', out: 'one-studio.json' })
    const plan = file('one-studio.json')
    expect(byId(plan, 'rooms', 'room-b')).toBeUndefined()
    expect(byId(plan, 'walls', 'b-e')).toBeUndefined()
    expect(byId(plan, 'walls', 'mid')).toBeDefined()
    expect(byId(plan, 'openings', 'door-b')).toBeUndefined()
    expect((file('one-studio.json')['unitTypes'] as Array<{ placements: unknown[] }>)[0]!.placements).toHaveLength(1)
  })
})

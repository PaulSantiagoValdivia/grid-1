/**
 * ARE-119: a nursery's brief: fixtures per room, a door from each group room to the garden, a
 * highest window sill for the group rooms, and the children each room is for with the area per
 * child and one WC per so many children.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import type { BriefLine } from '../lines'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

/** A hall, two group rooms north of it, a toilet room south of it and a garden north of the group rooms, with a door from Group 1 only. */
function nursery(): unknown {
  const text = [
    'walls outside 0.3 inside 0.1 height 2.6',
    'room hall "Hall" corridor 10 x 2 at 0,0',
    'room g1 "Group 1" classroom 5 x 4 at 0,2.1',
    'room g2 "Group 2" classroom 4.9 x 4 east of g1',
    'room wc "Toilets" toilet 3 x 2 at 0,-2.1',
    'room garden "Garden" - 10 x 3 at 0,6.4 outdoor garden',
    'door d-in in hall east, centred, 1 wide',
    'door d1 between hall and g1, centred, 0.9 wide',
    'door d2 between hall and g2, centred, 0.9 wide',
    'door d3 between hall and wc, centred, 0.9 wide',
    'door dg between g1 and garden, centred, 0.9 wide',
    'window w1 in g1 west, centred, 1.2 wide, sill 0.4',
    'window w2 in g2 east, centred, 1.2 wide, sill 0.9',
    'item t1 wc in wc against south, at west',
    'item t2 wc in wc against south, at east',
    'item b1 basin in wc against west',
    '',
  ].join('\n')
  const compiled = compileRoomsText(text)
  expect(compiled.problems.map((p) => p.message)).toEqual([])
  return compiled.plan
}

const SAID = { level: 'must', source: 'given', quote: 'for the children' }

async function write(brief: Record<string, unknown>): Promise<{ lines: BriefLine[]; refused: { where: string; problem: string }[]; text: string; isError: boolean }> {
  b = bench({ 'p.json': nursery() })
  const reply = await b.call('grid_write_brief', { plan: 'p.json', brief })
  const data = (reply.data ?? {}) as { lines?: BriefLine[]; refused?: { where: string; problem: string }[] }
  return { lines: data.lines ?? [], refused: data.refused ?? [], text: reply.text, isError: reply.isError === true }
}

const about = (lines: readonly BriefLine[], word: string): BriefLine[] => lines.filter((l) => l.text.includes(word))

describe('ARE-119: fixtures in each room', () => {
  it('counts each kind in the room, WC read as a toilet, met and missed', async () => {
    const { lines, isError, text } = await write({ rooms: [{ name: 'Toilets', items: [{ kind: 'WC', count: 2 }, { kind: 'basin', at_least: 3 }], ...SAID }] })
    expect(isError, text).toBe(false)
    const [toilets] = about(lines, 'toilets')
    expect(toilets!.state).toBe('met')
    expect(toilets!.text).toContain('"Toilets" toilets asked 2, drawn 2')
    const [basins] = about(lines, 'basins')
    expect(basins!.state).toBe('missed')
    expect(basins!.asked).toBe('at least 3')
    expect(basins!.drawn).toBe('1')
    expect(basins!.where).toBe('rooms[0]')
    // No bare "asked for, drawn" line when the wish asks something of the room.
    expect(lines.filter((l) => l.where === 'rooms[0]')).toHaveLength(2)
  })

  it('keeps the items in the brief file as written, the kind as Grid reads it', async () => {
    await write({ rooms: [{ name: 'Toilets', items: [{ kind: 'WC', count: 3 }], ...SAID }] })
    const kept = JSON.parse(readFileSync(join(b!.folder, 'p.brief.json'), 'utf8')) as { rooms: { items: unknown }[] }
    expect(kept.rooms[0]!.items).toEqual([{ kind: 'toilet', count: 3 }])
  })
})

describe('ARE-119: a door to a named outdoor space', () => {
  it('is met for the group room with a garden door and missed for the one without', async () => {
    const { lines } = await write({ rooms: [{ use: 'classroom', door_to: 'Garden', ...SAID }] })
    const doors = about(lines, 'door to "Garden"')
    expect(doors).toHaveLength(2)
    const one = doors.find((l) => l.text.includes('"Group 1"'))!
    const two = doors.find((l) => l.text.includes('"Group 2"'))!
    expect(one.state).toBe('met')
    expect(one.text).toContain('door "dg"')
    expect(one.parts).toContainEqual({ kind: 'opening', id: 'dg' })
    expect(two.state).toBe('missed')
    expect(two.text).toContain('none is drawn straight between them')
  })

  it('says so when no room carries the name, and avoid is met with no door', async () => {
    const { lines } = await write({ rooms: [{ name: 'Group 2', door_to: 'Yard', ...SAID }, { name: 'Group 2', door_to: 'Garden', level: 'avoid', source: 'assumed' }] })
    expect(about(lines, '"Yard"')[0]!.text).toContain('no other room on its floor is named "Yard"')
    expect(about(lines, '"Yard"')[0]!.state).toBe('missed')
    expect(about(lines, 'door to "Garden"')[0]!.state).toBe('met')
  })
})

describe('ARE-119: the people a room is for', () => {
  it('measures the net area per person in each room', async () => {
    const { lines } = await write({ rooms: [{ name: 'Group 1', occupants: 10, area_per_occupant: 1.5, ...SAID }, { name: 'Group 1', occupants: 10, area_per_occupant: 3, ...SAID }] })
    const per = about(lines, 'net area per person')
    expect(per).toHaveLength(2)
    expect(per[0]!.state).toBe('met')
    expect(per[0]!.drawn).toBe('2.00')
    expect(per[1]!.state).toBe('missed')
    expect(per[1]!.text).toContain('for 10 people, drawn 2.00 m² (20.00 m² in all)')
  })

  it('counts one fixture per so many people in the whole plan against all the rooms\' people', async () => {
    const { lines } = await write({ rooms: [
      { use: 'classroom', occupants: 10, items: [{ kind: 'wc', per_occupants: 10 }], ...SAID },
      { use: 'classroom', occupants: 10, items: [{ kind: 'wc', per_occupants: 5 }], ...SAID },
    ] })
    const ratios = about(lines, 'in the whole plan')
    expect(ratios).toHaveLength(2)
    expect(ratios[0]!.state).toBe('met')
    expect(ratios[0]!.text).toContain('for 2 rooms of 10 people, 20 in all: at least 2, drawn 2')
    expect(ratios[1]!.state).toBe('missed')
    expect(ratios[1]!.asked).toBe('at least 4')
  })

  it('refuses a ratio or an area per person with no occupants, an unknown kind, and a count with a ratio', async () => {
    const { refused } = await write({ rooms: [
      { name: 'Group 1', area_per_occupant: 3, ...SAID },
      { name: 'Toilets', items: [{ kind: 'potty', count: 3 }], ...SAID },
      { name: 'Toilets', items: [{ kind: 'wc', count: 3, per_occupants: 10 }], ...SAID },
      { name: 'Toilets', items: [{ kind: 'wc', count: 3 }], ...SAID },
    ] })
    expect(refused.map((r) => r.where)).toEqual(['rooms[0]', 'rooms[1]', 'rooms[2]'])
    expect(refused[0]!.problem).toContain('gives occupants')
    expect(refused[1]!.problem).toContain('kind of fixture Grid holds')
    expect(refused[2]!.problem).toContain('one of the two')
  })
})

describe('ARE-119: the highest window sill', () => {
  it('is missed by a window above it in the rooms it is for, and met by the rest', async () => {
    const { lines } = await write({ figures: { window_sill: { value: 0.4, uses: ['classroom'], ...SAID } } })
    const sills = lines.filter((l) => l.wish === 'window_sill')
    expect(sills).toHaveLength(1)
    expect(sills[0]!.state).toBe('missed')
    expect(sills[0]!.text).toContain('window "w2" ("Group 2", outside) window sill asked at most 0.4, drawn 0.90 m above its floor.')
    expect(sills[0]!.parts).toEqual([{ kind: 'opening', id: 'w2' }])
    const met = await write({ figures: { window_sill: { value: 0.4, rooms: ['Group 1'], ...SAID } } })
    expect(met.lines.filter((l) => l.wish === 'window_sill').map((l) => l.state)).toEqual(['met'])
  })

  it('takes 0, a window down to the floor', async () => {
    const { lines, refused } = await write({ figures: { window_sill: { value: 0, ...SAID } } })
    expect(refused).toEqual([])
    expect(lines.filter((l) => l.wish === 'window_sill' && l.state === 'missed')).toHaveLength(2)
  })
})

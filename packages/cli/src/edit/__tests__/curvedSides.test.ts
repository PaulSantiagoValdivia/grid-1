import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan, type Wall } from '@ongrid/floorplan/types/floorplan'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { surveyPlan } from '../../quantities/survey'

/**
 * WRT-91: the room edits work along the straight walls of a plan that has curved ones, and carry
 * a curved wall that lies wholly on one side of the change: a house with a curved bay on its
 * south front, a nave with an apse on its east wall, a round pavilion west of a hall. A curve the
 * change would cut or bend is still refused by name, and nothing is written.
 */

const written = (text: string): FloorPlan => {
  const result = compileRoomsText(text)
  if (result.plan === null) throw new Error(JSON.stringify(result))
  return parseFloorPlan(result.plan)
}

const HOUSE = written([
  'walls outside 0.3 inside 0.1 height 2.6',
  'room living "Living" living 5 x 4 at 0,0',
  'room dining "Dining" living 4 x 4 east of living',
  'room kitchen "Kitchen" kitchen 4 x 3 north of dining',
  'room study "Study" study 5 x 3 north of living',
  'bay in living south, 2.4 wide, 0.9 deep, curved, windows 1',
  'door d1 between living and dining, centred, 0.9 wide',
  'door d2 between dining and kitchen, centred, 0.9 wide',
  'door d3 between living and study, centred, 0.9 wide',
].join('\n'))

const MUSEUM = written([
  'walls outside 0.3 inside 0.15 height 4',
  'room nave "Nave" gallery 20 x 10 at 0,0',
  'room apse "Apse" gallery arc 180 east of nave',
  'room shop "Shop" retail 6 x 5 north of nave',
  'room cafe "Cafe" cafe 6 x 5 east of shop',
  'door d1 between nave and apse, centred, 2 wide',
  'door d2 between nave and shop, centred, 1.2 wide',
  'door d3 between shop and cafe, centred, 1 wide',
].join('\n'))

const PAVILION = written([
  'walls outside 0.3 inside 0.15 height 3.5',
  'room hall "Hall" assembly 12 x 8 at 0,0',
  'room store "Store" storage 4 x 8 east of hall',
  'room pav "Pavilion" assembly circle 8 at -6,4',
  'door d1 between hall and store, centred, 1 wide',
].join('\n'))

let b: Bench
beforeAll(() => {
  b = bench({ 'house.json': HOUSE, 'museum.json': MUSEUM, 'pavilion.json': PAVILION })
})
afterAll(() => b.close())

const after = (file: string): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(b.folder, file), 'utf8')))
const curvedOf = (plan: FloorPlan): Wall[] => plan.walls.filter((w) => w.arc !== undefined)
const only = (plan: FloorPlan): Wall => {
  const curved = curvedOf(plan)
  expect(curved).toHaveLength(1)
  return curved[0]!
}
const area = (plan: FloorPlan, room: string): number => surveyPlan(plan).byId.get(room)!.facts.shape!.area

/** The curve moved whole by (dx, dy): its ends and centre by that much, its sweep as it was. */
function expectCarried(before: Wall, now: Wall, dx: number, dy: number): void {
  expect(now.id).toBe(before.id)
  expect(now.start[0]).toBeCloseTo(before.start[0] + dx, 2)
  expect(now.start[1]).toBeCloseTo(before.start[1] + dy, 2)
  expect(now.end[0]).toBeCloseTo(before.end[0] + dx, 2)
  expect(now.end[1]).toBeCloseTo(before.end[1] + dy, 2)
  expect(now.arc!.centre[0]).toBeCloseTo(before.arc!.centre[0] + dx, 3)
  expect(now.arc!.centre[1]).toBeCloseTo(before.arc!.centre[1] + dy, 3)
  expect(now.arc!.sweep).toBe(before.arc!.sweep)
}

async function check(file: string): Promise<void> {
  const reply = await b.call('grid_check', { plan: file })
  expect(reply.text).not.toMatch(/arc-ends-apart|crosses itself|does not match the space/)
}

describe('a stretch carries a curved wall beyond its line (WRT-91)', () => {
  it('makes a house with a bay on its south front 30 cm deeper to the south', async () => {
    const reply = await b.call('grid_stretch', { plan: 'house.json', side: 'south', by: 0.3, out: 'house-south.json' })
    expect(reply.isError, reply.text).toBe(false)
    const now = after('house-south.json')
    const bay = only(HOUSE)
    expectCarried(bay, only(now), 0, -0.3)
    // The bay's window stays where it was on the curve.
    const window = (p: FloorPlan) => p.openings.find((o) => o.wall === bay.id)!
    expect(window(now).offset).toBe(window(HOUSE).offset)
    expect(area(now, 'living')).toBeCloseTo(area(HOUSE, 'living') + 0.3 * 5, 1)
    await check('house-south.json')
  })

  it('carries an apse on the east wall of a nave', async () => {
    const reply = await b.call('grid_stretch', { plan: 'museum.json', side: 'east', by: 1, out: 'museum-east.json' })
    expect(reply.isError, reply.text).toBe(false)
    const now = after('museum-east.json')
    expectCarried(only(MUSEUM), only(now), 1, 0)
    expect(area(now, 'apse')).toBeCloseTo(area(MUSEUM, 'apse'), 1)
    await check('museum-east.json')
  })

  it('carries a round pavilion through a line through the hall', async () => {
    const reply = await b.call('grid_stretch', { plan: 'pavilion.json', side: 'west', by: 1, through: 'hall', out: 'pavilion-west.json' })
    expect(reply.isError, reply.text).toBe(false)
    const now = after('pavilion-west.json')
    expectCarried(only(PAVILION), only(now), -1, 0)
    expect(area(now, 'hall')).toBeCloseTo(area(PAVILION, 'hall') + 8, 1)
    await check('pavilion-west.json')
  })

  it('still refuses, by name, a stretch whose line crosses a curve', async () => {
    const reply = await b.call('grid_stretch', { plan: 'house.json', side: 'east', by: 0.3, through: 'living', out: 'no.json' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('Wall "living-bay-wall" is curved')
  })
})

describe('a moved side carries a curved wall in it or ending on it at both ends (WRT-91)', () => {
  it('moves the south side of a living room with a bay in it, the bay with it', async () => {
    const reply = await b.call('grid_move_room_side', { plan: 'house.json', room: 'living', side: 'south', by: 0.5, out: 'living-south.json' })
    expect(reply.isError, reply.text).toBe(false)
    const now = after('living-south.json')
    expectCarried(only(HOUSE), only(now), 0, -0.5)
    expect(area(now, 'living')).toBeCloseTo(area(HOUSE, 'living') + 0.5 * 5, 1)
    await check('living-south.json')
  })

  it('moves the east wall of a nave with the apse on it', async () => {
    const reply = await b.call('grid_move_room_side', { plan: 'museum.json', room: 'nave', side: 'east', by: 1, out: 'nave-east.json' })
    expect(reply.isError, reply.text).toBe(false)
    const now = after('nave-east.json')
    expectCarried(only(MUSEUM), only(now), 1, 0)
    expect(area(now, 'nave')).toBeCloseTo(area(MUSEUM, 'nave') + 10, 1)
    await check('nave-east.json')
  })

  it('still refuses a side a curve ends on at one end only', async () => {
    const reply = await b.call('grid_move_room_side', { plan: 'museum.json', room: 'nave', side: 'south', by: 1, out: 'no.json' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain(`Wall "${only(MUSEUM).id}" is curved`)
  })
})

describe('a split clear of a curve, and a merge beside one (WRT-91)', () => {
  it('splits a room with a bay along its far side, the bay staying with its part', async () => {
    const reply = await b.call('grid_split_room', { plan: 'house.json', room: 'living', side: 'north', size: 1.2, new_room: 'snug', new_name: 'Snug', out: 'split-north.json' })
    expect(reply.isError, reply.text).toBe(false)
    const now = after('split-north.json')
    const bay = only(HOUSE).id
    expect(now.rooms.find((r) => r.id === 'living')!.boundary).toContain(bay)
    expect(now.rooms.find((r) => r.id === 'snug')!.boundary).not.toContain(bay)
    expect(only(now)).toEqual(only(HOUSE))
    expect(area(now, 'living') + area(now, 'snug')).toBeCloseTo(area(HOUSE, 'living') - 0.1 * 5, 1)
    await check('split-north.json')
  })

  it('gives the bay to the new room that takes its side', async () => {
    const reply = await b.call('grid_split_room', { plan: 'house.json', room: 'living', side: 'south', size: 1.2, new_room: 'snug', new_name: 'Snug', out: 'split-south.json' })
    expect(reply.isError, reply.text).toBe(false)
    const now = after('split-south.json')
    const bay = only(HOUSE).id
    expect(now.rooms.find((r) => r.id === 'snug')!.boundary).toContain(bay)
    expect(now.rooms.find((r) => r.id === 'living')!.boundary).not.toContain(bay)
    await check('split-south.json')
  })

  it('refuses, by name, a new wall that would land on the curve', async () => {
    const reply = await b.call('grid_split_room', { plan: 'house.json', room: 'living', side: 'west', size: 1.5, new_room: 'snug', new_name: 'Snug', out: 'no.json' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain(`Wall "${only(HOUSE).id}" is curved`)
  })

  it('merges two rooms beside a bay, and a nave with its apse', async () => {
    const house = await b.call('grid_merge_rooms', { plan: 'house.json', room: 'living', with: 'dining', out: 'merged-house.json' })
    expect(house.isError, house.text).toBe(false)
    expect(only(after('merged-house.json'))).toEqual(only(HOUSE))
    const museum = await b.call('grid_merge_rooms', { plan: 'museum.json', room: 'nave', with: 'apse', out: 'merged-museum.json' })
    expect(museum.isError, museum.text).toBe(false)
    expect(after('merged-museum.json').rooms.find((r) => r.id === 'nave')!.boundary).toContain(only(MUSEUM).id)
  })
})

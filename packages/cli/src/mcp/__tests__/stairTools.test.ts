/**
 * LVL-21: stairs written through the tools. A two-storey house: a 2.4 × 5 m hall (its inside faces
 * from 0,0 to 2.4,5) and a living room east of it below, a landing and a bedroom over them above.
 * The stair the tools write is the plan's own, laid out as a rooms text `stair` line lays it.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const HOUSE = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'floor ground "Ground" level 0 height 2.7',
  'room hall "Hall" corridor 2.4 x 5 at 0,0',
  'room living "Living" living 5 x 5 east of hall',
  'door front in hall south, centred, 0.9 wide, opens in',
  'door d0 between hall and living, centred, 0.8 wide',
  'floor first "First" level 1 height 2.7',
  'room landing "Landing" corridor 2.4 x 5 at 0,0',
  'room bed "Bed" bedroom 5 x 5 east of landing',
  'door d1 between landing and bed, centred, 0.8 wide',
]

let b: Bench
const stairs = (name: string): unknown => (JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Record<string, unknown>)['stairs']
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(tool: string, args: Record<string, unknown>): Promise<string> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'house.json', rooms: HOUSE.join('\n') })
})
afterAll(() => b.close())

describe('grid_add_stair', () => {
  it('lays a stair in a room as a stair line does, and answers with what Grid worked out', async () => {
    const reply = await ok('grid_add_stair', { plan: 'house.json', from: 'ground', to: 'first', room: 'hall', width: 1, shape: 'U', runs: 'north', name: 'Main stair', out: 'u.json' })
    expect(stairs('u.json')).toEqual([{ id: 'stair-1', name: 'Main stair', from: 'ground', to: 'first', width: 1, run: [[0.5, 1], [0.5, 4.5], [1.9, 4.5], [1.9, 1]] }])
    expect(stairs('house.json')).toBeUndefined()
    expect(reply.text).toContain('Added stair stair-1 from floor ground to floor first, in hall, 1 m wide.')
    expect(reply.text).toMatch(/Stair stair-1 climbs [0-9.]+ m in \d+ risers of [0-9.]+ m \(worked out\), going [0-9.]+ m, pitch [0-9.]+°, 1 m wide, in 3 flights; walking line 0\.5,1 0\.5,4\.5 1\.9,4\.5 1\.9,1 from its foot in hall on floor ground to its head in landing on floor first\./)
    expect(reply.data).toMatchObject({ stair: 'stair-1', stairs: ['stair-1'] })
  })

  it('takes a room for its floor, and a walking line of its own', async () => {
    await ok('grid_add_stair', { plan: 'house.json', id: 'st', from: 'hall', to: 'landing', width: '90cm', runs: 'north', along: 'west', out: 'room.json' })
    expect(stairs('room.json')).toEqual([{ id: 'st', from: 'ground', to: 'first', width: 0.9, run: [[0.45, 0.9], [0.45, 4.1]] }])
    await ok('grid_add_stair', { plan: 'house.json', id: 'free', from: 'ground', to: 'first', width: 0.9, run: ['3,1', '3,4.5'], risers: 16, out: 'free.json' })
    expect(stairs('free.json')).toEqual([{ id: 'free', from: 'ground', to: 'first', width: 0.9, run: [[3, 1], [3, 4.5]], risers: 16 }])
  })

  it('refuses a stair it cannot lay out, with nothing written', async () => {
    expect(await refused('grid_add_stair', { plan: 'house.json', from: 'ground', to: 'first', room: 'hall', width: 1.3, shape: 'U', runs: 'north' })).toMatch(/^A U stair 1\.3 m wide needs the room wider than 2\.6 m across.* Nothing was written\.$/)
    expect(await refused('grid_add_stair', { plan: 'house.json', from: 'ground', to: 'attic', room: 'hall', width: 1, runs: 'north' })).toContain("'attic' after to is neither a floor of the plan")
    expect(await refused('grid_add_stair', { plan: 'house.json', from: 'ground', to: 'first', width: 1, room: 'hall', runs: 'north', run: ['1,1', '1,4'] })).toContain('not both')
    expect(await refused('grid_add_stair', { plan: 'house.json', from: 'ground', to: 'first', width: 1 })).toContain('Say the room it goes in')
    expect(stairs('house.json')).toBeUndefined()
  })
})

describe('grid_change_stair', () => {
  it('lays a stair in a room out again with the words that change, and keeps the rest', async () => {
    await ok('grid_add_stair', { plan: 'house.json', id: 'st', from: 'ground', to: 'first', room: 'hall', width: 1, shape: 'L', runs: 'north', out: 'change.json' })
    const wider = await ok('grid_change_stair', { plan: 'change.json', id: 'st', width: 0.9, then: 'west' })
    expect(stairs('change.json')).toEqual([{ id: 'st', from: 'ground', to: 'first', width: 0.9, run: [[1.95, 0.9], [1.95, 4.55], [0.9, 4.55]] }])
    expect(wider.text).toContain('Changed stair st: width 1 m to 0.9 m; laid again in hall.')
    await ok('grid_change_stair', { plan: 'change.json', id: 'st', shape: 'straight', risers: 15 })
    expect(stairs('change.json')).toEqual([{ id: 'st', from: 'ground', to: 'first', width: 0.9, run: [[1.2, 0.9], [1.2, 4.1]], risers: 15 }])
    await ok('grid_change_stair', { plan: 'change.json', id: 'st', risers: 0 })
    expect(stairs('change.json')).toEqual([{ id: 'st', from: 'ground', to: 'first', width: 0.9, run: [[1.2, 0.9], [1.2, 4.1]] }])
  })

  it('keeps a walking line of its own, takes a new one, and removes a stair', async () => {
    await ok('grid_add_stair', { plan: 'house.json', id: 'free', from: 'ground', to: 'first', width: 0.9, run: ['3,1', '3,4.5'], out: 'own.json' })
    await ok('grid_change_stair', { plan: 'own.json', id: 'free', width: 1 })
    expect(stairs('own.json')).toEqual([{ id: 'free', from: 'ground', to: 'first', width: 1, run: [[3, 1], [3, 4.5]] }])
    expect(await refused('grid_change_stair', { plan: 'own.json', id: 'free', shape: 'U' })).toContain('runs along a walking line of its own')
    await ok('grid_change_stair', { plan: 'own.json', id: 'free', run: ['4,1', '4,4.5'] })
    expect(stairs('own.json')).toEqual([{ id: 'free', from: 'ground', to: 'first', width: 1, run: [[4, 1], [4, 4.5]] }])
    const gone = await ok('grid_change_stair', { plan: 'own.json', id: 'free', remove: true })
    expect(stairs('own.json')).toBeUndefined()
    expect(gone.text).toContain('Took stair free out of the plan.')
    expect(gone.data).toMatchObject({ stairs: [] })
    expect(await refused('grid_change_stair', { plan: 'own.json', id: 'free', width: 1 })).toContain('The plan has no stair with the id free. The plan has none.')
  })
})

describe('a curved or spiral stair (LVL-35)', () => {
  it('adds a spiral by its centre, sweep, radius and start, and answers with its curve', async () => {
    const reply = await ok('grid_add_stair', { plan: 'house.json', id: 'sp', from: 'ground', to: 'first', width: 0.8, centre: '1.2,2.5', sweep: 360, radius: 0.8, starts: 270, out: 'spiral.json' })
    expect(stairs('spiral.json')).toEqual([{ id: 'sp', from: 'ground', to: 'first', width: 0.8, run: [[1.2, 1.7], [1.2, 1.7]], arc: { centre: [1.2, 2.5], sweep: 360 } }])
    expect(reply.text).toContain('Added curved stair sp from floor ground to floor first, 0.8 m wide.')
    expect(reply.text).toMatch(/one curved flight turning 360° counter-clockwise going up, round 1\.2,2\.5 at 0\.8 m, from its foot in hall on floor ground to its head in landing on floor first\./)
    expect(reply.data).toMatchObject({ stair: 'sp', stairs: ['sp'] })
    // Read back as rooms text it is still written, though rooms text has no curved stair line yet.
    expect((await ok('grid_describe', { plan: 'spiral.json', as: 'rooms' })).text).toContain('stair sp from ground to first')
  })

  it('keeps the curve when the width or risers change, and lays it again round a new sweep from its old foot', async () => {
    await ok('grid_add_stair', { plan: 'house.json', id: 'sp', from: 'ground', to: 'first', width: 0.8, centre: '1.2,2.5', sweep: 360, radius: 0.8, starts: 270, out: 'turn.json' })
    await ok('grid_change_stair', { plan: 'turn.json', id: 'sp', width: 0.7, risers: 20 })
    expect(stairs('turn.json')).toEqual([{ id: 'sp', from: 'ground', to: 'first', width: 0.7, run: [[1.2, 1.7], [1.2, 1.7]], arc: { centre: [1.2, 2.5], sweep: 360 }, risers: 20 }])
    // Half a turn of 20 risers leaves treads 0.13 m deep: written, and questioned.
    const half = await ok('grid_change_stair', { plan: 'turn.json', id: 'sp', sweep: -180 })
    expect(half.text).toContain('shorter than the 0.15 m Grid draws a stair with at least; is it a ladder or an escalator?')
    expect(stairs('turn.json')).toEqual([{ id: 'sp', from: 'ground', to: 'first', width: 0.7, run: [[1.2, 1.7], [1.2, 3.3]], arc: { centre: [1.2, 2.5], sweep: -180 }, risers: 20 }])
    // A room and the way it runs make it a straight stair again.
    await ok('grid_change_stair', { plan: 'turn.json', id: 'sp', room: 'hall', runs: 'north', risers: 0 })
    expect(stairs('turn.json')).toEqual([{ id: 'sp', from: 'ground', to: 'first', width: 0.7, run: [[1.2, 0.7], [1.2, 4.3]] }])
  })

  it('refuses a head off the arc, a curve tighter than half the width and a sweep with no centre, with nothing written', async () => {
    expect(await refused('grid_add_stair', { plan: 'house.json', from: 'ground', to: 'first', width: 0.8, centre: '1.2,2.5', sweep: 90, run: ['2,2.5', '1.2,3.5'] })).toContain('turns 90° round (1.200, 2.500) from its foot, which takes its walking line to (1.200, 3.300)')
    expect(await refused('grid_add_stair', { plan: 'house.json', from: 'ground', to: 'first', width: 0.8, centre: '1.2,2.5', sweep: 360, radius: 0.3 })).toContain('less than half its width')
    expect(await refused('grid_add_stair', { plan: 'house.json', from: 'ground', to: 'first', width: 0.8, sweep: 360, radius: 0.8 })).toContain('give both')
    expect(await refused('grid_add_stair', { plan: 'house.json', from: 'ground', to: 'first', width: 0.8, centre: '1.2,2.5', sweep: 360, radius: 0.8, room: 'hall' })).toContain('not room')
    expect(stairs('house.json')).toBeUndefined()
  })
})

describe('a ladder and an escalator (LVL-35)', () => {
  it('adds a ladder unquestioned where a stair of the same treads is asked about, and makes it a stair again', async () => {
    const stair = await ok('grid_add_stair', { plan: 'house.json', id: 'l', from: 'ground', to: 'first', width: 0.5, run: ['3,1', '3,1.6'], risers: 13, out: 'ladder.json' })
    expect(stair.text).toContain('is it a ladder or an escalator?')
    const ladder = await ok('grid_add_stair', { plan: 'house.json', id: 'l', kind: 'ladder', from: 'ground', to: 'first', width: 0.5, run: ['3,1', '3,1.6'], risers: 13, out: 'ladder.json' })
    expect(ladder.text).toContain('Added ladder l from floor ground to floor first, along its walking line, 0.5 m wide.')
    expect(ladder.text).not.toContain('is it a ladder')
    expect(stairs('ladder.json')).toEqual([{ id: 'l', from: 'ground', to: 'first', width: 0.5, run: [[3, 1], [3, 1.6]], risers: 13, kind: 'ladder' }])
    await ok('grid_change_stair', { plan: 'ladder.json', id: 'l', width: 0.6 })
    expect(stairs('ladder.json')).toMatchObject([{ width: 0.6, kind: 'ladder' }])
    const back = await ok('grid_change_stair', { plan: 'ladder.json', id: 'l', kind: 'stair' })
    expect(back.text).toContain('a ladder, now a stair')
    expect(stairs('ladder.json')).toEqual([{ id: 'l', from: 'ground', to: 'first', width: 0.6, run: [[3, 1], [3, 1.6]], risers: 13 }])
  })

  it('lays an escalator in a room as a stair line does, and keeps a curved stair\'s kind', async () => {
    await ok('grid_add_stair', { plan: 'house.json', id: 'e', kind: 'escalator', from: 'ground', to: 'first', room: 'hall', width: 1, runs: 'north', out: 'esc.json' })
    expect(stairs('esc.json')).toMatchObject([{ id: 'e', kind: 'escalator', width: 1 }])
    await ok('grid_add_stair', { plan: 'house.json', id: 'sp', kind: 'escalator', from: 'ground', to: 'first', width: 0.8, centre: '1.2,2.5', sweep: 360, radius: 0.8, out: 'spesc.json' })
    await ok('grid_change_stair', { plan: 'spesc.json', id: 'sp', width: 0.7 })
    expect(stairs('spesc.json')).toMatchObject([{ id: 'sp', kind: 'escalator', width: 0.7, arc: { sweep: 360 } }])
  })
})

describe('grid_write_rooms with stairs', () => {
  it('writes a stair line, and keeps the file\'s stairs when the text writes none', async () => {
    const reply = await ok('grid_write_rooms', { plan: 'lined.json', rooms: [...HOUSE, 'stair st from ground to first in hall, 1 wide, U, runs north'].join('\n') })
    expect(stairs('lined.json')).toEqual([{ id: 'st', from: 'ground', to: 'first', width: 1, run: [[0.5, 1], [0.5, 4.5], [1.9, 4.5], [1.9, 1]] }])
    expect(reply.text).toContain('Line 11: stair st climbs')
    const described = await ok('grid_describe', { plan: 'lined.json', as: 'rooms' })
    expect(described.text).toContain('stair st from ground to first in hall, 1 wide, U, runs north')
    const again = await ok('grid_write_rooms', { plan: 'lined.json', rooms: [...HOUSE, `based on ${/based on ([0-9a-f]+)/.exec(described.text)![1]}`].join('\n') })
    expect(stairs('lined.json')).toHaveLength(1)
    expect(again.text).toContain("Kept the plan's stair as the file has it: this rooms text writes no stair line.")
  })
})

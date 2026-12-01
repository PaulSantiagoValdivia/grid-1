/**
 * ARE-113: grid_measure what=exits through the tools: the ways out of a large hall, or of a floor
 * of an assembly building, and the longest walk to them, with one way out said as a fact.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const HALL = ['walls outside 0.3 inside 0.1 height 3', 'room hall "Main hall" assembly 25 x 22 at 0,0', 'door d1 in hall south, centred, 2 wide']
const SMALL = ['walls outside 0.3 inside 0.1 height 3', 'room hall "Side hall" assembly 10 x 12 at 0,0', 'door d1 in hall south, centred, 1 wide']
const SEATED = [...SMALL, 'item rows "150 seats" seat 8 x 3 in hall against north, full width']
const FLOOR = ['floor ground "Ground" level 0 building assembly', 'walls outside 0.3 inside 0.1 height 3', 'room office "Foyer" office 8 x 6 at 0,0', 'door d1 in office south, centred, 1 wide']

interface Subject {
  kind: string
  id: string
  waysOut: number
  oneWayOut: boolean
  ways: { via: string }[]
  farthest: { length: number; walks: { via: string; length: number | null }[] } | null
}

let b: Bench
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
const subjects = (reply: Reply): Subject[] => (reply.data as { answer: { subjects: Subject[] } }).answer.subjects

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'hall.json', rooms: HALL.join('\n') })
  await ok('grid_write_rooms', { plan: 'small.json', rooms: SMALL.join('\n') })
  await ok('grid_write_rooms', { plan: 'seated.json', rooms: SEATED.join('\n') })
  await ok('grid_write_rooms', { plan: 'floor.json', rooms: FLOOR.join('\n') })
})
afterAll(() => b.close())

describe('ways out of a large hall (ARE-113)', () => {
  it('lists a hall over Grid\'s own area with its one way out and its walk, and asks for a check', async () => {
    const reply = await ok('grid_measure', { plan: 'hall.json', what: 'exits' })
    const [hall] = subjects(reply)
    expect(hall).toMatchObject({ kind: 'hall', id: 'hall', waysOut: 1, oneWayOut: true })
    expect(hall!.farthest!.length).toBeGreaterThan(20)
    expect(hall!.farthest!.walks).toHaveLength(1)
    expect(reply.text).toContain('Only one way out is measured')
    expect(reply.text).toContain('check it against the code that applies where the building stands')
    expect(reply.text).toContain("Grid's own round figures, not from any code")
  })

  it('counts two doors out as two ways and no longer asks', async () => {
    await ok('grid_add_opening', { plan: 'hall.json', type: 'door', id: 'd2', room: 'hall', side: 'north', width: 2 })
    const reply = await ok('grid_measure', { plan: 'hall.json', what: 'exits' })
    const [hall] = subjects(reply)
    expect(hall).toMatchObject({ waysOut: 2, oneWayOut: false })
    expect(hall!.farthest!.walks.map((w) => w.via).sort()).toEqual(['d1', 'd2'])
    expect(reply.text).not.toContain('Only one way out')
  })

  it('leaves a small hall out, lists it once its seats reach Grid\'s figure, and measures it by name', async () => {
    const small = await ok('grid_measure', { plan: 'small.json', what: 'exits' })
    expect(subjects(small)).toEqual([])
    expect(small.text).toContain('none is listed')
    const seated = await ok('grid_measure', { plan: 'seated.json', what: 'exits' })
    expect(subjects(seated).map((s) => [s.id, s.waysOut])).toEqual([['hall', 1]])
    const named = await ok('grid_measure', { plan: 'small.json', what: 'exits', room: 'hall' })
    expect(subjects(named)[0]).toMatchObject({ kind: 'named', waysOut: 1 })
  })
})

describe('ways out of an assembly building (ARE-113)', () => {
  it('measures every floor stated as an assembly building, whatever its size', async () => {
    const reply = await ok('grid_measure', { plan: 'floor.json', what: 'exits' })
    const [floor] = subjects(reply)
    expect(floor).toMatchObject({ kind: 'floor', id: 'ground', waysOut: 1, oneWayOut: true })
    expect(floor!.farthest!.length).toBeGreaterThan(0)
    expect(reply.text).toContain('Floor "ground" of an assembly building')
  })
})

describe('what=exits takes only room (ARE-113)', () => {
  it('refuses a stray argument', async () => {
    const reply = await b.call('grid_measure', { plan: 'hall.json', what: 'exits', width: 1 })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('what=exits takes room')
  })
})

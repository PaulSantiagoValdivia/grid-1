/**
 * ARE-114: grid_measure what=volume through the tool: each room's floor, clear height and volume,
 * each floor's sum with the solid under a raised floor taken off, the building's, the rooms in no
 * figure, and the rule in the four parts an area measure states. A hall 10 x 6 m on its walls'
 * centre lines with a stage drawn inside it, under a gable roof, and a gallery floor above a lobby.
 */
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { VOLUME_MEASURE } from '../../quantities/volume'
import { bench, type Bench, type Reply } from './replay/harness'

type Point = [number, number]
const wall = (id: string, start: Point, end: Point, floor: string, extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.2, height: 3, kind: 'exterior', floor, ...extra })
const line = (id: string, a: Point, b: Point) => ({ id, start: a, end: b, thickness: 0.1, height: 3, kind: 'partition', virtual: true, floor: 'ground' })

const PLAN = {
  version: '1',
  units: 'm',
  floors: [
    { id: 'ground', name: 'Ground', level: 0, height: 3, roof: { shape: 'gable', eaves: 2.5, ridge: 4.5, over: { rooms: ['hall'] } } },
    { id: 'first', name: 'Gallery', level: 1, height: 2.5 },
  ],
  walls: [
    wall('s', [0, 0], [10, 0], 'ground'), wall('e', [10, 0], [10, 6], 'ground'), wall('n', [10, 6], [0, 6], 'ground'), wall('w', [0, 6], [0, 0], 'ground'),
    line('k1', [1, 1], [5, 1]), line('k2', [5, 1], [5, 4]), line('k3', [5, 4], [1, 4]), line('k4', [1, 4], [1, 1]),
    wall('s1', [0, 0], [4, 0], 'first'), wall('e1', [4, 0], [4, 4], 'first'), wall('n1', [4, 4], [0, 4], 'first'), wall('w1', [0, 4], [0, 0], 'first'),
    wall('t1', [4, 0], [8, 0], 'first'), wall('t2', [8, 0], [8, 4], 'first'), wall('t3', [8, 4], [4, 4], 'first'),
  ],
  rooms: [
    { id: 'hall', name: 'Hall', use: 'living', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' },
    { id: 'stage', name: 'Stage', use: 'living', boundary: ['k1', 'k2', 'k3', 'k4'], inside: true, floorOffset: 1, floor: 'ground' },
    { id: 'gallery', name: 'Gallery room', use: 'living', boundary: ['s1', 'e1', 'n1', 'w1'], floor: 'first' },
    { id: 'deck', name: 'Deck', use: 'living', boundary: ['t1', 't2', 't3', 'e1'], outdoor: 'terrace', floor: 'first' },
  ],
  openings: [],
}

let b: Bench
async function ok(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_measure', { plan: 'hall.json', what: 'volume', ...args })
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

beforeAll(() => {
  b = bench({ 'hall.json': PLAN })
})
afterAll(() => b.close())

interface RoomData { room: string; area: number; volume: number; raised: number; solid: number; lowest: number; highest: number; underRoof: boolean; inside: string | null }
interface FloorData { floor: string; area: number; volume: number; solids: number; rooms: RoomData[] }
interface Answer { measure: { name: string; measures: string; notTakenOff: string; cannotSay: string }; floors: FloorData[]; volume?: number; solids?: number; left: { room: string; why: string }[] }
const answerOf = (reply: Reply): Answer => (reply.data as { answer: Answer }).answer

describe('grid_measure what=volume (ARE-114)', () => {
  it('gives each room, each floor and the building, with the solid under the stage taken off', async () => {
    const reply = await ok({})
    const answer = answerOf(reply)
    expect(answer.floors.map((f) => f.floor)).toEqual(['ground', 'first'])
    const [ground, first] = answer.floors
    const hall = ground!.rooms.find((r) => r.room === 'hall')!
    const stage = ground!.rooms.find((r) => r.room === 'stage')!
    expect(hall.underRoof).toBe(true)
    expect(hall.highest).toBeCloseTo(4.5, 3)
    expect(stage.inside).toBe('hall')
    expect(stage.raised).toBe(1)
    expect(stage.solid).toBeCloseTo(stage.area, 3)
    expect(ground!.solids).toBeCloseTo(stage.solid, 3)
    expect(ground!.volume).toBeCloseTo(hall.volume + stage.volume, 2)
    expect(first!.rooms.map((r) => r.room)).toEqual(['gallery'])
    expect(first!.volume).toBeCloseTo(3.8 * 3.8 * 2.5, 2)
    expect(answer.volume).toBeCloseTo(ground!.volume + first!.volume, 2)
    expect(answer.left).toEqual([{ room: 'deck', name: 'Deck', floor: 'first', why: 'outdoor' }])
    expect(reply.text).toContain('under the roof')
    expect(reply.text).toContain('is solid, not air')
    expect(reply.text).toContain('In all:')
    expect(reply.text).toContain('In no figure: "Deck" (outdoor space).')
    expect(reply.text).toContain('It is drawn inside "Hall"')
  })

  it('states its rule as the area figures do, in four parts', async () => {
    const reply = await ok({})
    const { measure } = answerOf(reply)
    expect(measure.name).toBe('Volume')
    for (const part of [measure.measures, measure.notTakenOff, measure.cannotSay]) expect(reply.text).toContain(part)
    expect((reply.data as { rule: string }).rule.startsWith('Volume: ')).toBe(true)
  })

  it('is in docs/areas.md in the same words', () => {
    const doc = readFileSync(new URL('../../../../../docs/areas.md', import.meta.url), 'utf8')
    const rows = doc.split('\n').filter((l) => l.startsWith('| Volume |')).map((l) => l.split('|').slice(1, -1).map((cell) => cell.trim()))
    expect(rows).toEqual([[VOLUME_MEASURE.name, VOLUME_MEASURE.measures, VOLUME_MEASURE.notTakenOff, VOLUME_MEASURE.cannotSay]])
  })

  it('gives one room with room, and one floor with floor', async () => {
    const room = answerOf(await ok({ room: 'gallery' }))
    expect(room.floors).toHaveLength(1)
    expect(room.floors[0]!.rooms.map((r) => r.room)).toEqual(['gallery'])
    expect(room.volume).toBeUndefined()
    const floor = answerOf(await ok({ floor: 'ground' }))
    expect(floor.floors.map((f) => f.floor)).toEqual(['ground'])
    expect(floor.left).toEqual([])
  })

  it('shows a volume in cubic feet on a plan shown in feet', async () => {
    expect((await ok({ room: 'gallery', units: 'ft-in' })).text).toMatch(/\d ft³/)
  })

  it('refuses a room in no figure, a stray argument and a floor not in the plan', async () => {
    const deck = await b.call('grid_measure', { plan: 'hall.json', what: 'volume', room: 'deck' })
    expect(deck.isError).toBe(true)
    expect(deck.text).toContain('outdoor space')
    const stray = await b.call('grid_measure', { plan: 'hall.json', what: 'volume', width: 2 })
    expect(stray.isError).toBe(true)
    expect(stray.text).toContain('what=volume takes room, floor')
    const floor = await b.call('grid_measure', { plan: 'hall.json', what: 'volume', floor: 'roof-top' })
    expect(floor.isError).toBe(true)
  })
})

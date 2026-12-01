/**
 * ARE-101: a route through rooms in a set order.
 *
 * The stair-room house: on each of three floors a hall and a stair room, joined by a door, and
 * the stair rooms joined floor to floor. Going from the ground hall up through the first and the
 * second floor's stair rooms is the order they stand in.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { stairRoomHouse } from '@ongrid/floorplan/test-support/plans'
import { routeThrough } from '../viaRoute'
import { surveyPlan } from '../survey'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

const survey = surveyPlan(stairRoomHouse())

describe('a route through rooms in a set order (ARE-101)', () => {
  it('walks each leg, and the whole is their sum', () => {
    const walk = routeThrough(survey, 'ground-main', ['first-stair'], 'second-main')
    expect(walk.noWay).toBeNull()
    expect(walk.legs.map((l) => [l.from, l.to])).toEqual([['ground-main', 'first-stair'], ['first-stair', 'second-main']])
    const sum = walk.legs.reduce((total, l) => total + l.route.length!, 0)
    expect(walk.length).toBeCloseTo(sum, 9)
    expect(walk.length!).toBeGreaterThan(0)
    expect(walk.outOfOrder).toEqual([])
  })

  it('goes on to the outside', () => {
    const walk = routeThrough(survey, 'first-main', ['first-stair'], 'outside')
    expect(walk.legs.at(-1)!.to).toBe('outside')
    expect(walk.length).not.toBeNull()
  })

  it('names a room a leg goes through before its turn', () => {
    // Up to the second floor's stair first walks through the first floor's, which is asked for next.
    const walk = routeThrough(survey, 'ground-main', ['second-stair', 'first-stair'], 'first-main')
    expect(walk.outOfOrder).toEqual([{ leg: 1, room: 'first-stair', position: 3 }])
    const right = routeThrough(survey, 'ground-main', ['first-stair', 'second-stair'], 'second-main')
    expect(right.outOfOrder).toEqual([])
  })

  it('stops at the leg with no way', () => {
    const house = stairRoomHouse()
    const cut = surveyPlan({ ...house, openings: house.openings.filter((o) => o.id !== 'first-d') })
    const walk = routeThrough(cut, 'ground-main', ['first-stair'], 'first-main')
    expect(walk.noWay).toEqual({ leg: 2, from: 'first-stair', to: 'first-main' })
    expect(walk.length).toBeNull()
    expect(walk.legs).toHaveLength(1)
  })

  describe('through grid_measure', () => {
    let b: Bench
    afterEach(() => b?.close())

    it('gives the total, each leg and the order check in one call', async () => {
      b = bench({ 'house.json': stairRoomHouse() })
      const reply = await b.call('grid_measure', { plan: 'house.json', what: 'route', room: 'ground-main', via: ['first-stair', 'second-stair'], to: 'second-main' })
      expect(reply.isError).toBe(false)
      const answer = reply.data!['answer'] as { found: boolean; length: number; inOrder: boolean; legs: { leg: number; length: number }[] }
      expect(answer.found).toBe(true)
      expect(answer.legs).toHaveLength(3)
      expect(answer.length).toBeCloseTo(answer.legs.reduce((sum, l) => sum + l.length, 0), 9)
      expect(answer.inOrder).toBe(true)
      expect(reply.text).toContain('in 3 legs')
      expect(reply.text).toContain('Leg 2')
      expect(reply.text).toContain('No leg goes through a room before its turn')

      const wrong = await b.call('grid_measure', { plan: 'house.json', what: 'route', room: 'ground-main', via: ['second-stair', 'first-stair'], to: 'first-main' })
      const bad = wrong.data!['answer'] as { inOrder: boolean; outOfOrder: { leg: number; room: string }[] }
      expect(bad.inOrder).toBe(false)
      expect(bad.outOfOrder).toEqual([{ leg: 1, room: 'first-stair', position: 3 }])
      expect(wrong.text).toContain('before its turn: it is stop 3 of 4')
    })

    it('refuses what a set order does not take, and a room not in the plan', async () => {
      b = bench({ 'house.json': stairRoomHouse() })
      const point = await b.call('grid_measure', { plan: 'house.json', what: 'route', room: 'ground-main', via: ['first-stair'], to: 'outside', start: 'door' })
      expect(point.isError).toBe(true)
      expect(point.text).toContain('not start')
      const unknown = await b.call('grid_measure', { plan: 'house.json', what: 'route', room: 'ground-main', via: ['nowhere'], to: 'outside' })
      expect(unknown.isError).toBe(true)
      expect(unknown.text).toContain('via')
      const stray = await b.call('grid_measure', { plan: 'house.json', what: 'room', room: 'ground-main', via: ['first-stair'] })
      expect(stray.isError).toBe(true)
    })
  })
})

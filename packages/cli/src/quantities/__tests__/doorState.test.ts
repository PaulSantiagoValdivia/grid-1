/**
 * ARE-104: a door's state, followed by every route, the walk and the tool that sets it. Locked or
 * out of use, nobody passes it; exit only, a way out passes it and nothing else does.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { entryWays, routeBetween, wayGraph } from '../measure'
import { surveyPlan } from '../survey'
import { planWalk } from '../../describe/walk'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

type Tuple = [number, number]
const wall = (id: string, start: Tuple, end: Tuple, kind: string): Record<string, unknown> => ({ id, start, end, thickness: 0.2, height: 2.7, kind })
const door = (id: string, wallId: string, offset: number, state?: string): Record<string, unknown> => ({ id, wall: wallId, type: 'door', offset, width: 0.9, sill: 0, height: 2.1, ...(state === undefined ? {} : { state }) })

/** A hall and a bedroom behind one dividing wall: the front door into the hall, the bedroom's door in the wall between, and a back door when asked. */
function house(states: { front?: string; bed?: string; back?: string | false } = {}): FloorPlan {
  return parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [
      wall('s', [0, 0], [6.4, 0], 'exterior'),
      wall('e', [6.4, 0], [6.4, 3.2], 'exterior'),
      wall('n', [6.4, 3.2], [0, 3.2], 'exterior'),
      wall('w', [0, 3.2], [0, 0], 'exterior'),
      wall('mid', [3.2, 0], [3.2, 3.2], 'interior'),
    ],
    rooms: [
      { id: 'hall', name: 'Hall', boundary: ['s', 'mid', 'n', 'w'], use: 'living' },
      { id: 'bed', name: 'Bedroom', boundary: ['s', 'e', 'n', 'mid'], use: 'bedroom' },
    ],
    openings: [door('front', 's', 1, states.front), door('bed-door', 'mid', 1, states.bed), ...(states.back === undefined ? [] : [door('back', 'e', 1, states.back === false ? undefined : states.back)])],
  })
}

const vias = (plan: FloorPlan, from: string, to: string): string[] | null => routeBetween(surveyPlan(plan), from, to)?.steps.map((s) => s.via) ?? null

describe('a door\'s state (ARE-104)', () => {
  it('locked: no route goes through it, and a way out goes round by another door', () => {
    expect(vias(house(), 'hall', 'bed')).toEqual(['bed-door'])
    expect(vias(house({ bed: 'locked' }), 'hall', 'bed')).toBeNull()
    expect(vias(house({ bed: 'locked' }), 'bed', 'outside')).toBeNull()
    expect(vias(house({ bed: 'locked', back: false }), 'bed', 'outside')).toEqual(['back'])
    expect(wayGraph(surveyPlan(house({ bed: 'out-of-use' })), 'ground').closed).toEqual([{ opening: 'bed-door', rooms: ['bed', 'hall'], state: 'out-of-use' }])
  })

  it('exit only: a way out goes through it, a route between two rooms does not', () => {
    const plan = house({ bed: 'exit-only' })
    expect(vias(plan, 'bed', 'outside')).toEqual(['bed-door', 'front'])
    expect(vias(plan, 'hall', 'bed')).toBeNull()
    expect(vias(plan, 'bed', 'hall')).toBeNull()
  })

  it('exit only on a door out: still a way out, never a way in', () => {
    const survey = surveyPlan(house({ front: 'exit-only', back: false }))
    expect(routeBetween(survey, 'hall', 'outside')?.exit).toBe('front')
    expect(entryWays(survey, wayGraph(survey, 'ground').next).map((e) => e.via)).toEqual(['back'])
  })

  it('the walk comes in by another door than an exit-only one, and does not pass a locked one', () => {
    const walk = planWalk(surveyPlan(house({ front: 'exit-only', back: false }))).floors[0]!
    expect(walk.stops[0]!.via).toBe('back')
    expect(planWalk(surveyPlan(house({ bed: 'locked' }))).floors[0]!.notReached).toEqual(['bed'])
  })

  describe('grid_set_door_state and grid_measure what=route', () => {
    let b: Bench | undefined
    afterEach(() => b?.close())

    it('sets the state, the route says the door it left out, and in-use takes it off', async () => {
      b = bench({ 'house.json': house() })
      const set = await b.call('grid_set_door_state', { plan: 'house.json', doors: ['bed-door'], state: 'locked' })
      expect(set.isError, set.text).toBe(false)
      expect(set.text).toContain('The door "bed-door" is locked now: no route, walk or way out goes through it.')

      const route = await b.call('grid_measure', { plan: 'house.json', what: 'route', room: 'hall', to: 'bed' })
      expect(route.text).toContain('There is no way from "Hall" to "Bedroom"')
      expect(route.text).toContain('The door "bed-door" between "Bedroom" and "Hall" is locked: no route goes through it.')
      expect(route.data).toMatchObject({ answer: { found: false, doorStates: [{ via: 'bed-door', state: 'locked', between: ['bed', 'hall'] }] } })

      const again = await b.call('grid_set_door_state', { plan: 'house.json', doors: ['bed-door'], state: 'locked' })
      expect(again.isError).toBe(true)
      expect(again.text).toContain('Every door named is so already, so nothing was changed: "bed-door".')

      const open = await b.call('grid_set_door_state', { plan: 'house.json', doors: ['bed-door', 'front'], state: 'in-use' })
      expect(open.isError, open.text).toBe(false)
      expect(open.text).toContain('The door "bed-door" is in use again; it was locked.')
      expect(open.text).toContain('So already: "front".')
      const back = await b.call('grid_measure', { plan: 'house.json', what: 'route', room: 'hall', to: 'bed' })
      expect(back.data).toMatchObject({ answer: { found: true } })
      expect((back.data as { answer: Record<string, unknown> }).answer['doorStates']).toBeUndefined()
    })

    it('a way out found says the closed door it went round, and nothing of the exit-only one it took', async () => {
      b = bench({ 'house.json': house({ bed: 'exit-only', front: 'out-of-use', back: false }) })
      const out = await b.call('grid_measure', { plan: 'house.json', what: 'route', room: 'hall', to: 'outside' })
      expect(out.data).toMatchObject({ answer: { found: true, rooms: ['hall', 'bed'], doorStates: [{ via: 'front', state: 'out-of-use' }] } })
      expect(out.text).toContain('The door "front" between "Hall" is out of use: no route goes through it.')
      expect(out.text).not.toContain('exit only')
    })

    it('refuses a window and a door the plan does not have, writing nothing', async () => {
      const plan = house()
      b = bench({ 'house.json': { ...plan, openings: [...plan.openings, { id: 'win', wall: 'n', type: 'window', offset: 1, width: 1, sill: 0.9, height: 1.2 }] } })
      const window = await b.call('grid_set_door_state', { plan: 'house.json', doors: ['win'], state: 'locked' })
      expect(window.isError).toBe(true)
      expect(window.text).toContain('"win" is a window, which is never a way through')
      const unknown = await b.call('grid_set_door_state', { plan: 'house.json', doors: ['nowhere'], state: 'locked' })
      expect(unknown.isError).toBe(true)
      expect(unknown.text).toContain('is not in this plan')
    })
  })
})

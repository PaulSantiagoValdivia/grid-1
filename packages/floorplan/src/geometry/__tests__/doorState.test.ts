/**
 * A door's state (ARE-104): locked or out of use, nobody passes it; exit only, a way out passes it.
 * The route graph reads it (`floorGraph`), and the way-out check follows.
 *
 * A foyer with the front door, and beside it a hall behind one wall with one door.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan, Opening } from '../plan'
import { checkPlanSanity } from '../rules'
import { floorGraph } from '../rules/graph'
import { FloorPlanSchema } from '../../types/floorplan'
import { openingProps } from '../diff/props'

const wall = (id: string, start: [number, number], end: [number, number], kind: 'exterior' | 'interior') => ({ id, start, end, thickness: 0.2, height: 3, kind })

const door = (id: string, onWall: string, extra: Partial<Opening> = {}): Opening => ({ id, wall: onWall, type: 'door', offset: 1, width: 0.9, height: 2.1, sill: 0, ...extra })

function foyerAndHall(openings: Opening[]): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [
      wall('s', [0, 0], [8, 0], 'exterior'),
      wall('e', [8, 0], [8, 4], 'exterior'),
      wall('n', [8, 4], [0, 4], 'exterior'),
      wall('w', [0, 4], [0, 0], 'exterior'),
      wall('mid', [4, 0], [4, 4], 'interior'),
    ],
    rooms: [
      { id: 'foyer', name: 'Foyer', boundary: ['s', 'mid', 'n', 'w'], use: 'reception' },
      { id: 'hall', name: 'Hall', boundary: ['s', 'e', 'n', 'mid'], use: 'assembly' },
    ],
    openings,
  }
}

const front = door('front', 's')
const codes = (plan: FloorPlan): string[] => checkPlanSanity(plan).findings.map((f) => `${f.code} ${f.rooms.join('+')}`)

describe('a door\'s state (ARE-104)', () => {
  it('is in use when unstated, as every door was before', () => {
    const graph = floorGraph(foyerAndHall([front, door('hall-door', 'mid')]))
    expect(graph.links).toEqual([{ rooms: ['foyer', 'hall'], via: 'hall-door' }])
    expect(graph.closed).toEqual([])
    expect(graph.exitOnly).toEqual([])
  })

  for (const state of ['locked', 'out-of-use'] as const) {
    it(`${state}: no way through, named with its rooms, and the room behind it has no route out but has a door`, () => {
      const plan = foyerAndHall([front, door('hall-door', 'mid', { state })])
      const graph = floorGraph(plan)
      expect(graph.links).toEqual([])
      expect(graph.closed).toEqual([{ opening: 'hall-door', rooms: ['foyer', 'hall'], state }])
      expect(codes(plan)).toEqual(['no_route_to_exit hall'])
    })
  }

  it('locked on the only door out: no exit, counted as a door to the outside nobody can pass', () => {
    const plan = foyerAndHall([door('front', 's', { state: 'locked' }), door('hall-door', 'mid')])
    const graph = floorGraph(plan)
    expect(graph.exits).toEqual([])
    expect(graph.closed).toEqual([{ opening: 'front', rooms: ['foyer'], state: 'locked' }])
    const noExit = checkPlanSanity(plan).findings.find((f) => f.code === 'no_exit')
    expect(noExit?.openings).toEqual(['front'])
    expect(noExit?.message).toContain('that a person can pass')
    expect(codes(plan)).not.toContain('room_without_door foyer')
  })

  it('exit only: still a way through and a way out for the check, and listed', () => {
    const plan = foyerAndHall([door('front', 's', { state: 'exit-only' }), door('hall-door', 'mid', { state: 'exit-only' })])
    const graph = floorGraph(plan)
    expect(graph.links).toEqual([{ rooms: ['foyer', 'hall'], via: 'hall-door' }])
    expect(graph.exits).toEqual([{ room: 'foyer', opening: 'front' }])
    expect(graph.exitOnly).toEqual(['front', 'hall-door'])
    expect(codes(plan)).toEqual([])
  })

  it('a doorless opening takes a state as a door does', () => {
    const graph = floorGraph(foyerAndHall([front, door('gap', 'mid', { type: 'opening', state: 'out-of-use' })]))
    expect(graph.links).toEqual([])
    expect(graph.closed).toEqual([{ opening: 'gap', rooms: ['foyer', 'hall'], state: 'out-of-use' }])
  })

  it('on a window, changes nothing', () => {
    const window: Opening = { ...door('win', 'e', { type: 'window', state: 'locked' }), sill: 0.9, height: 1.2 }
    const graph = floorGraph(foyerAndHall([front, door('hall-door', 'mid'), window]))
    expect(graph.closed).toEqual([])
    expect(graph.links).toEqual([{ rooms: ['foyer', 'hall'], via: 'hall-door' }])
  })

  it('is one of the states the schema knows, and stays in the plan as read', () => {
    const plan = foyerAndHall([front, door('hall-door', 'mid', { state: 'out-of-use' })])
    expect(FloorPlanSchema.parse(plan).openings[1]!.state).toBe('out-of-use')
    const unknown = { ...plan, openings: [front, { ...door('hall-door', 'mid'), state: 'jammed' }] }
    expect(FloorPlanSchema.safeParse(unknown).success).toBe(false)
  })

  it('is a field a comparison of two versions names when it changes', () => {
    expect(openingProps(door('d', 'mid'), door('d', 'mid', { state: 'out-of-use' }), 0)).toEqual([{ key: 'state', before: null, after: 'out-of-use' }])
  })
})

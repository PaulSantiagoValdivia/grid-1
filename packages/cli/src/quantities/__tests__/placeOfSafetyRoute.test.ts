/**
 * ARE-115: a door into an outdoor space with an assembly point ends a route to outside, so a
 * sleep room's nearest way out can be the garden door and not the far corridor exit.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { inspectPlan } from '@ongrid/rules'
import { routeBetween } from '../measure'
import { surveyPlan } from '../survey'

type Tuple = [number, number]
const wall = (id: string, start: Tuple, end: Tuple, kind = 'exterior'): Record<string, unknown> => ({ id, start, end, thickness: 0.2, height: 2.7, kind })
const door = (id: string, wallId: string, offset: number): Record<string, unknown> => ({ id, wall: wallId, type: 'door', offset, width: 0.9, sill: 0, height: 2.1 })

/** A bedroom whose door leads to a far hall with the front door, and whose other door opens onto a fenced garden. */
function house(assemblyPoint: boolean): FloorPlan {
  return parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [
      wall('s1', [0, 0], [3.2, 0]),
      wall('s2', [3.2, 0], [12, 0]),
      wall('e', [12, 0], [12, 3.2]),
      wall('n1', [12, 3.2], [3.2, 3.2]),
      wall('n2', [3.2, 3.2], [0, 3.2]),
      wall('w', [0, 3.2], [0, 0]),
      wall('mid', [3.2, 0], [3.2, 3.2], 'interior'),
      wall('gw', [0, 3.2], [0, 6.4]),
      wall('gn', [0, 6.4], [3.2, 6.4]),
      wall('ge', [3.2, 6.4], [3.2, 3.2]),
    ],
    rooms: [
      { id: 'bed', name: 'Sleep room', boundary: ['s1', 'mid', 'n2', 'w'], use: 'bedroom' },
      { id: 'hall', name: 'Hall', boundary: ['s2', 'e', 'n1', 'mid'], use: 'corridor' },
      { id: 'garden', name: 'Garden', boundary: ['n2', 'gw', 'gn', 'ge'], outdoor: 'garden' },
    ],
    openings: [door('bed-door', 'mid', 1), door('front', 's2', 7), door('garden-door', 'n2', 1)],
    items: assemblyPoint ? [{ id: 'ap', kind: 'assembly-point', at: [1.6, 5], size: [0.5, 0.5], height: 2 }] : [],
  })
}

describe('a garden that is a place of safety (ARE-115)', () => {
  it('is no way out until it holds an assembly point: the route goes to the far hall', () => {
    const route = routeBetween(surveyPlan(house(false)), 'bed', 'outside')
    expect(route?.steps.map((s) => s.via)).toEqual(['bed-door', 'front'])
  })

  it('is the nearest way out once it does, and the far one is named as another', () => {
    const route = routeBetween(surveyPlan(house(true)), 'bed', 'outside')
    expect(route?.steps.map((s) => s.via)).toEqual(['garden-door'])
    expect(route?.otherExits?.map((e) => e.via)).toEqual(['front'])
    expect(route!.length!).toBeLessThan(routeBetween(surveyPlan(house(false)), 'bed', 'outside')!.length!)
  })

  it('counts as a way out in the check', () => {
    const noFront = (p: FloorPlan): FloorPlan => ({ ...p, openings: p.openings.filter((o) => o.id !== 'front') })
    const codes = (p: FloorPlan): string[] => inspectPlan(p).lines.map((r) => r.code)
    expect(codes(noFront(house(false)))).toContain('floor/no-exit')
    expect(codes(noFront(house(true)))).not.toContain('floor/no-exit')
  })
})

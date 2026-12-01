import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../plan'
import { placesOfSafety } from '../outdoor'
import { floorGraph } from '../rules/graph'
import { checkPlanSanity } from '../rules'
import { door, edit, flat, room, wall, withoutOpening } from '../../test-support/plans'

/** The flat without its front door, with a yard against its north wall entered by a gate from the bedroom. */
const yardPlan = (): FloorPlan =>
  edit(withoutOpening(flat(), 'front'), (c) => {
    c.walls.push(wall('ys', [0, 8], [0, 12]), wall('yw', [0, 12], [10, 12]), wall('ye', [10, 12], [10, 8]))
    c.rooms.push({ ...room('yard', 'Yard', ['n1', 'n2', 'ys', 'yw', 'ye']), outdoor: 'courtyard' })
    c.openings.push(door('gate', 'n2', 2))
  })

const point = (at: [number, number], extra: object = {}) => ({ id: 'ap', kind: 'assembly-point', at, size: [0.5, 0.5] as [number, number], height: 2, ...extra })
const withItem = (at: [number, number], extra: object = {}) => edit(yardPlan(), (c) => void (c.items = [point(at, extra)] as FloorPlan['items']))
const withSite = (at: [number, number]) => edit(yardPlan(), (c) => void (c.site = { things: [{ id: 'ap', kind: 'assembly-point', at }] } as FloorPlan['site']))

const exitsOf = (plan: FloorPlan) => floorGraph(plan).exits.map((e) => `${e.room} via ${e.opening}`)
const kinds = (plan: FloorPlan) => checkPlanSanity(plan).findings.map((f) => f.code)

describe('an outdoor space that is a place of safety', () => {
  it('is one when an assembly point item stands in it', () => {
    expect([...placesOfSafety(withItem([5, 10]))]).toEqual(['yard'])
  })

  it('is one when the site\'s assembly point stands in it', () => {
    expect([...placesOfSafety(withSite([5, 10]))]).toEqual(['yard'])
  })

  it('is not one with no assembly point, or with one outside it', () => {
    expect(placesOfSafety(yardPlan()).size).toBe(0)
    expect(placesOfSafety(withItem([5, 14])).size).toBe(0)
    expect(placesOfSafety(withSite([5, 14])).size).toBe(0)
  })

  it('is not one for an assembly point on another floor', () => {
    expect(placesOfSafety(withItem([5, 10], { floor: 'first' })).size).toBe(0)
  })

  it('makes the door into it an exit of the room, and the plan has a way out', () => {
    expect(exitsOf(yardPlan())).toEqual([])
    expect(kinds(yardPlan())).toContain('no_exit')
    expect(exitsOf(withItem([5, 10]))).toEqual(['bedroom via gate'])
    expect(exitsOf(withSite([5, 10]))).toEqual(['bedroom via gate'])
    expect(kinds(withItem([5, 10]))).not.toContain('no_exit')
  })

  it('still lets a route pass through it', () => {
    expect(floorGraph(withItem([5, 10])).links.map((l) => `${l.rooms.join('-')} via ${l.via}`)).toContain('bedroom-yard via gate')
  })

  it('makes no exit of a door between two outdoor spaces', () => {
    const plan = edit(withItem([5, 10]), (c) => {
      c.walls.push(wall('ya', [10, 12], [15, 12]), wall('yb', [15, 12], [15, 8]), wall('yc', [15, 8], [10, 8]))
      c.rooms.push({ ...room('lawn', 'Lawn', ['ye', 'ya', 'yb', 'yc']), outdoor: 'garden' })
      c.openings.push(door('gap', 'ye', 1))
    })
    expect(exitsOf(plan)).toEqual(['bedroom via gate'])
  })
})

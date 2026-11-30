/**
 * ARE-93: a door out of an upper floor onto ground at its floor (`ontoGround`), or the door the
 * plan names as its front, is where a route out leaves, where the access measure comes in and
 * where the walk-through starts: a hillside house entered from the street on its top floor.
 */
import { describe, expect, it } from 'vitest'
import { floorElevations, type FloorPlan } from '@ongrid/floorplan/geometry'
import { edit, stairHouse } from '@ongrid/floorplan/test-support/plans'
import { routeBetween } from '../measure'
import { entranceOf } from '../access'
import { surveyPlan } from '../survey'
import { planWalk } from '../../describe/walk'

/** The stair house with no door out of its ground floor: the study's door upstairs is the street door. */
function hillside(change: (copy: FloorPlan) => void = () => {}): FloorPlan {
  return edit(stairHouse(), (copy) => {
    copy.openings = copy.openings.filter((o) => o.id !== 'front')
    change(copy)
  })
}

const street = (copy: FloorPlan): void => {
  copy.openings.find((o) => o.id === 'balcony')!.ontoGround = floorElevations(copy).floors.get('first')!.floorLevel
}

describe('a door onto the ground on an upper floor (ARE-93)', () => {
  it('finds no way out of the house when nothing says the upstairs door is at the ground', () => {
    expect(routeBetween(surveyPlan(hillside()), 'bedroom', 'outside')).toBeNull()
  })

  it('leaves from the bedroom below up the stair and out of the street door', () => {
    const route = routeBetween(surveyPlan(hillside(street)), 'bedroom', 'outside')!
    expect(route).not.toBeNull()
    expect(route.exit ?? route.steps.at(-1)!.via).toBe('balcony')
    expect(route.steps.map((s) => s.type)).toContain('stair')
    expect(route.floors.at(-1)).toBe('first')
  })

  it('comes in, and walks, from the named front door on the top floor', () => {
    const plan = hillside((copy) => {
      copy.front = { opening: 'balcony' }
    })
    const survey = surveyPlan(plan)
    expect(entranceOf(survey)).toEqual({ floor: 'first', doors: ['balcony'], front: true })
    expect(routeBetween(survey, 'bedroom', 'outside')?.steps.at(-1)!.via).toBe('balcony')
    const walk = planWalk(survey)
    expect(walk.floors.map((f) => f.floor)).toEqual(['first', 'ground'])
    expect(walk.floors[0]!.start).toBe('front')
    expect(walk.floors[0]!.stops[0]!.via).toBe('balcony')
  })

  it('walks the ground floor first when the front door is on it, as before', () => {
    const plan = edit(stairHouse(), (copy) => {
      copy.front = { opening: 'front' }
    })
    expect(planWalk(surveyPlan(plan)).floors.map((f) => f.floor)).toEqual(['ground', 'first'])
  })
})

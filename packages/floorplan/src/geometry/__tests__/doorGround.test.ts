/**
 * ARE-93: a door may state the ground it opens onto (`ontoGround`), and the door the plan names
 * as its front is entered from the ground, on whatever floor it stands. A hillside house entered
 * from the street on its top floor, and a stepped block entered at its top and its bottom, are
 * read as built: their street doors are ways out, and no door is said to open in mid-air.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../plan'
import { checkPlanSanity } from '../rules'
import { floorElevations } from '../elevations'
import { groundLevel, openingsBelowGround } from '../ground'
import { edit, stairHouse } from '../../test-support/plans'

const summary = (plan: FloorPlan): string[] =>
  checkPlanSanity(plan).findings.map((f) => `${f.code} ${f.floor} ${[...f.rooms, ...f.openings].join(',')}`)

/** The first floor's floor level, in the plan's datum. */
const firstLevel = (plan: FloorPlan): number => floorElevations(plan).floors.get('first')!.floorLevel

/** The stair house with no door out of its ground floor: entered only from the study's door upstairs. */
function hillside(change: (copy: FloorPlan) => void = () => {}): FloorPlan {
  return edit(stairHouse(), (copy) => {
    copy.openings = copy.openings.filter((o) => o.id !== 'front')
    change(copy)
  })
}

describe('a door states the ground it opens onto (ARE-93)', () => {
  it('reads the upstairs door in mid-air, and the house with no way out, when nothing says otherwise', () => {
    const found = summary(hillside())
    expect(found).toContain('door_to_outside_above_ground first study,balcony')
    expect(found.some((f) => f.startsWith('no_exit'))).toBe(true)
  })

  it('takes a top-floor street door onto ground at its floor as the way out', () => {
    const plan = hillside((copy) => {
      copy.openings.find((o) => o.id === 'balcony')!.ontoGround = firstLevel(copy)
    })
    expect(summary(plan)).toEqual([])
    const site = groundLevel(plan)
    const door = plan.openings.find((o) => o.id === 'balcony')!
    expect(site.doorGround('first', door)).toEqual({ height: 0, from: 'stated' })
    expect(site.wayOutBy('first', door)).toBe(true)
  })

  it('takes the named front door as the way out on its floor, with no level stated', () => {
    const plan = hillside((copy) => {
      copy.front = { opening: 'balcony' }
    })
    expect(summary(plan)).toEqual([])
    expect(groundLevel(plan).doorGround('first', plan.openings.find((o) => o.id === 'balcony')!)).toEqual({ height: 0, from: 'front' })
  })

  it('still says a named front door in mid-air when its own level says so', () => {
    const plan = hillside((copy) => {
      copy.front = { opening: 'balcony' }
      copy.openings.find((o) => o.id === 'balcony')!.ontoGround = firstLevel(copy) - 3
    })
    const found = checkPlanSanity(plan).findings
    const up = found.find((f) => f.code === 'door_to_outside_above_ground')!
    expect(up.openings).toEqual(['balcony'])
    expect(up.elevation).toBe(3)
  })

  it('says a ground-floor door in mid-air when the ground it opens onto lies below it', () => {
    const plan = edit(stairHouse(), (copy) => {
      copy.openings.find((o) => o.id === 'front')!.ontoGround = -3
    })
    const up = checkPlanSanity(plan).findings.filter((f) => f.code === 'door_to_outside_above_ground')
    expect(up.map((f) => [f.floor, f.openings[0], f.elevation])).toContainEqual(['ground', 'front', 3])
  })

  it('reads a stepped block entered at its top and its bottom with neither door flagged', () => {
    // The site's ground is stated at the top floor's level; the bottom door opens onto the lower street.
    const plan = edit(stairHouse(), (copy) => {
      const top = firstLevel(copy)
      copy.site = { ground: top }
      copy.openings.find((o) => o.id === 'balcony')!.ontoGround = top
      copy.openings.find((o) => o.id === 'front')!.ontoGround = 0
    })
    const flagged = checkPlanSanity(plan).findings.filter((f) => f.openings.includes('front') || f.openings.includes('balcony'))
    expect(flagged).toEqual([])
    expect(openingsBelowGround(plan).map((o) => o.opening)).not.toContain('front')
    // Without the bottom door's own level, it is below the stated ground, as before.
    const before = edit(plan, (copy) => {
      delete copy.openings.find((o) => o.id === 'front')!.ontoGround
    })
    expect(openingsBelowGround(before).map((o) => o.opening)).toContain('front')
  })

  it('reads a plan whose doors state nothing exactly as before', () => {
    expect(summary(stairHouse())).toEqual(summary(edit(stairHouse(), () => {})))
    const door = stairHouse().openings.find((o) => o.id === 'balcony')!
    expect(groundLevel(stairHouse()).doorGround('first', door)).toBeNull()
    expect(groundLevel(stairHouse()).wayOutBy('first', door)).toBe(false)
  })
})

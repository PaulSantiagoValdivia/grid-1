/**
 * VEW-104: which new openings take a stretch out of a wall that stands before the work, and which
 * rooms to be demolished stand where no room does after it.
 */
import { describe, expect, it } from 'vitest'
import { refurbishment, withShed } from '../../test-support/phases'
import { flat } from '../../test-support/plans'
import { parseFloorPlan } from '../../types/floorplan'
import { buildFloorPlan } from '../floorplan'
import { clearedRooms, wallCuts } from '../openingPhases'

describe('openings and rooms by phase (VEW-104)', () => {
  it('finds the new openings made through walls that stand before the work, not those in a new wall', () => {
    const drawing = buildFloorPlan(refurbishment())
    expect(wallCuts(drawing).map((o) => o.id).sort()).toEqual(['d-bath', 'win-living'])
  })

  it('finds the rooms to be demolished that no room stands on after the work', () => {
    expect(clearedRooms(buildFloorPlan(refurbishment()))).toEqual([])
    expect(clearedRooms(buildFloorPlan(withShed())).map((r) => r.id)).toEqual(['shed'])
  })

  it('finds neither in a plan with no phases', () => {
    const drawing = buildFloorPlan(parseFloorPlan(flat()))
    expect(wallCuts(drawing)).toEqual([])
    expect(clearedRooms(drawing)).toEqual([])
  })
})

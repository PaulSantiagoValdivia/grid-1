/**
 * ARE-86: the free wall of a room is its solid wall faces with no door, window or opening, less a
 * margin at each end of each free stretch.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { flat } from '@ongrid/floorplan/test-support/plans'
import { surveyPlan } from '../survey'
import { planTakeoff } from '../takeoff'

const survey = surveyPlan(parseFloorPlan(flat()))
const room = (id: string, margin?: number) => planTakeoff(survey, undefined, undefined, margin).rooms.find((r) => r.id === id)!

describe('the free wall of a room', () => {
  it('is the skirting where the room has only doors', () => {
    const hall = room('hall')
    expect(hall.freeWall).toBeCloseTo(hall.skirting, 6)
  })

  it('leaves out a window, which skirting counts as wall', () => {
    const kitchen = room('kitchen')
    expect(kitchen.skirting - kitchen.freeWall).toBeCloseTo(1.2, 6)
    expect(kitchen.perimeter - kitchen.freeWall).toBeCloseTo(0.9 + 1.2, 6)
  })

  it('loses the margin at both ends of every free stretch', () => {
    const [bare, kept] = [room('kitchen'), room('kitchen', 0.1)]
    expect(bare.freeWall - kept.freeWall).toBeCloseTo(6 * 0.2, 6)
  })

  it('is never below nothing, however large the margin', () => {
    expect(room('hall', 5).freeWall).toBe(0)
  })

  it('changes nothing else in the take-off', () => {
    const [a, b] = [room('kitchen'), room('kitchen', 0.3)]
    expect({ ...a, freeWall: 0 }).toEqual({ ...b, freeWall: 0 })
  })
})

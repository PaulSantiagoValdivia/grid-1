/**
 * ARE-118: parking bays against the walls, columns, doorways and rooms round them.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../../types/floorplan'
import { validatePlan } from '../validate'
import { bayPlaceIssues, bayRoom } from '../bayChecks'
import { indexPlan } from '../plan'
import { roomShapes } from '../items'
import { basementCarPark } from '../../test-support/parking'

const CODES = ['plan/bay-in-wall', 'plan/bay-on-column', 'plan/bay-blocks-doorway', 'plan/bay-in-room', 'plan/bay-outside-rooms']

/** The basement with its car park room given the use parking, and no columns unless asked. */
function carPark(bays: Record<string, unknown>[], extra: Record<string, unknown> = {}): FloorPlan {
  const plan = basementCarPark({ bays, columns: [], ...extra })
  return { ...plan, rooms: plan.rooms.map((room) => (room.id === 'car-park' ? { ...room, use: 'parking' } : room)) }
}

const notes = (plan: FloorPlan) =>
  validatePlan(plan)
    .issues.filter((issue) => CODES.includes(issue.code))
    .map((issue) => ({ code: issue.code, id: issue.id, hits: (issue as { hits?: readonly string[] }).hits ?? [], severity: issue.severity, message: issue.message }))

const bay = (id: string, at: [number, number], more: Record<string, unknown> = {}) => ({ id, at, width: 2.5, length: 5, floor: 'B1', ...more })

describe('a bay in a wall or on a column (ARE-118)', () => {
  it('says nothing of bays in the car park clear of its walls and columns', () => {
    expect(notes(carPark([bay('ok-1', [4, 13]), bay('ok-2', [6.5, 13]), bay('against-north', [20, 15.3])]))).toEqual([])
  })

  it('names a bay reaching across the north wall, with the wall and the depth', () => {
    const found = notes(carPark([bay('across', [20, 17])]))
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ code: 'plan/bay-in-wall', id: 'across', hits: ['b-n'], severity: 'warning' })
    expect(found[0]!.message).toBe('Bay "across" reaches 0.40 m into wall "b-n": no car stands across a wall.')
  })

  it('names a bay standing on a column', () => {
    const columns = [{ id: 'col-x', shape: 'square', width: 0.4, at: [20, 12], floor: 'B1' }]
    const found = notes(carPark([bay('on-col', [20, 12])], { columns }))
    expect(found.map((n) => [n.code, n.id, n.hits])).toEqual([['plan/bay-on-column', 'on-col', ['col-x']]])
  })

  it('says nothing of a column against a bay\'s side', () => {
    const columns = [{ id: 'col-x', shape: 'square', width: 0.4, at: [21.45, 12], floor: 'B1' }]
    expect(notes(carPark([bay('beside', [20, 12])], { columns }))).toEqual([])
  })

  it('names the lab basement\'s bays drawn to the walls\' centre lines, and those its columns stand in', () => {
    const issues = validatePlan(basementCarPark()).issues
    const ids = (code: string) => issues.filter((i) => i.code === code).map((i) => i.id)
    // Bays 9 and 16 run to the middle of the core's walls, 12 and 13 to the east and west walls'.
    expect(ids('plan/bay-in-wall')).toEqual(['bay-9', 'bay-12', 'bay-13', 'bay-16'])
    expect(ids('plan/bay-on-column').length).toBeGreaterThan(0)
  })
})

describe('a bay in front of a doorway (ARE-118)', () => {
  it('names a bay in front of the core door, with how much of the hole it covers', () => {
    // The core door is 1 m wide at x 12.5 to 13.5 in the wall at y = 7.6; a bay turned along the wall in front of it.
    const found = notes(carPark([bay('front', [13, 9.2], { turn: 90 })]))
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ code: 'plan/bay-blocks-doorway', id: 'front', hits: ['d-core'] })
    expect(found[0]!.message).toBe('Bay "front" stands in front of door "d-core", across 1.00 m of its 1.00 m hole, within 1.00 m of it: a car parked there shuts it.')
  })

  it('says nothing of a bay farther from the hole than the depth', () => {
    expect(notes(carPark([bay('back', [13, 10.5], { turn: 90 })]))).toEqual([])
  })

  it('names a bay before a doorless opening, the ramp\'s mouth', () => {
    const found = notes(carPark([bay('mouth', [1.95, 15.3])]))
    expect(found.map((n) => [n.code, n.hits])).toEqual([['plan/bay-blocks-doorway', ['ramp-mouth']]])
    expect(found[0]!.message).toContain('in front of opening "ramp-mouth", across 2.50 m of its 3.40 m hole')
  })

  it('takes a bay square behind a garage door, within its width, as the one it serves', () => {
    const garage = (turn: number, at: [number, number]) => carPark([bay('garage-bay', at, { turn })], {
      openings: [{ id: 'gd', wall: 'b-s1', type: 'door', kind: 'garage', offset: 2.5, width: 3, height: 2.1, sill: 0 }],
    })
    expect(notes(garage(0, [4, 2.8]))).toEqual([])
    // Turned along the door, it stands across it.
    expect(notes(garage(90, [4, 1.6])).map((n) => [n.code, n.hits])).toEqual([['plan/bay-blocks-doorway', ['gd']]])
  })

  it('names a bay square to a garage door that reaches past its width', () => {
    const plan = carPark([bay('wide', [2.5, 2.8])], {
      openings: [{ id: 'gd', wall: 'b-s1', type: 'door', kind: 'garage', offset: 2.5, width: 3, height: 2.1, sill: 0 }],
    })
    expect(notes(plan).map((n) => [n.code, n.hits])).toEqual([['plan/bay-blocks-doorway', ['gd']]])
  })
})

describe('a bay in no parking room (ARE-118)', () => {
  it('names a bay in the stair core, with its room and use', () => {
    const found = notes(carPark([bay('in-core', [13, 3.8], { width: 2, length: 3 })]))
    expect(found.map((n) => [n.code, n.hits])).toEqual([['plan/bay-in-room', ['core']]])
    expect(found[0]!.message).toBe('Bay "in-core" stands in room "Stair", whose use is stair, not parking.')
  })

  it('names a bay outside the building on a floor with a parking room', () => {
    const found = notes(carPark([bay('far', [60, 60])]))
    expect(found.map((n) => [n.code, n.id, n.hits])).toEqual([['plan/bay-outside-rooms', 'far', []]])
    expect(found[0]!.message).toBe('Bay "far" stands in no room of floor "B1", which has a parking room: it is outside the car park.')
  })

  it('says nothing of a bay outside on a floor with no parking room, or in a room of use other', () => {
    const plan = basementCarPark({ bays: [bay('far', [60, 60]), bay('in', [4, 13])], columns: [] })
    expect(notes(plan)).toEqual([])
  })

  it('finds the room a bay stands in by its middle', () => {
    const plan = carPark([bay('in', [4, 13])])
    expect(bayRoom(plan.bays![0]!, roomShapes(indexPlan(plan)))?.id).toBe('car-park')
    expect(bayRoom({ at: [60, 60], floor: 'B1' }, roomShapes(indexPlan(plan)))).toBeNull()
  })

  it('leaves out a broken wall', () => {
    const plan = carPark([bay('across', [20, 17])])
    expect(bayPlaceIssues(plan, indexPlan(plan), new Set(['b-n'])).map((i) => i.code)).toEqual([])
  })
})

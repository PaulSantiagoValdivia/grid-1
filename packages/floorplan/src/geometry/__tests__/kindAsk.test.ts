/** ARE-85: rooms written as a home's and named as no home's room is, in a plan that states no kind of building. */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../../types/floorplan'
import { namedAsNoHome, roomsNamedAsNoHome } from '../kindAsk'
import { buildingKind } from '../plausible'

const planOf = (rooms: readonly (readonly [string, string, string?])[], more: Record<string, unknown> = {}): FloorPlan =>
  ({ rooms: rooms.map(([name, use, floor], i) => ({ id: `r${i}`, name, use, ...(floor === undefined ? {} : { floor }) })), ...more }) as unknown as FloorPlan

describe('ARE-85: names no home\'s room has', () => {
  it.each(['Bed bay', 'Bed bay 12', 'Bay 3', 'Bay3', 'Bay A', 'Bay', 'Bed bay north', 'ICU bed 4', 'ICU2', 'HDU', 'Isolation room', 'Ward A', 'Side ward', 'Patient room', 'Triage', 'Sala de aislamiento', 'UCI 7', 'Resus'])('"%s" is one', (name) => {
    expect(namedAsNoHome(name)).toBe(true)
  })

  it.each(['Bedroom', 'Bedroom 2', 'Bay window room', 'Bay view bedroom', 'Bay-fronted lounge', 'Ward robe', 'Wardrobe', 'Edward', 'Box room', 'Living room', 'Dormitorio', 'Bombay', 'Isolated study', ''])('"%s" is not', (name) => {
    expect(namedAsNoHome(name)).toBe(false)
  })
})

describe('ARE-85: which plans are asked', () => {
  it('asks of a bedroom, living or dining room so named, and of no other use', () => {
    const plan = planOf([['Bed bay 1', 'bedroom'], ['Ward day room', 'living'], ['Ward dining', 'dining'], ['Ward store', 'storage'], ['Bedroom', 'bedroom']])
    expect(roomsNamedAsNoHome(plan).map((r) => r.id)).toEqual(['r0', 'r1', 'r2'])
    expect(buildingKind(plan)).toBe('any')
  })

  it('asks nothing once the plan states a kind, and reads a stated home as a home', () => {
    const rooms = [['Isolation room', 'bedroom']] as const
    expect(roomsNamedAsNoHome(planOf(rooms, { building: 'home' }))).toEqual([])
    expect(buildingKind(planOf(rooms, { building: 'home' }))).toBe('home')
    expect(roomsNamedAsNoHome(planOf(rooms, { building: 'health' }))).toEqual([])
  })

  it('reads a floor\'s own kind', () => {
    const floors = [{ id: 'ground', name: 'Ground', level: 0, building: 'health' }, { id: 'up', name: 'Up', level: 1 }]
    expect(roomsNamedAsNoHome(planOf([['Bed bay 1', 'bedroom', 'ground'], ['Bedroom', 'bedroom', 'up']], { floors }))).toEqual([])
    expect(roomsNamedAsNoHome(planOf([['Bed bay 1', 'bedroom', 'up']], { floors })).map((r) => r.id)).toEqual(['r0'])
  })

  it('leaves a home with ordinary names a home', () => {
    expect(buildingKind(planOf([['Bay window bedroom', 'bedroom'], ['Lounge', 'living']]))).toBe('home')
  })
})

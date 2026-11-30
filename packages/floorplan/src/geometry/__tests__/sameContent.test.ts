/**
 * MSG-38: what is worked out from a plan is kept by the plan's content, so a change re-checks only
 * the floors it touched; and a kept answer is always the answer worked out afresh.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { planAreaFigures } from '../areas'
import { planFloors, planForFloor } from '../floors'
import { deepFreeze } from '../kept'
import type { FloorPlan } from '../plan'
import { forgetKeptByContent, keptByContent, sameContent } from '../sameContent'
import { withTolerances } from '../tolerances'
import { validatePlan } from '../validate'
import { stairHouse, twoFloorHouse } from '../../test-support/plans'

afterEach(() => forgetKeptByContent())

/** The plan with one room renamed: every other part the very same object. */
function renamed(plan: FloorPlan, id: string, name: string): FloorPlan {
  return { ...plan, rooms: plan.rooms.map((room) => (room.id === id ? { ...room, name } : room)) }
}

/** The plan with one wall moved across by `by` metres: every other part the very same object. */
function moved(plan: FloorPlan, id: string, by: number): FloorPlan {
  return { ...plan, walls: plan.walls.map((wall) => (wall.id === id ? { ...wall, start: [wall.start[0] + by, wall.start[1]], end: [wall.end[0] + by, wall.end[1]] } : wall)) }
}

/** A copy that shares nothing and is not frozen, so nothing kept reaches it. */
const fresh = (plan: FloorPlan): FloorPlan => structuredClone(plan)

describe('the same content (MSG-38)', () => {
  it('holds two values the same only with the same values in the same places, their keys in the same order', () => {
    expect(sameContent({ a: 1, b: [1, 2, { c: 'x' }] }, { a: 1, b: [1, 2, { c: 'x' }] })).toBe(true)
    expect(sameContent({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(false)
    expect(sameContent({ a: undefined }, {})).toBe(false)
    expect(sameContent([1, 2], [1, 2, 3])).toBe(false)
    expect(sameContent(Number.NaN, Number.NaN)).toBe(true)
    expect(sameContent(0, -0)).toBe(false)
    const set = new Set([1])
    expect(sameContent({ s: set }, { s: new Set([1]) })).toBe(false)
    expect(sameContent({ s: set }, { s: set })).toBe(true)
  })
})

describe('a floor a change left as it was keeps its check (MSG-38)', () => {
  it('keeps the ground floor of a house whose study upstairs was renamed, and checks the first floor again', () => {
    const before = deepFreeze(twoFloorHouse())
    const after = deepFreeze(renamed(before, 'study', 'Office'))
    const ground = validatePlan(planForFloor(before, 'ground'))
    const first = validatePlan(planForFloor(before, 'first'))
    expect(validatePlan(planForFloor(after, 'ground')).issues).toBe(ground.issues)
    expect(validatePlan(planForFloor(after, 'first')).issues).not.toBe(first.issues)
    for (const floor of ['ground', 'first']) {
      expect(validatePlan(planForFloor(after, floor))).toEqual(validatePlan(planForFloor(fresh(after), floor)))
    }
  })

  it('checks again a floor whose check reads another floor, as a stair joins two', () => {
    const before = deepFreeze(stairHouse())
    const after = deepFreeze(renamed(before, 'study', 'Office'))
    const ground = validatePlan(planForFloor(before, 'ground'))
    expect(validatePlan(planForFloor(after, 'ground')).issues).not.toBe(ground.issues)
    expect(validatePlan(planForFloor(after, 'ground'))).toEqual(validatePlan(planForFloor(fresh(after), 'ground')))
  })

  it('answers a plan read again with the same content from what was kept for the first', () => {
    const first = deepFreeze(twoFloorHouse())
    const again = deepFreeze(twoFloorHouse())
    expect(validatePlan(again).issues).toBe(validatePlan(first).issues)
    expect(planAreaFigures(again)).toBe(planAreaFigures(first))
  })

  it('keeps nothing for a plan that is not frozen, nor while the tolerances are changed', () => {
    let runs = 0
    const work = (): number => ++runs
    const open = twoFloorHouse()
    keptByContent(open, 'test', work)
    keptByContent(open, 'test', work)
    expect(runs).toBe(2)
    const frozen = deepFreeze(twoFloorHouse())
    withTolerances({ passableWidth: 0.25 }, () => keptByContent(frozen, 'test', work))
    withTolerances({ passableWidth: 0.25 }, () => keptByContent(frozen, 'test', work))
    expect(runs).toBe(4)
    keptByContent(frozen, 'test', work)
    keptByContent(deepFreeze(twoFloorHouse()), 'test', work)
    expect(runs).toBe(5)
  })
})

const FIXTURES = resolve(__dirname, '../../../fixtures')

/** Every fixture plan the schema reads, by its file name. */
function fixtures(): [string, FloorPlan][] {
  const out: [string, FloorPlan][] = []
  const files = ['.', 'edits', 'rooms'].flatMap((folder) => readdirSync(join(FIXTURES, folder)).filter((file) => file.endsWith('.json')).map((file) => join(folder, file)))
  for (const name of files.sort()) {
    try {
      out.push([name, parseFloorPlan(JSON.parse(readFileSync(join(FIXTURES, name), 'utf8')))])
    } catch {
      // A fixture of a fault the schema refuses has no check to keep.
    }
  }
  return out
}

describe('a kept check is the check worked out afresh, over every fixture and a rename and a move of each (MSG-38)', () => {
  const plans = fixtures()

  it('reads a good number of fixtures', () => {
    expect(plans.length).toBeGreaterThanOrEqual(20)
  })

  it.each(plans)('%s', (_name, plan) => {
    const before = deepFreeze(plan)
    const room = before.rooms[before.rooms.length - 1]
    const wall = before.walls[0]
    const changes = [before, ...(room === undefined ? [] : [deepFreeze(renamed(before, room.id, `${room.name} renamed`))]), ...(wall === undefined ? [] : [deepFreeze(moved(before, wall.id, 0.1))])]
    for (const changed of changes) {
      // The plan before is worked out first, so what is kept for it is there to be reused.
      validatePlan(before)
      for (const floor of planFloors(before)) validatePlan(planForFloor(before, floor.id))
      const copy = fresh(changed)
      expect(validatePlan(changed)).toEqual(validatePlan(copy))
      expect(validatePlan(changed, undefined, { spaces: false })).toEqual(validatePlan(copy, undefined, { spaces: false }))
      for (const floor of planFloors(changed)) {
        expect(validatePlan(planForFloor(changed, floor.id))).toEqual(validatePlan(planForFloor(copy, floor.id)))
      }
      expect(planAreaFigures(changed)).toEqual(planAreaFigures(copy))
    }
  }, 60_000)
})

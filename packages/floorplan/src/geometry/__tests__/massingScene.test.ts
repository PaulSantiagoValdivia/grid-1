/**
 * ARE-92: massing drawn as solid blocks by storey, and framed by its outlines. A block of two
 * storeys 3 m high on a 12 by 8 outline, with no walls; and the same outline over a house of
 * walls 6 by 4, which it overhangs.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { planForFloor } from '../floors'
import { planBounds } from '../floorplan'
import { framedBounds, massingBlock } from '../massingScene'
import { buildScene } from '../scene3d'

const OUTLINE = [[2, 1], [14, 1], [14, 9], [2, 9]]

const block = () =>
  parseFloorPlan({
    version: '1',
    units: 'm',
    floors: [
      { id: 'ground', name: 'Ground floor', level: 0, height: 3, outline: OUTLINE },
      { id: 'first', name: 'First floor', level: 1, height: 3.5, outline: OUTLINE },
    ],
  })

const walled = () =>
  parseFloorPlan({
    version: '1',
    units: 'm',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0, height: 3, outline: OUTLINE }],
    walls: [
      { id: 'w1', start: [4, 3], end: [10, 3], thickness: 0.2, height: 3 },
      { id: 'w2', start: [10, 3], end: [10, 7], thickness: 0.2, height: 3 },
      { id: 'w3', start: [10, 7], end: [4, 7], thickness: 0.2, height: 3 },
      { id: 'w4', start: [4, 7], end: [4, 3], thickness: 0.2, height: 3 },
    ],
  })

describe('massingBlock', () => {
  it('raises each massing floor as its outline, solid from its floor to its own height', () => {
    const plan = block()
    const ground = massingBlock(planForFloor(plan, 'ground'))
    const first = massingBlock(planForFloor(plan, 'first'))
    expect(ground?.bottom).toBe(0)
    expect(ground?.top).toBe(3)
    expect(first?.top).toBe(3.5)
    expect(ground?.pieces).toHaveLength(1)
    expect(ground?.pieces[0]!.outline).toHaveLength(4)
    expect(ground?.pieces[0]!.holes).toEqual([])
    expect(new Set(ground?.pieces[0]!.outline.map((p) => `${p.x},${p.y}`))).toEqual(new Set(OUTLINE.map(([x, y]) => `${x},${y}`)))
  })

  it('gives no block for a floor with walls, nor for a whole plan of several floors', () => {
    expect(massingBlock(walled())).toBeNull()
    expect(massingBlock(block())).toBeNull()
  })

  it('is part of the scene a massing floor is built into, and of no other', () => {
    expect(buildScene(planForFloor(block(), 'first')).massing?.top).toBe(3.5)
    expect(buildScene(walled()).massing).toBeUndefined()
  })
})

describe('framedBounds', () => {
  it('frames the outlines of a plan with no walls, which planBounds leaves empty', () => {
    const plan = block()
    expect(planBounds(plan).width).toBe(0)
    const framed = framedBounds(plan)
    expect([framed.min.x, framed.min.y, framed.max.x, framed.max.y]).toEqual([2, 1, 14, 9])
  })

  it('takes in an outline wider than the walls', () => {
    const framed = framedBounds(walled())
    expect([framed.min.x, framed.min.y, framed.max.x, framed.max.y]).toEqual([2, 1, 14, 9])
  })

  it('is the walls alone when no floor states an outline', () => {
    const plan = walled()
    const bare = { ...plan, floors: plan.floors!.map((floor) => ({ ...floor, outline: undefined })) }
    expect(framedBounds(bare)).toEqual(planBounds(bare))
  })
})

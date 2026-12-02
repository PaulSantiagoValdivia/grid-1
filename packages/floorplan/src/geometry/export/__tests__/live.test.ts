import { describe, expect, it } from 'vitest'
import { flat, twoFloorHouse } from '../../../test-support/plans'
import { shownFloors, modelFloorLevels } from '../../camera'
import { LIVE_MODEL_SCALE, liveModel } from '../live'

describe('liveModel (VEW-110): the model the preview page draws itself', () => {
  it('holds every wall, room floor and opening under its plan id, on its floor', () => {
    const plan = twoFloorHouse()
    const model = liveModel(plan)
    const ids = (kind: string, floor: string) => new Set(model.parts.filter((p) => p.kind === kind && p.floor === floor).map((p) => p.id))
    expect(ids('wall', 'first')).toEqual(new Set(['u_s', 'u_e', 'u_n1', 'u_n2', 'u_w', 'u_mid']))
    expect(ids('floor', 'first')).toEqual(new Set(['landing', 'study']))
    for (const room of flat().rooms) expect(ids('floor', 'ground').has(room.id)).toBe(true)
    // A door's frame and leaf are both its own id, so a click on either selects the door.
    expect(model.parts.filter((p) => p.id === 'd_up').map((p) => p.kind)).toEqual(expect.arrayContaining(['frame', 'leaf']))
  })

  it('stands each floor at its height as the camera record does, in whole millimetres', () => {
    const plan = twoFloorHouse()
    const model = liveModel(plan)
    const levels = modelFloorLevels(plan)
    expect(model.floors.map((f) => [f.id, f.elevation])).toEqual([['ground', levels.get('ground')!.base], ['first', levels.get('first')!.base]])
    const first = model.parts.find((p) => p.kind === 'floor' && p.floor === 'first')!
    const lowest = Math.min(...first.points.filter((_, i) => i % 3 === 2)) / LIVE_MODEL_SCALE
    expect(lowest).toBeGreaterThanOrEqual(levels.get('first')!.base - 0.5)
    for (const part of model.parts) {
      expect(part.points.every(Number.isInteger)).toBe(true)
      expect(part.faces.length % 3).toBe(0)
      expect(Math.max(...part.faces)).toBeLessThan(part.points.length / 3)
    }
  })

  it('lists what a cut at each floor shows, as the 3D view cuts', () => {
    const plan = twoFloorHouse()
    const model = liveModel(plan)
    for (const floor of model.floors) expect(floor.shows).toEqual(shownFloors(plan, floor.id))
    expect(model.floors.find((f) => f.id === 'ground')!.shows).toEqual(['ground'])
  })

  it('gives the materials by index and a box round the model', () => {
    const model = liveModel(flat())
    for (const part of model.parts) expect(model.materials[part.material]).toBeDefined()
    expect(model.materials.find((m) => m.name === 'glass')!.opacity).toBeLessThan(1)
    expect(model.box).not.toBeNull()
    expect(model.box!.max[0]).toBeGreaterThan(model.box!.min[0])
  })
})

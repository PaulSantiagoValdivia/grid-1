// @vitest-environment jsdom
/**
 * VEW-110: the 3D view the preview page draws itself, with a stand-in for WebGL: the camera it
 * looks through is the camera record's, a drag turns it as the record's bearing and tilt turn, the
 * wheel zooms, a cut shows a floor and those under it, walking stands at eye height, and a click
 * on the id buffer gives back the part's plan id.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cameraRecord, type CameraRecord } from '@ongrid/floorplan/geometry'
import { liveModel } from '@ongrid/floorplan/geometry/export/live'
import { twoFloorHouse } from '@ongrid/floorplan/test-support/plans'
import { live3dMain, type LiveCamera, type LiveHooks, type LiveView } from '../live3d'
import { fakeWebgl, idColour, type FakeWebgl } from './fakeWebgl'

const plan = twoFloorHouse()
const model = liveModel(plan)
const record = (bearing = 30, tilt = 35, distance = 20): CameraRecord => cameraRecord(plan, { target: { room: null, point: [5, 4, 1] }, bearing, tilt, distance, focalLength: 35, cut: null })

let fake: FakeWebgl
let canvas: HTMLCanvasElement
let view: LiveView
let hooks: LiveHooks & { picks: Array<[string | null, boolean]>; moves: LiveCamera[] }

/** The view-projection matrix the last frame was drawn with. */
const lastMatrix = (): Float32Array => fake.calls.filter((c) => c.name === 'uniformMatrix4fv').at(-1)!.args[2] as Float32Array
const project = (m: Float32Array, p: readonly number[]): [number, number] => {
  const w = m[3]! * p[0]! + m[7]! * p[1]! + m[11]! * p[2]! + m[15]!
  return [(m[0]! * p[0]! + m[4]! * p[1]! + m[8]! * p[2]! + m[12]!) / w, (m[1]! * p[0]! + m[5]! * p[1]! + m[9]! * p[2]! + m[13]!) / w]
}
const along = (from: readonly number[], d: readonly number[], s: number): number[] => from.map((v, i) => v + d[i]! * s)
const pointer = (type: string, x: number, y: number, more: Record<string, unknown> = {}): void => {
  const event = new window.MouseEvent(type, { clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, ...more })
  canvas.dispatchEvent(event)
}

/** Draws the frame waiting, so the matrix is the view's now. */
const frame = async (): Promise<void> => {
  view.draw()
  await vi.advanceTimersByTimeAsync(40)
}

beforeEach(() => {
  vi.useFakeTimers()
  // jsdom's frames come from its timers.
  Object.assign(window, { requestAnimationFrame: (f: FrameRequestCallback) => setTimeout(() => f(Date.now()), 16) })
  fake = fakeWebgl()
  Object.assign(window, { WebGLRenderingContext: function WebGLRenderingContext() {} })
  canvas = document.createElement('canvas')
  document.body.append(canvas)
  canvas.getContext = (() => fake.gl) as unknown as HTMLCanvasElement['getContext']
  hooks = { picks: [], moves: [], pick(id, add) { this.picks.push([id, add]) }, moved(camera) { this.moves.push(camera) }, paper: () => [1, 1, 1] }
  view = live3dMain(window, canvas, hooks)
  view.load(model, 1.6)
  view.look(record() as unknown as LiveCamera)
})

afterEach(() => {
  view.stop()
  canvas.remove()
  vi.useRealTimers()
})

describe('the 3D view drawn in the page (VEW-110)', () => {
  it('keeps the stills where there is no WebGL', () => {
    const bare = document.createElement('canvas')
    bare.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']
    expect(live3dMain(window, bare, hooks).ok).toBe(false)
  })

  it('looks through the camera record: its target in the middle, its up upward', async () => {
    await frame()
    const r = record()
    const m = lastMatrix()
    const [x, y] = project(m, along(r.position, r.direction, 5))
    expect(Math.abs(x)).toBeLessThan(1e-4)
    expect(Math.abs(y)).toBeLessThan(1e-4)
    const [ux, uy] = project(m, along(along(r.position, r.direction, 5), r.up, 1))
    expect(Math.abs(ux)).toBeLessThan(1e-4)
    expect(uy).toBeGreaterThan(0)
    expect(view.camera()).toMatchObject({ bearing: r.bearing, tilt: r.tilt, distance: r.distance })
  })

  it('turns with a drag as the record turns, and gives the camera back on release', async () => {
    pointer('pointerdown', 100, 100)
    pointer('pointermove', 150, 120)
    pointer('pointerup', 150, 120)
    expect(hooks.moves).toHaveLength(1)
    const moved = hooks.moves[0]!
    expect(moved.bearing).toBeCloseTo(30 - 50 * 0.4, 6)
    expect(moved.tilt).toBeCloseTo(35 + 20 * 0.3, 6)
    // The record of that bearing and tilt is the one the view now draws.
    await frame()
    const r = record(moved.bearing, moved.tilt)
    const [x, y] = project(lastMatrix(), along(r.position, r.direction, 5))
    expect(Math.abs(x)).toBeLessThan(1e-4)
    expect(Math.abs(y)).toBeLessThan(1e-4)
  })

  it('zooms with the wheel, and gives the camera back once the wheel stops', async () => {
    canvas.dispatchEvent(new window.WheelEvent('wheel', { deltaY: 100, cancelable: true }))
    canvas.dispatchEvent(new window.WheelEvent('wheel', { deltaY: 100, cancelable: true }))
    expect(hooks.moves).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(500)
    expect(hooks.moves).toHaveLength(1)
    expect(hooks.moves[0]!.distance).toBeCloseTo(20 * 1.1 * 1.1, 6)
  })

  it('selects by the plan id of the part a click meets on the id buffer', () => {
    const index = model.parts.findIndex((p) => p.id === 'study')
    fake.pixel = idColour(index)
    pointer('pointerdown', 40, 40)
    pointer('pointerup', 41, 40, { shiftKey: true })
    expect(hooks.picks).toEqual([['study', true]])
    fake.pixel = [0, 0, 0, 0]
    pointer('pointerdown', 40, 40)
    pointer('pointerup', 40, 40)
    expect(hooks.picks.at(-1)).toEqual([null, false])
  })

  it('cuts at a floor: that floor and those under it, its roof left off', () => {
    const count = (floor: string | null): number => {
      view.cut(floor)
      fake.clear()
      view.pickAt(1, 1)
      return fake.draws()
    }
    const every = count(null)
    expect(every).toBe(model.parts.length)
    const ground = count('ground')
    expect(ground).toBe(model.parts.filter((p) => p.floor === null || (p.floor === 'ground' && p.kind !== 'roof' && p.kind !== 'parapet')).length)
    expect(ground).toBeLessThan(every)
  })

  it('walks at eye height, looking the way the orbit looked', async () => {
    expect(view.walk(true)).toBe(true)
    const walking = view.camera()!
    expect(walking.tilt).toBeCloseTo(0, 9)
    expect(walking.bearing).toBeCloseTo(30, 6)
    expect(walking.target.point[2]).toBeCloseTo(model.floors.find((f) => f.elevation === 0)!.elevation + 1.6, 6)
    // Forward, held for a second, at a walk.
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'w' }))
    await vi.advanceTimersByTimeAsync(1000)
    window.dispatchEvent(new window.KeyboardEvent('keyup', { key: 'w' }))
    const moved = hooks.moves.at(-1)!
    const walked = Math.hypot(moved.target.point[0]! - walking.target.point[0]!, moved.target.point[1]! - walking.target.point[1]!)
    expect(walked).toBeGreaterThan(0.5)
    expect(walked).toBeLessThan(2)
    expect(view.walk(false)).toBe(false)
  })
})

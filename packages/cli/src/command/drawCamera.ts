/**
 * VEW-111: the camera options of `grid draw --3d` (`--from`, `--tilt`, `--distance`), read and
 * made into one camera record through `framedCamera`, the function `grid_view kind=3d` asks, so
 * the two take the same words and refuse the same way. `--floor` is the floor cut away.
 */
import type { CameraRecord, FloorPlan } from '@ongrid/floorplan/geometry'
import { CameraRefused, framedCamera, type CameraAsk } from '../draw/cameraAsk'
import { SIDES, type Side } from '../draw/viewNames'
import { surveyPlan } from '../quantities/survey'
import { UsageError } from './options'

/** What the three options were given as. */
export interface CameraOptions {
  readonly from?: string
  readonly tilt?: string
  readonly distance?: string
}

/** Whether any camera option is given. */
export const hasCameraOption = (given: CameraOptions): boolean => given.from !== undefined || given.tilt !== undefined || given.distance !== undefined

const NUMBER = /^-?(\d+\.?\d*|\.\d+)$/

/** Checks the three options on their own, before the plan is read. */
export function checkCameraOptions(given: CameraOptions, drawsModel: boolean, savedView: boolean): void {
  if (!hasCameraOption(given)) return
  const named = [given.from !== undefined ? '--from' : '', given.tilt !== undefined ? '--tilt' : '', given.distance !== undefined ? '--distance' : ''].filter((w) => w !== '').join(', ')
  if (savedView) throw new UsageError(`${named} places a camera, and --view draws through the camera saved with the plan: leave ${named} or --view out.`)
  if (!drawsModel) throw new UsageError(`${named} places the camera of the 3D model: add --3d, or leave ${named} out.`)
  if (given.from !== undefined && !(SIDES as readonly string[]).includes(given.from)) {
    throw new UsageError(`--from takes one of ${SIDES.join(', ')}: got ${JSON.stringify(given.from)}.`)
  }
  for (const [text, flag] of [[given.tilt, '--tilt'], [given.distance, '--distance']] as const) {
    if (text !== undefined && !NUMBER.test(text)) throw new UsageError(`${flag} takes a number: got ${JSON.stringify(text)}.`)
  }
  if (given.distance !== undefined && !(Number(given.distance) > 0)) throw new UsageError(`--distance takes metres above 0: got ${JSON.stringify(given.distance)}.`)
}

/** The camera the options ask for, on the floor cut away, or a usage error saying why it cannot be set. */
export function drawCamera(plan: FloorPlan, given: CameraOptions, floor: string | undefined): CameraRecord {
  const ask: CameraAsk = {
    ...(given.from === undefined ? {} : { from: given.from as Side }),
    ...(given.tilt === undefined ? {} : { tilt: Number(given.tilt) }),
    ...(given.distance === undefined ? {} : { distance: Number(given.distance) }),
    ...(floor === undefined ? {} : { cut: floor }),
  }
  try {
    return framedCamera(plan, surveyPlan(plan), ask).camera
  } catch (error) {
    if (error instanceof CameraRefused) throw new UsageError(error.message)
    throw error
  }
}

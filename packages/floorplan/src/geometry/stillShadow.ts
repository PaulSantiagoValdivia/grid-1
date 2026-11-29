/**
 * VEW-93: the shadow a presentation still lays on the ground, from the still's own light.
 *
 * The still's light shines from a way on the drawing and an elevation, the sun's at a moment
 * (CNT-58) or Grid's fixed light. What casts a shadow and how it falls are the sun's
 * (`sunCasters`, `shadowsOn`): the floors' outlines, the walls round outdoor space, fences and
 * trees, cast on the level ground. `softGroundShadow` gives that shadow with the light turned a
 * little round and up and down (`shadowSpread`), which, laid over each other faintly, give the
 * shadow a soft edge. Drawn only: never measured.
 *
 * Pure: no DOM, no clock.
 */
import type { MultiPolygon } from 'polygon-clipping'
import type { FloorPlan } from './plan'
import { shadowsOn, sunCasters, type ShadowLight } from './sunShade'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'

/** A light: the level way toward it on the drawing (any length) and its elevation in degrees above the horizon. */
export interface GroundLight {
  readonly toward: Vec2
  readonly elevation: number
}

function asShadowLight(light: GroundLight): ShadowLight {
  const across = Math.hypot(light.toward.x, light.toward.y)
  const up = across > 0 && light.elevation >= tolerance('sunLowest')
  return {
    up,
    toward: across > 0 ? { x: light.toward.x / across, y: light.toward.y / across } : { x: 0, y: 1 },
    shadowPerMetre: up ? 1 / Math.tan((light.elevation * Math.PI) / 180) : null,
  }
}

/** The shadow the plan casts on the ground from `light`, in the floors' datum on plan. Empty when the light is too low or straight overhead has nothing to cast. */
export function groundShadow(plan: FloorPlan, light: GroundLight): MultiPolygon {
  return shadowsOn(sunCasters(plan), asShadowLight(light))
}

/**
 * The shadow from `light` and from the light turned `shadowSpread` round either way, up and down,
 * and both: nine shadows, the light's own first, to be laid faintly over each other.
 */
export function softGroundShadow(plan: FloorPlan, light: GroundLight): MultiPolygon[] {
  const spread = limit('shadowSpread')
  const turn = (degrees: number): Vec2 => {
    const r = (degrees * Math.PI) / 180
    return { x: light.toward.x * Math.cos(r) - light.toward.y * Math.sin(r), y: light.toward.x * Math.sin(r) + light.toward.y * Math.cos(r) }
  }
  const steps = [0, spread, -spread]
  const lights: GroundLight[] = steps.flatMap((round) => steps.map((up) => ({ toward: round === 0 ? light.toward : turn(round), elevation: light.elevation + up })))
  return lights.map((l) => groundShadow(plan, l)).filter((s) => s.length > 0)
}

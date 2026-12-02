/**
 * VEW-112: a step inside a floor (LVL-7), said and marked. `planSteps` gives every edge where two
 * rooms at different levels meet; here they are gathered by the pair of rooms they join, so a
 * description can say "150 mm below the hall" once and the drawing can put one level mark on
 * each pair, however many openings or dividing lines the step runs along.
 *
 * The room a mark stands in is the one further off its storey's floor (the genkan, not the hall;
 * the stage, not the ballroom), and on a tie the lower one. Its figure is that room's floor less
 * the other's: negative below, positive above. Pure, and never throws.
 */

import type { FloorPlan } from './plan'
import type { PlanStep } from './steps'
import { roomFloorOffset } from './steps'
import type { Vec2 } from './vec2'

/** Two rooms a step joins, once: `upper`'s floor stands `rise` metres above `lower`'s. */
export interface RoomStepPair {
  readonly upper: string
  readonly lower: string
  readonly rise: number
}

/** One level mark: the room it stands in, its floor against the other room's, and where it goes. */
export interface StepLevelMark {
  /** The room the mark stands in. */
  readonly room: string
  /** The room across the step. */
  readonly other: string
  /** `room`'s floor less `other`'s, in metres: negative below, positive above. */
  readonly by: number
  /** The middle of the pair's longest step edge. */
  readonly at: Vec2
  /** The unit direction from `at` into `room`. */
  readonly into: Vec2
}

const pairKey = (step: PlanStep): string => `${step.upper}\u0000${step.lower}`

const edgeLength = (step: PlanStep): number => Math.hypot(step.to.x - step.from.x, step.to.y - step.from.y)

/** Each pair of rooms the steps join, once, in the order their first step comes. */
export function roomStepPairs(steps: readonly PlanStep[]): RoomStepPair[] {
  const pairs = new Map<string, RoomStepPair>()
  for (const step of steps) if (!pairs.has(pairKey(step))) pairs.set(pairKey(step), { upper: step.upper, lower: step.lower, rise: step.rise })
  return [...pairs.values()]
}

/** One level mark for each pair of rooms the steps join, at the middle of its longest step. */
export function stepLevelMarks(plan: FloorPlan, steps: readonly PlanStep[]): StepLevelMark[] {
  if (steps.length === 0) return []
  const offsets = new Map(plan.rooms.map((room) => [room.id, roomFloorOffset(room)] as const))
  const longest = new Map<string, PlanStep>()
  for (const step of steps) {
    const kept = longest.get(pairKey(step))
    if (kept === undefined || edgeLength(step) > edgeLength(kept)) longest.set(pairKey(step), step)
  }
  return [...longest.values()].map((step) => {
    const inUpper = Math.abs(offsets.get(step.upper) ?? 0) > Math.abs(offsets.get(step.lower) ?? 0)
    return {
      room: inUpper ? step.upper : step.lower,
      other: inUpper ? step.lower : step.upper,
      by: inUpper ? step.rise : -step.rise,
      at: { x: (step.from.x + step.to.x) / 2, y: (step.from.y + step.to.y) / 2 },
      into: inUpper ? { x: -step.down.x, y: -step.down.y } : step.down
    }
  })
}

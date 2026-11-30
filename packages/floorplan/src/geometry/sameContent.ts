/**
 * MSG-38: what is worked out from a plan, kept by the plan's content, so a change re-checks only
 * the floors it touched. `keptFor` keeps an answer with the plan object itself; a change makes a
 * new plan, and a plan read again from its file is a new object too, so nothing kept that way
 * reaches the next version. This store keeps the last few answers by what the plan holds: a plan,
 * or one floor's slice (`planForFloor`), holding the very same values as one worked out before is
 * given that answer.
 *
 * A floor's slice is given an earlier answer only when that answer read the slice alone: its
 * whole plan was never read while it was worked out (`wholeReadCount`), nor before for that slice,
 * and the slice holds no pieces of walls through floors, which lead back to their whole walls
 * (`sliceReachesOut`). So a floor whose own parts a change left as they were keeps its answer, and
 * a floor that reads another floor (a stair, a flat on two floors) is worked out again.
 *
 * Only a frozen plan is kept, as with `keptFor` (a plan never changes in place once read), and
 * nothing is kept or read back while the tolerance table is changed for a call.
 */
import { isFloorSlice, sliceReachesOut, wholePlan, wholeReadCount } from './floors'
import type { FloorPlan } from './plan'
import { tolerancesChanged } from './tolerances'

/** How many plans one kind of answer keeps per floor (a plan before and after a change). */
export const KEPT_BY_CONTENT_PER_FLOOR = 2

/** How many kinds of answer and floors are kept in all, the least recently used dropped first. */
export const KEPT_BY_CONTENT_SLOTS = 512

interface Entry {
  readonly plan: FloorPlan
  readonly value: unknown
}

/** The answers kept, by the kind of answer, the floor and whether the plan is a slice; a Map keeps them in the order last used. */
const store = new Map<string, Entry[]>()

const PLAIN = new Set<unknown>([Object.prototype, Array.prototype, null])

/**
 * Whether two values hold the same content: the same numbers, text and flags in the same places,
 * with their keys in the same order (a reader may go through them in order). Anything but plain
 * objects and lists is the same only when it is the very same object.
 */
export function sameContent(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  const proto = Object.getPrototypeOf(a)
  if (proto !== Object.getPrototypeOf(b) || !PLAIN.has(proto)) return false
  if (Array.isArray(a)) {
    const list = b as readonly unknown[]
    if (a.length !== list.length) return false
    for (let i = 0; i < a.length; i++) if (!sameContent(a[i], list[i])) return false
    return true
  }
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) return false
  for (let i = 0; i < keysA.length; i++) {
    const key = keysA[i]!
    if (key !== keysB[i]) return false
    if (!sameContent((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])) return false
  }
  return true
}

/**
 * What `work` gives for `plan` and `key`: the answer kept for a plan of the same content when
 * there is one, else worked out and kept when it may be (see the header). `key` names the kind of
 * answer and everything else it was worked out from.
 */
export function keptByContent<T>(plan: FloorPlan, key: string, work: () => T): T {
  if (!Object.isFrozen(plan) || tolerancesChanged()) return work()
  const slice = isFloorSlice(plan)
  if (slice && sliceReachesOut(plan)) return work()
  const slot = `${key}\u0000${slice ? `floor\u0000${wholePlan(plan).floor}` : 'whole'}`
  const list = store.get(slot) ?? []
  const found = list.find((entry) => entry.plan === plan || sameContent(entry.plan, plan))
  if (found !== undefined) {
    store.delete(slot)
    store.set(slot, [found, ...list.filter((entry) => entry !== found)])
    return found.value as T
  }
  const reads = wholeReadCount()
  const value = work()
  if (slice && (wholeReadCount() !== reads || sliceReachesOut(plan))) return value
  store.delete(slot)
  store.set(slot, [{ plan, value }, ...list].slice(0, KEPT_BY_CONTENT_PER_FLOOR))
  while (store.size > KEPT_BY_CONTENT_SLOTS) store.delete(store.keys().next().value!)
  return value
}

/** Every answer kept by content dropped: for a test that holds a kept answer to a fresh one. */
export function forgetKeptByContent(): void {
  store.clear()
}

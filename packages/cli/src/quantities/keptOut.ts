/**
 * ARE-107: the rooms a route keeps out of, while one call runs. The way graph (`wayGraph`) and
 * the route search (`routeBetween`) read it, so the way, its walked length and the way for a body
 * (`wideRoute`) all keep out of the same rooms. Nothing is kept out of outside `keepingOut`.
 */

let keptOut: ReadonlySet<string> = new Set()

/** Whether a route may not step into `room` now. */
export function isKeptOut(room: string): boolean {
  return keptOut.has(room)
}

/** `find` run with every step into `rooms` left out of the ways it searches. */
export function keepingOut<T>(rooms: ReadonlySet<string>, find: () => T): T {
  const before = keptOut
  keptOut = rooms
  try {
    return find()
  } finally {
    keptOut = before
  }
}

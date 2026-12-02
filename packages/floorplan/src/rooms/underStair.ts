/**
 * WRT-106: a room under a stair's flight in rooms text (`under <stair>` on a room line).
 *
 *   room <id> "<name>" <use|-> under <stair> [<length>]
 *
 * The room stands beneath the high end of a straight stair the text lays in a room (`stair ... in
 * <room>, <w> wide, straight, runs <side>`), on the lower of the two floors it joins. It is as wide
 * as the flight, its inside faces a wall's thickness in from the flight's edges so its walls stand
 * under the flight, or on the stair room's face where the strip between that face and the flight is
 * narrower than `underStairStrip`. It runs from the stair room's face at the high end back the
 * length written, else `underStairShare` of the stair room's length (to the flight's middle), never
 * into the landing at the foot. The stair room is cut round it and its walls; the stair is laid in
 * the stair room as written, and the stair room on the floor above is whole.
 *
 * Once the stairs are laid out, each wall between the room and the stair room has its top set under
 * the flight's soffit at its two ends (`soffitAt`), so the walls slope up under the flight.
 *
 * Pure: a stair room's box and a stair's words in, the room's box out, or the reason there is none.
 */
import { flightProfile } from '../geometry/stairSection'
import type { StairLayout } from '../geometry/stairs'
import { tolerance } from '../geometry/tolerances'
import { lineInBox, type Box, type StairWords } from './stairs'

type P = readonly [number, number]

/** What a room line says after `under`: the stair, and how far back from its high end the room runs. */
export interface UnderWords {
  readonly stair: string
  readonly length: number | null
}

/** Why a room cannot stand under the stair as written, with what the refusal names. */
export type UnderRefusal =
  | { readonly why: 'notStraight'; readonly shape: string }
  | { readonly why: 'noRoom' }
  | { readonly why: 'pastFoot'; readonly most: number }
  | { readonly why: 'narrow'; readonly width: number }

/** The room under the flight: its inside faces, and how far back from the high end it runs. */
export interface UnderPlaced {
  readonly box: Box
  readonly length: number
}

/**
 * The inside faces of a room under the high end of a straight stair laid in the room `host` (its
 * inside faces), its walls `t` thick; `highAtHead` when the walking line climbs toward its head.
 * Throws `StairRefused` when the stair does not fit the room, as the stair line would be refused.
 */
export function underStair(host: Box, hostId: string, words: StairWords, highAtHead: boolean, t: number, length: number | null): UnderPlaced | UnderRefusal {
  if (words.run !== undefined || words.runs === undefined) return { why: 'noRoom' }
  const shape = words.shape ?? 'straight'
  if (shape !== 'straight') return { why: 'notStraight', shape }
  const w = words.width
  const line = lineInBox(host, w, 'straight', words.runs, undefined, words.along, hostId)
  const ns = words.runs === 'north' || words.runs === 'south'
  const ai = ns ? 1 : 0
  const ci = ns ? 0 : 1
  const [a0, a1, c0, c1] = [host[ai]!, host[ai + 2]!, host[ci]!, host[ci + 2]!]
  const long = a1 - a0
  const near = tolerance('joint')
  // The landing at the foot stays the stair room's: the room and its wall end short of it.
  const most = long - w - t
  const len = length ?? long * tolerance('underStairShare')
  if (len > most + near) return { why: 'pastFoot', most }
  const toward = words.runs === 'north' || words.runs === 'east'
  const [s0, s1] = toward === highAtHead ? [a1 - len, a1] : [a0, a0 + len]
  const middle = line[0]![ci]!
  const e0 = middle - w / 2
  const e1 = middle + w / 2
  const strip = tolerance('underStairStrip')
  const lo = e0 - c0 <= strip + near ? c0 : e0 + t
  const hi = c1 - e1 <= strip + near ? c1 : e1 - t
  if (hi - lo <= near) return { why: 'narrow', width: w }
  const box: Box = ns ? [lo, s0, hi, s1] : [s0, lo, s1, hi]
  return { box, length: len }
}

/**
 * The height above the floor the stair starts from of the flight's soffit over a point: measured
 * along the flight from its foot, the underside of its waist (`flightProfile`), held at the head's
 * past the flight's end and never below the floor.
 */
export function soffitAt(layout: StairLayout, point: P): number {
  const flight = layout.flights[0]!
  const profile = flightProfile(layout, flight)
  const dx = flight.to.x - flight.from.x
  const dy = flight.to.y - flight.from.y
  const L = Math.hypot(dx, dy)
  const along = L === 0 ? 0 : ((point[0] - flight.from.x) * dx + (point[1] - flight.from.y) * dy) / L
  const s = Math.min(profile.length, Math.max(0, (along / L) * profile.length))
  return profile.bottomAt(s) - layout.lower.level
}

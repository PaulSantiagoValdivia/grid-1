/**
 * WRT-109: doors, windows or doorless openings repeated along a room's side, added to a plan
 * already written: "sixty dock doors along the warehouse's south side, a metre clear at each end".
 * It writes one opening pattern (C12) on the wall along that side, its margins set so its openings
 * stay on the room's stretch of the wall (`patternOnStretch`, the same as a rooms text `pattern`
 * line), and refuses one whose openings cannot all be placed, with the check's words.
 */
import { kindFits } from '@ongrid/floorplan/geometry'
import { patternOnStretch, patternPlaced } from '@ongrid/floorplan/rooms'
import { english, said } from '@ongrid/floorplan/messages'
import type { OpeningKind, OpeningPattern } from '@ongrid/floorplan/types/floorplan'
import { quoted } from '../fs/projectFiles'
import type { Survey } from '../quantities/survey'
import { emptyPatch, wallOnSide, type Direction, type Patch } from './edits'
import { freshId, usedIds } from './merge'
import { EditRefused } from './refused'

/** The size an opening of a pattern has when the request gives none: rooms text's own defaults. */
const DEFAULTS = {
  door: { width: 0.9, height: 2.1, sill: 0 },
  window: { width: 1.2, height: 1.2, sill: 0.9 },
  opening: { width: 0.9, height: 2.1, sill: 0 },
} as const

export interface PatternOpeningRequest {
  readonly type: OpeningPattern['opening']['type']
  readonly room: string
  readonly side: Direction
  readonly count?: number
  readonly every?: number
  /** Clear at both ends of the side. */
  readonly margins?: number
  readonly width?: number
  readonly height?: number
  readonly sill?: number
  readonly kind?: OpeningKind
  readonly floors?: readonly string[]
  readonly id?: string
}

export function addPatternOpening(survey: Survey, request: PatternOpeningRequest): Patch {
  const plan = survey.plan
  if (request.count === undefined && request.every === undefined) throw new EditRefused(english(said('edit.pattern.howMany')))
  if (request.count !== undefined && !Number.isInteger(request.count)) throw new EditRefused(english(said('edit.pattern.whole', { count: request.count })))
  if (request.kind !== undefined && !kindFits(request.type, request.kind)) throw new EditRefused(english(said('edit.pattern.kind', { type: request.type, kind: request.kind })))
  const found = wallOnSide(survey, request.room, request.side)
  const size = DEFAULTS[request.type]
  const taken = new Set([...usedIds(survey), ...(plan.patterns ?? []).map((p) => p.id)])
  if (request.id !== undefined && taken.has(request.id)) throw new EditRefused(english(said('edit.pattern.idTaken', { id: quoted(request.id) })))
  const id = request.id ?? freshId(taken, `pattern-${request.room}-${request.side}`)
  const pattern = patternOnStretch(found, {
    id,
    opening: {
      type: request.type,
      width: request.width ?? size.width,
      height: request.height ?? size.height,
      sill: request.sill ?? size.sill,
      ...(request.kind === undefined ? {} : { kind: request.kind }),
    },
    ...(request.count === undefined ? {} : { count: request.count }),
    ...(request.every === undefined ? {} : { spacing: request.every }),
    ...(request.margins === undefined ? {} : { margins: { low: request.margins, high: request.margins } }),
    ...(request.floors === undefined ? {} : { floors: request.floors }),
  })
  const placed = patternPlaced(plan, pattern)
  if (placed.problem !== null) throw new EditRefused(english(said('edit.pattern.notPlaced', { why: placed.problem })))
  const room = quoted(survey.byId.get(request.room)?.facts.name ?? request.room)
  const done = english(said('edit.pattern.placed', { id: quoted(id), count: placed.count, type: request.type, width: pattern.opening.width.toFixed(2), side: request.side, room, wall: quoted(found.wall.id) }))
  return { ...emptyPatch([done]), lists: new Map([['patterns', { remove: new Set<string>(), add: [pattern as unknown as Record<string, unknown>] }]]), extra: { pattern: id, placed: placed.count } }
}

/**
 * ARE-92: the outlines of massing floors (C17: an outline and no walls) moved, turned and resized
 * as one, on every floor of a building at once, as one patch through `writeChange`.
 *
 * The floors are the buildings' floors and the floors named, or every floor that states an outline
 * when none is named. Every change is made about one centre, the middle of the box round all their
 * outlines, so floors stacked on each other stay so: resized first (by `scale`, or to a `width`
 * east-west and a `depth` north-south), then turned (`turn`, degrees counter-clockwise), then moved
 * (`dx`, `dy`). A floor with walls on it is refused by name: its outline follows its walls, which
 * `grid_move` moves. Nothing but the floors' outlines changes.
 */
import { isMassing, tolerance } from '@ongrid/floorplan/geometry'
import type { Survey } from '../quantities/survey'
import { emptyPatch, listed, type Patch } from './edits'
import { EditRefused } from './refused'

export interface OutlineRequest {
  /** Buildings or floors, by id; every floor that states an outline when empty. */
  readonly ids: readonly string[]
  readonly dx?: number
  readonly dy?: number
  /** Degrees counter-clockwise. */
  readonly turn?: number
  /** One factor both ways. */
  readonly scale?: number
  /** Metres east-west and north-south, of the box round every outline named. */
  readonly width?: number
  readonly depth?: number
}

type Pair = [number, number]

const exact = (value: number): number => Math.round(value * 1e6) / 1e6 + 0
const M = (v: number): string => `${Math.round(v * 1000) / 1000 + 0} m`
const way = (v: number, plus: string, minus: string): string => (v === 0 ? '' : `${M(Math.abs(v))} ${v > 0 ? plus : minus}`)

/** The floors the ids name, in plan order, each stating an outline. */
function floorsNamed(survey: Survey, ids: readonly string[]): string[] {
  const plan = survey.plan
  const floors = plan.floors ?? []
  const outlined = floors.filter((f) => f.outline !== undefined).map((f) => f.id)
  if (ids.length === 0) {
    if (outlined.length === 0) throw new EditRefused('No floor of the plan states an outline. Write the massing first: a floor with its outline and no walls.')
    return outlined
  }
  const buildings = new Map((plan.buildings ?? []).map((b) => [b.id, b.floors]))
  const wanted = new Set<string>()
  for (const id of new Set(ids)) {
    const own = buildings.get(id)
    if (own !== undefined) {
      const shaped = own.filter((f) => outlined.includes(f))
      if (shaped.length === 0) throw new EditRefused(`Building ${id} has no floor that states an outline.`)
      for (const f of shaped) wanted.add(f)
      continue
    }
    if (outlined.includes(id)) {
      wanted.add(id)
      continue
    }
    if (floors.some((f) => f.id === id)) throw new EditRefused(`Floor ${id} states no outline.`)
    const known = [...(buildings.size === 0 ? [] : [`its buildings: ${listed([...buildings.keys()], 8)}`]), `its floors with an outline: ${listed(outlined, 8)}`]
    throw new EditRefused(`The plan has no building or floor ${id}. Give ${known.join('; ')}.`)
  }
  return outlined.filter((f) => wanted.has(f))
}

/** The patch that moves, turns and resizes the outlines of the floors the request names. */
export function shapeOutlines(survey: Survey, request: OutlineRequest): Patch {
  const plan = survey.plan
  const asked = [request.dx, request.dy, request.turn, request.scale, request.width, request.depth].some((v) => v !== undefined)
  if (!asked) throw new EditRefused('Give what to change: dx and dy, turn, scale, or width and depth.')
  if (request.scale !== undefined && (request.width !== undefined || request.depth !== undefined)) throw new EditRefused('Give scale or width and depth, not both: each says how large the outlines become.')
  const floors = floorsNamed(survey, request.ids)
  const walled = floors.filter((f) => !isMassing(plan, f))
  if (walled.length > 0) throw new EditRefused(`${walled.length === 1 ? 'Floor' : 'Floors'} ${listed(walled, 6)} ${walled.length === 1 ? 'has' : 'have'} walls, which the outline follows: move the building with grid_move, or name only floors with no walls.`)

  const outlines = new Map(floors.map((id) => [id, (plan.floors ?? []).find((f) => f.id === id)!.outline! as Pair[]]))
  const points = [...outlines.values()].flat()
  const [x0, x1] = [Math.min(...points.map((p) => p[0])), Math.max(...points.map((p) => p[0]))]
  const [y0, y1] = [Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[1]))]
  const centre: Pair = [(x0 + x1) / 2, (y0 + y1) / 2]
  const sx = request.scale ?? (request.width === undefined ? 1 : request.width / (x1 - x0))
  const sy = request.scale ?? (request.depth === undefined ? 1 : request.depth / (y1 - y0))
  const angle = ((request.turn ?? 0) * Math.PI) / 180
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const by: Pair = [request.dx ?? 0, request.dy ?? 0]
  const shaped = (p: Pair): Pair => {
    const [u, v] = [(p[0] - centre[0]) * sx, (p[1] - centre[1]) * sy]
    return [exact(centre[0] + u * cos - v * sin + by[0]), exact(centre[1] + u * sin + v * cos + by[1])]
  }

  const changes = new Map<string, Record<string, unknown>>()
  let furthest = 0
  for (const [id, outline] of outlines) {
    const next = outline.map(shaped)
    furthest = Math.max(furthest, ...next.map((p, i) => Math.hypot(p[0] - outline[i]![0], p[1] - outline[i]![1])))
    changes.set(id, { outline: next })
  }
  if (furthest < tolerance('noLength')) throw new EditRefused('That changes no outline: they are that size, that way round and there already. Nothing was written.')

  const how = [
    ...(sx !== 1 || sy !== 1 ? [`resized to ${M((x1 - x0) * sx)} by ${M((y1 - y0) * sy)}`] : []),
    ...(angle !== 0 ? [`turned ${Math.round((request.turn ?? 0) * 1000) / 1000 + 0}°`] : []),
    ...(by[0] !== 0 || by[1] !== 0 ? [`moved ${[way(by[0], 'east', 'west'), way(by[1], 'north', 'south')].filter((w) => w !== '').join(' and ')}`] : []),
  ]
  return {
    ...emptyPatch([`The outlines of ${floors.length === 1 ? 'floor' : 'floors'} ${listed(floors, 8)} ${how.join(', then ')}, about (${exact(centre[0])}, ${exact(centre[1])}). Nothing else in the plan changed.`]),
    parts: new Map([['floors', changes]]),
    extra: { floors, centre: [exact(centre[0]), exact(centre[1])] },
  }
}

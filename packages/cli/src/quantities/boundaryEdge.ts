/**
 * ARE-94: an edge of the site's boundary as something to measure to. A measure between two things
 * may name `edge:south` (the edge that faces south, or `edge:north-east` for a slanted one) or
 * `edge:2` (the edge numbered 2, as grid_measure what=site and grid_check number them).
 */
import { COMPASS_POINTS, plotBoundary, type BoundaryEdge, type FloorPlan } from '@ongrid/floorplan/geometry'
import type { Thing } from './measure'

const PREFIX = /^\s*edge\s*:\s*/i

/** True when the text names a boundary edge rather than a thing of the plan. */
export function isEdgeTarget(text: unknown): text is string {
  return typeof text === 'string' && PREFIX.test(text)
}

/** Why an edge cannot be measured to; the caller wraps it in its own refusal. */
export class EdgeTargetError extends Error {
  override readonly name = 'EdgeTargetError'
}

const listed = (edges: readonly BoundaryEdge[]): string => edges.map((e) => `edge:${e.edge} (faces ${e.faces})`).join(', ')

/** The boundary edge a target names, as a line of two points on the ground, with how to name it. */
export function boundaryEdgeThing(plan: FloorPlan, text: string): { thing: Thing; label: string } {
  const boundary = plotBoundary(plan)
  if (boundary === null) throw new EdgeTargetError(`${text.trim()} names an edge of the site's boundary, and the plan states none; grid_set_site boundary states it.`)
  if (boundary.problem !== null) throw new EdgeTargetError(`The site's boundary cannot be measured to: ${boundary.problem}`)
  const word = text.replace(PREFIX, '').trim().toLowerCase()
  const edges = /^\d+$/.test(word)
    ? boundary.edges.filter((e) => e.edge === Number(word))
    : (COMPASS_POINTS as readonly string[]).includes(word) ? boundary.edges.filter((e) => e.faces === word) : null
  if (edges === null) throw new EdgeTargetError(`edge: takes the way an edge faces (${COMPASS_POINTS.join(', ')}) or its number, such as edge:south or edge:2; the plan's edges are ${listed(boundary.edges)}.`)
  if (edges.length === 0) throw new EdgeTargetError(`No edge of the site's boundary ${/^\d+$/.test(word) ? `is numbered ${word}` : `faces ${word}`}; the plan's edges are ${listed(boundary.edges)}.`)
  if (edges.length > 1) throw new EdgeTargetError(`${edges.length} edges of the site's boundary face ${word}: ${listed(edges)}. Name one by its number.`)
  const edge = edges[0]!
  return { thing: { kind: 'edge', id: `edge:${edge.edge}`, floor: null, shape: [edge.from, edge.to] }, label: edge.name }
}

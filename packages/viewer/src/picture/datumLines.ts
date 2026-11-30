/**
 * ARE-91: the site's named datums on an elevation: each a dashed line across the facade at its
 * level, and a level mark on the left with its level and the person's name for it (in the
 * person's reference too, when the plan states one), in the plan's units. The floors' own marks
 * stay on the right, so a floor reads against the datum beside it.
 *
 * Pure: no DOM. Lengths in metres with y up, as the drawings are; the dashes in pixels.
 */
import { levelText, type DatumReference, type PlanDatum } from '@ongrid/floorplan/geometry'
import type { Display } from '@ongrid/floorplan/types/units'
import type { LevelMarkInput } from './levelMarks'
import { lengthText, type Look } from './look'
import { el, type SvgNode } from './svgNode'

/** A dash and the gap after it, in pixels. */
const DASH_PX = 8
const GAP_PX = 4

/** What a drawing knows of the datums: the facade's or the section's. */
export interface DatumsDrawn {
  readonly datums?: readonly PlanDatum[]
  readonly datumReference?: DatumReference
}

/** A datum's words: its level and its name, and its level in the person's reference. */
export function datumWords(datum: PlanDatum, reference: DatumReference | undefined, units: Display): string {
  const own = `${levelText(datum.level, units)} ${datum.name}`
  return reference === undefined || datum.inReference === null ? own : `${own} (${levelText(datum.inReference, units)} ${reference.name})`
}

/** The datums' level marks, on the left of the building. */
export function datumMarkInputs(drawn: DatumsDrawn, units: Display): LevelMarkInput[] {
  return (drawn.datums ?? []).map((d) => ({ level: d.level, words: datumWords(d, drawn.datumReference, units), part: 'datum-level', prefer: 'left' as const, attrs: { 'data-datum': d.id, 'data-kind': d.kind } }))
}

/** The datums' levels, for framing the drawing round them. */
export function datumLevels(drawn: DatumsDrawn): number[] {
  return (drawn.datums ?? []).map((d) => d.level)
}

/** Each datum's dashed line from `from` to `to` across the drawing. */
export function datumLineNodes(drawn: DatumsDrawn, from: number, to: number, mpp: number, look: Look, stroke: number): SvgNode[] {
  return (drawn.datums ?? []).map((d) =>
    el('line', {
      'data-part': 'datum-line',
      'data-datum': d.id,
      x1: lengthText(from),
      y1: lengthText(-d.level),
      x2: lengthText(to),
      y2: lengthText(-d.level),
      stroke: look.colors.dimension,
      'stroke-width': lengthText(stroke),
      'stroke-dasharray': `${lengthText(DASH_PX * mpp)} ${lengthText(GAP_PX * mpp)}`,
      fill: 'none'
    })
  )
}

/**
 * ARE-100: a height limit's line on an elevation or a section: a dashed line at the level the
 * person's limit reaches, over the buildings it is for, its words at its left end above it.
 * The level and the words are the caller's (the CLI's `heightLimitLines`); nothing is measured
 * here. Drawn in the drawings' own frame: metres across, the level up, y negated as SVG runs down.
 *
 * Pure: no DOM.
 */
import { TEXT_PX, lengthText } from './look'
import type { Look } from './look'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'

/** One limit line: its level, m from the plan's 0, its words, and the floors it is over (every floor drawn when left out). */
export interface LimitLineInput {
  readonly level: number
  readonly words: string
  readonly floors?: readonly string[]
}

/** How far across a drawing something stands. */
export interface LimitSpan {
  readonly from: number
  readonly to: number
}

/** The dashes of a limit line, and the gap between them, in pixels; how far it runs past what it is over, in pixels. */
const DASH_PX = 10
const GAP_PX = 5
const RUN_PX = 12

/** The highest level of the lines, or null with none: a drawing frames up to it. */
export function highestLimit(lines: readonly LimitLineInput[] | undefined): number | null {
  if (lines === undefined || lines.length === 0) return null
  return Math.max(...lines.map((l) => l.level))
}

/**
 * The lines' nodes: each over the span of the floors it is for (`spanOf`), else over `whole`;
 * a line whose floors are not drawn here at all is left out.
 */
export function limitLineNodes(lines: readonly LimitLineInput[], spanOf: (floors: readonly string[]) => LimitSpan | null, whole: LimitSpan, metresPerPixel: number, look: Look, strokeWidth: number): SvgNode[] {
  const nodes: SvgNode[] = []
  for (const [i, line] of lines.entries()) {
    const span = line.floors === undefined ? whole : spanOf(line.floors)
    if (span === null) continue
    const from = span.from - RUN_PX * metresPerPixel
    const to = span.to + RUN_PX * metresPerPixel
    const y = -line.level
    nodes.push(el('g', { 'data-part': 'height-limit', 'data-level': lengthText(line.level) }, [
      el('path', {
        'data-part': 'height-limit-line',
        d: `M${lengthText(from)},${lengthText(y)}L${lengthText(to)},${lengthText(y)}`,
        fill: 'none',
        stroke: look.colors.warning,
        'stroke-width': lengthText(strokeWidth),
        'stroke-dasharray': `${lengthText(DASH_PX * metresPerPixel)} ${lengthText(GAP_PX * metresPerPixel)}`,
      }),
      el('g', { 'data-part': 'height-limit-words', transform: `translate(${lengthText(from)} ${lengthText(y - 4 * metresPerPixel)}) scale(${lengthText(metresPerPixel)})` }, [
        el('text', { x: 0, y: 0, fill: look.colors.warning, 'font-family': look.colors.font, 'font-size': TEXT_PX.dimension }, [line.words]),
      ]),
    ], `height-limit:${i}`))
  }
  return nodes
}

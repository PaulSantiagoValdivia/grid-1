/**
 * VEW-98: a stair's written marks in the 2D picture: the guard along the opening it leaves in the
 * floor above, as a railing line, and UP or DN with its riser count by the end it marks. The
 * core works the marks out (`stairMarks`); this only draws them. Kept apart from the stair
 * symbol's lines so a stair of another shape changes none of it.
 *
 * Pure: no DOM, no React.
 */
import type { PlanStair, Vec2 } from '@ongrid/floorplan/geometry'
import { DIMENSION_DY } from '../canvas2d/labelPlacement'
import type { Attrs, SvgNode } from './svgNode'
import { el } from './svgNode'

const WORDS = { up: 'UP', down: 'DN' } as const

/** The nodes of one stair's marks, to go in the stair's group. `guard` and `text` are the look's. */
export function stairMarkNodes(stair: PlanStair, mpp: number, paint: { readonly guard: Attrs; readonly text: Attrs }): SvgNode[] {
  const { marks } = stair
  const nodes: SvgNode[] = marks.guard.map((run: readonly Vec2[], index) =>
    el('path', { 'data-part': 'stair-guard', d: `M${run.map((p) => `${p.x},${-p.y}`).join('L')}`, ...paint.guard }, [], `guard:${index}`)
  )
  nodes.push(
    el('g', { transform: `translate(${marks.at.x} ${-marks.at.y}) scale(${mpp})` }, [
      el('text', { 'data-part': 'stair-word', 'data-word': marks.word, dy: String(DIMENSION_DY), ...paint.text }, [`${WORDS[marks.word]} ${marks.risers}`])
    ])
  )
  return nodes
}

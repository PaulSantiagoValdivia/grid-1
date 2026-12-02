/**
 * VEW-112: the level mark beside a step inside a floor (LVL-7). The core gives one mark for each
 * pair of rooms a step joins (`stepLevelMarks`): the room it stands in, that room's floor against
 * the other's, and the middle of their longest step edge. Here it is drawn a little way into that
 * room, upright: a small level triangle, point down, and the figure, `−0.15` below or `+0.60`
 * above, in the drawing's display, as the dimensions are written.
 *
 * Drawing, not a target: clicks reach the room underneath. Pure.
 */
import type { StepLevelMark, Vec2 } from '@ongrid/floorplan/geometry'
import { dimensionText, estimateTextWidth } from '../canvas2d/labelPlacement'
import { TEXT_PX, lengthText } from './look'
import type { Attrs, SvgNode } from './svgNode'
import { el } from './svgNode'

/** How far into its room the mark's middle stands from the step's edge, in pixels. */
const MARK_OUT_PX = 12
/** The level triangle's width and height, and the gap between it and the figure, in pixels. */
const TRIANGLE_PX = 6
const TRIANGLE_GAP_PX = 2
/** How far below the mark's middle the figure's baseline is, in pixels, so the figure is centred on it. */
const BASELINE_PX = 3.5

const n = (value: number): string => lengthText(value)

/** The figure a mark writes: a minus or a plus, then the difference in the drawing's display. */
export function stepLevelText(by: number): string {
  return `${by < 0 ? '−' : '+'}${dimensionText(Math.abs(by))}`
}

/** One group per mark, placed `MARK_OUT_PX` into its room; `text` and `fill` are the drawing's paints. */
export function stepMarkNodes(marks: readonly StepLevelMark[], mpp: number, text: Attrs, fill: Attrs): SvgNode[] {
  return marks.map((mark) => {
    const at: Vec2 = { x: mark.at.x + mark.into.x * MARK_OUT_PX * mpp, y: mark.at.y + mark.into.y * MARK_OUT_PX * mpp }
    const figure = stepLevelText(mark.by)
    const width = TRIANGLE_PX + TRIANGLE_GAP_PX + estimateTextWidth(figure, TEXT_PX.rampSlope)
    const left = -width / 2
    const half = TRIANGLE_PX / 2
    const top = -half
    return el(
      'g',
      {
        'data-part': 'step-level',
        'data-room': mark.room,
        'data-other': mark.other,
        'data-by': n(mark.by),
        'pointer-events': 'none',
        'aria-hidden': 'true',
        transform: `translate(${n(at.x)} ${n(-at.y)}) scale(${n(mpp)})`
      },
      [
        el('path', { d: `M${n(left)} ${n(top)}H${n(left + TRIANGLE_PX)}L${n(left + half)} ${n(top + TRIANGLE_PX)}Z`, ...fill }),
        el('text', { x: n(left + TRIANGLE_PX + TRIANGLE_GAP_PX), dy: n(BASELINE_PX), ...text, 'text-anchor': 'start' }, [figure])
      ],
      `step-level:${mark.room}:${mark.other}`
    )
  })
}

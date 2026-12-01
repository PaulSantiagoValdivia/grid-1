/**
 * VEW-104: the openings by phase on the plan, over the walls and the openings.
 *
 * Each new door, window or opening made through a wall that stands before the work (the core's
 * `wallCuts`) draws the stretch of wall taken out for it as every part to be demolished is drawn,
 * a dashed outline across the gap, and a mark of its own: a small filled triangle beside the
 * wall, on the side a door's leaf does not swing to, pointing at the opening, in the look's
 * colour for new openings (`PhaseLook.newOpening`). Drawing, not a target: clicks reach the
 * opening underneath. A drawing of a plan with no phases has nothing here.
 */
import type { PlanDrawing, PlanOpening, Vec2 } from '@ongrid/floorplan/geometry'
import { wallCuts } from '@ongrid/floorplan/geometry'
import { openingStrip } from '../canvas2d/strip'
import { pathOf } from '../canvas2d/viewport'
import type { PhaseLook } from './look'
import { NEW_MARK_PX } from './look'
import type { Attrs, SvgNode } from './svgNode'
import { el } from './svgNode'

/** The middle of an opening on its wall's axis, and the wall's normal there. */
function middleOf(opening: PlanOpening): { readonly at: Vec2; readonly normal: Vec2 } {
  const path = opening.path
  if (path !== undefined && path.length > 0) {
    const middle = path[Math.floor(path.length / 2)]!
    return { at: middle.point, normal: middle.normal }
  }
  return { at: { x: (opening.from.x + opening.to.x) / 2, y: (opening.from.y + opening.to.y) / 2 }, normal: opening.normal }
}

/**
 * The new-opening mark's triangle, in plan metres: its point `gap` off the wall's face, on the
 * side a door's leaf does not swing to (the normal's side for any other opening).
 */
export function newOpeningMark(opening: PlanOpening, metresPerPixel: number): Vec2[] {
  const { at, normal } = middleOf(opening)
  const side = opening.type === 'door' && opening.swing === 'left' ? -1 : 1
  const out = { x: normal.x * side, y: normal.y * side }
  const along = { x: -normal.y, y: normal.x }
  const near = opening.thickness / 2 + NEW_MARK_PX.gap * metresPerPixel
  const half = (NEW_MARK_PX.side / 2) * metresPerPixel
  const far = near + NEW_MARK_PX.side * (Math.sqrt(3) / 2) * metresPerPixel
  const point = (distance: number, across: number): Vec2 => ({ x: at.x + out.x * distance + along.x * across, y: at.y + out.y * distance + along.y * across })
  return [point(near, 0), point(far, half), point(far, -half)]
}

/** The stretches taken out and the new openings' marks, for `planScene` to draw over the openings. */
export function openingPhaseNodes(drawing: Pick<PlanDrawing, 'walls' | 'openings'>, phases: PhaseLook, demolished: Attrs, metresPerPixel: number): SvgNode[] {
  const out: SvgNode[] = []
  for (const opening of wallCuts(drawing)) {
    out.push(
      el(
        'g',
        { 'data-phase': 'new', 'data-opening': opening.id, 'pointer-events': 'none' },
        [
          el('path', { d: pathOf(openingStrip(opening)), 'data-part': 'opening-cut', 'data-id': opening.id, ...demolished }),
          el('path', { d: pathOf(newOpeningMark(opening, metresPerPixel)), 'data-part': 'new-opening', 'data-id': opening.id, 'data-type': opening.type, fill: phases.newOpening, stroke: 'none' })
        ],
        `new-opening-${opening.id}`
      )
    )
  }
  return out
}

/**
 * VEW-100: what joins one floor to another, in the DXF: the stairs the plan states, the lift
 * shafts and the voids, each part on a layer of its own.
 *
 * - A stair is drawn on both floors it joins, by the symbol the drawing gives it for this floor
 *   (SHT-11, `PlanStair.symbol`): on its lower floor cut at the plan's cut height, with the break
 *   line on `stair-cut` and what lies above the cut on the dashed `-above` layers; on its upper
 *   floor whole. Its flights and landings go on `stairs`, the lines at its risers on
 *   `stair-treads`, its walking line on `stair-walking-line`, and the arrow head at the walking
 *   line's upper end, pointing up, on `stair-arrows` as a closed triangle with a solid fill.
 * - A room used as a lift (`PlanDrawing.lifts`) is its outline and the cross in it on
 *   `lift-shafts`, on every floor it is on.
 * - A room the floor marks void is its outline and a cross in it (`liftSymbol`'s, which fits any
 *   outline) on `voids`, on its own floor.
 *
 * It reads only the drawing, so the file shows what the 2D plan shows. A stair's entities name
 * it in the extended data as `stair`, a lift's and a void's as the `room` they are. Pure: it
 * writes through the pen it is given and never throws.
 */

import type { Vec2 } from '../vec2'
import type { PlanDrawing } from '../floorplan'
import type { StairSymbolLine } from '../stairSymbol'
import { liftSymbol } from '../liftSymbol'
import type { DxfPartKind } from './dxfIds'
import type { DxfCategory } from './dxfProfile'

/** What the DXF writer's model space offers this module: its layers and the entities it writes. */
export interface DxfVerticalPen {
  layer(category: DxfCategory): string
  of(kind: DxfPartKind, ids: readonly string[], draw: () => void, ...more: readonly string[]): void
  line(layer: string, from: Vec2, to: Vec2): void
  polyline(layer: string, points: readonly Vec2[], closed: boolean): void
  hatch(layer: string, loops: readonly (readonly Vec2[])[]): void
}

/** The layer of a line of a stair's symbol: by its part, and whether it lies above the cut. */
const STAIR_LINE_LAYERS: Readonly<Record<StairSymbolLine['kind'], readonly [DxfCategory, DxfCategory]>> = {
  outline: ['stairs', 'stairs-above'],
  riser: ['stair-treads', 'stair-treads-above'],
  walk: ['stair-walking-line', 'stair-walking-line-above']
}

/** One line of a symbol: a two-point line as a LINE, a longer one as a polyline. */
function writeLine(pen: DxfVerticalPen, layer: string, points: readonly Vec2[], closed: boolean): void {
  if (points.length === 2 && !closed) pen.line(layer, points[0]!, points[1]!)
  else pen.polyline(layer, points, closed)
}

/**
 * The stairs, lift shafts and voids of one floor's drawing. `voids` are the ids of the rooms the
 * floor marks void; a room not drawn is passed over.
 */
export function writeVertical(pen: DxfVerticalPen, drawing: PlanDrawing, voids: readonly string[] = []): void {
  for (const stair of drawing.stairs) {
    const { symbol } = stair
    pen.of('stair', [stair.id], () => {
      for (const line of symbol.lines) {
        const [below, above] = STAIR_LINE_LAYERS[line.kind]
        writeLine(pen, pen.layer(line.above ? above : below), line.points, line.closed)
      }
      if (symbol.cut !== null) pen.polyline(pen.layer('stair-cut'), symbol.cut, false)
      if (symbol.arrow !== null) {
        const layer = pen.layer('stair-arrows')
        pen.hatch(layer, [symbol.arrow])
        pen.polyline(layer, symbol.arrow, true)
      }
    })
  }

  const rooms = new Map(drawing.rooms.map((room) => [room.id, room]))
  for (const lift of drawing.lifts) {
    const room = rooms.get(lift.id)
    const layer = pen.layer('lift-shafts')
    pen.of('room', [lift.id], () => {
      if (room !== undefined) pen.polyline(layer, room.polygon, true)
      for (const [a, b] of lift.lines) pen.line(layer, a, b)
    }, 'lift')
  }

  for (const id of [...new Set(voids)].sort()) {
    const room = rooms.get(id)
    if (room === undefined) continue
    const layer = pen.layer('voids')
    pen.of('room', [id], () => {
      pen.polyline(layer, room.polygon, true)
      for (const hole of room.holes) pen.polyline(layer, hole, true)
      for (const [a, b] of liftSymbol(room.polygon, room.holes).lines) pen.line(layer, a, b)
    }, 'void')
  }
}

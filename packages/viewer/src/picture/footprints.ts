/**
 * VEW-108: a site-sized floor's flats, each drawn as one footprint with its name and type.
 *
 * A resort of villas or a park of chalets drawn room by room at the size of its site is a field of
 * room labels on leaders, and never names a villa. When the floor drawn is site-sized (VEW-32's
 * `isSiteScale`) and its flats are small against it (`footprintShare` in the tolerance table),
 * each flat is drawn as its outline (the core's `flatOutlines`, to the middle of the walls round
 * its rooms), filled in its type's tint with an ink edge, with its name and its type's name over
 * it; its rooms, their fixtures and its chain line are left out of the scene, and the key says
 * which tint is which type. A picture framed onto one flat is not site-sized, so it is drawn room
 * by room as before.
 *
 * Nothing is worked out here: the outlines, the flats' types and the middle of each outline are
 * the core's.
 *
 * Pure: no DOM, no React.
 */
import type { Bounds, PlanDrawing, PlanFlat, PlanFlatOutline, Vec2 } from '@ongrid/floorplan/geometry'
import { limit, poleOfInaccessibility } from '@ongrid/floorplan/geometry'
import { estimateTextWidth } from '../canvas2d/labelPlacement'
import type { Look } from './look'
import { lengthText, lineMetres, TEXT_PX } from './look'
import { isSiteScale } from './siteScale'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'
import { drawingText, type DrawingWords } from './words'
import type { KeyEntry } from './writing'

const n = (value: number): string => lengthText(value)
const ringPath = (ring: readonly Vec2[]): string => `M${ring.map((p) => `${n(p.x)},${n(-p.y)}`).join('L')}Z`

/** The paper round a footprint's words, and the gap between its two lines, in pixels. */
const PAD_PX = 3
const ROW_GAP_PX = 2

/** The flats drawn on a floor with nothing to draw them by. */
const outlined = (drawing: PlanDrawing): PlanFlatOutline[] => drawing.flats.filter((flat) => flat.rings.length > 0)

/** How far a flat's outline reaches along its longer side, in metres. */
function reach(flat: PlanFlatOutline): number {
  const points = flat.rings.flat()
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
}

/**
 * Whether a floor's flats are drawn as footprints. `asked` true draws them whenever the floor has
 * a flat with an outline, false never; left out, when it has two or more, the part drawn
 * (`framed`, else the floor's drawing) is site-sized, and the middle flat in size is no longer than
 * `footprintShare` of its longer side.
 */
export function footprintsAsked(drawing: PlanDrawing, framed: Bounds | undefined, asked: boolean | undefined): boolean {
  if (asked === false) return false
  const flats = outlined(drawing)
  if (flats.length === 0) return false
  if (asked === true) return true
  const shown = framed ?? drawing.bounds
  if (flats.length < 2 || !isSiteScale(shown)) return false
  const sizes = flats.map(reach).sort((a, b) => a - b)
  const middle = sizes[Math.floor(sizes.length / 2)]!
  return middle <= limit('footprintShare') * Math.max(shown.width, shown.height)
}

/** The floor's drawing without the drawn flats' rooms (`planFlats`), their fixtures and the flats' chain lines: what the scene draws under the footprints. */
export function withoutFlatInsides(drawing: PlanDrawing, flats: readonly PlanFlat[]): PlanDrawing {
  const drawn = new Set(outlined(drawing).map((flat) => flat.id))
  const inFlats = new Set(flats.flatMap((flat) => (drawn.has(flat.id) ? flat.rooms.map((room) => room.id) : [])))
  return {
    ...drawing,
    rooms: drawing.rooms.filter((room) => !inFlats.has(room.id)),
    items: drawing.items.filter((item) => item.room === null || !inFlats.has(item.room)),
    flats: [],
  }
}

/** A flat type as the footprints key it: its id (null for the flats with none), its words and its tint. */
export interface FootprintType {
  readonly type: string | null
  readonly words: string
  readonly colour: string
}

/**
 * The tint of each flat type drawn on the floor, in the order the plan states its types, then the
 * types its flats name without stating them, then the flats with no type in the look's room fill.
 */
export function footprintTypes(drawing: PlanDrawing, flats: readonly PlanFlat[], stated: readonly string[], look: Look, words: DrawingWords): FootprintType[] {
  const drawn = new Set(outlined(drawing).map((flat) => flat.id))
  const here = flats.filter((flat) => drawn.has(flat.id))
  const order = [...new Set([...stated, ...flats.flatMap((flat) => (flat.type === null ? [] : [flat.type]))])]
  const tints = look.tints.finishes
  const types: FootprintType[] = order.flatMap((type, index) => {
    const flat = here.find((f) => f.type === type)
    return flat === undefined ? [] : [{ type, words: flat.typeName ?? type, colour: tints.length === 0 ? look.colors.room : tints[index % tints.length]! }]
  })
  if (here.some((flat) => flat.type === null)) types.push({ type: null, words: drawingText(words, 'drawing.footprints.untyped'), colour: look.colors.room })
  return types
}

/** The key's entries for the footprints: one per type drawn. */
export function footprintKey(types: readonly FootprintType[]): KeyEntry[] {
  return types.map((type) => ({ swatch: 'fill', color: type.colour, words: type.words }))
}

interface Box { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number }
const overlaps = (a: Box, b: Box): boolean => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY

/** Twice the signed area of a ring. */
function twiceArea(ring: readonly Vec2[]): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    sum += a.x * b.y - b.x * a.y
  }
  return sum
}

/**
 * The footprints: each flat's outline filled in its type's tint with an ink edge, then the words
 * over all of them, the flat's name and its type's, at the middle of its largest piece on a box of
 * paper. Words that would overlap words already placed lose the type first, then are left out.
 */
export function footprintNodes(
  drawing: PlanDrawing,
  flats: readonly PlanFlat[],
  types: readonly FootprintType[],
  look: Look,
  mpp: number,
  paperScale?: number
): SvgNode[] {
  const byId = new Map(flats.map((flat) => [flat.id, flat] as const))
  const colourOf = new Map(types.map((type) => [type.type, type.colour] as const))
  const edge = n(lineMetres(look, mpp, paperScale).width('boundary'))
  const nodes: SvgNode[] = []
  const placed: Box[] = []
  const words: SvgNode[] = []
  const size = TEXT_PX.siteLabel + 1
  const row = size + ROW_GAP_PX
  for (const outline of outlined(drawing)) {
    const flat = byId.get(outline.id)
    const type = flat?.type ?? null
    const fill = colourOf.get(type) ?? look.colors.room
    nodes.push(
      el(
        'path',
        { 'data-part': 'footprint', 'data-id': outline.id, 'data-type': type ?? undefined, d: outline.rings.map(ringPath).join(''), fill, 'fill-rule': 'evenodd', stroke: look.ink, 'stroke-width': edge, 'stroke-linejoin': 'miter', 'pointer-events': 'none' },
        [],
        `footprint:${outline.id}`
      )
    )
    const outer = outline.rings.filter((ring) => twiceArea(ring) > 0)
    const largest = [...(outer.length > 0 ? outer : outline.rings)].sort((a, b) => Math.abs(twiceArea(b)) - Math.abs(twiceArea(a)))[0]!
    const at = poleOfInaccessibility(largest).point
    const typeWords = flat?.typeName ?? flat?.type ?? null
    const tries = typeWords === null ? [[outline.name]] : [[outline.name, typeWords], [outline.name]]
    for (const lines of tries) {
      const wide = (Math.max(...lines.map((line) => estimateTextWidth(line, size))) + 2 * PAD_PX) * mpp
      const high = (lines.length * row + PAD_PX) * mpp
      const box = { minX: at.x - wide / 2, maxX: at.x + wide / 2, minY: at.y - high / 2, maxY: at.y + high / 2 }
      if (placed.some((other) => overlaps(box, other))) continue
      placed.push(box)
      words.push(labelNode(look, at, mpp, lines, outline.id, size, row))
      break
    }
  }
  return [el('g', { 'data-part': 'footprints', 'pointer-events': 'none' }, [...nodes, ...words], 'footprints')]
}

/** A footprint's words in pixels at a point of the plan, on a box of paper. */
function labelNode(look: Look, at: Vec2, mpp: number, lines: readonly string[], id: string, size: number, row: number): SvgNode {
  const style = { 'font-family': look.colors.font, 'font-size': size, 'text-anchor': 'middle', fill: look.colors.label }
  const top = -(lines.length * row) / 2
  const wide = Math.max(...lines.map((line) => estimateTextWidth(line, size))) + 2 * PAD_PX
  const box = el('rect', { x: n(-wide / 2), y: n(top - PAD_PX / 2), width: n(wide), height: n(lines.length * row + PAD_PX), fill: look.colors.paper, stroke: 'none' }, [], 'box')
  const rows = lines.map((line, i) => el('text', { 'data-part': i === 0 ? 'footprint-name' : 'footprint-type', y: n(top + (i + 1) * row - 3), ...style }, [line], `t${i}`))
  return el('g', { 'data-part': 'footprint-label', 'data-id': id, transform: `translate(${n(at.x)} ${n(-at.y)}) scale(${n(mpp)})` }, [box, ...rows], `footprint-label:${id}`)
}

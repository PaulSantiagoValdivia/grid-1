/**
 * VEW-105: a floor plan's picture at a stated paper scale: the band under the drawing with its
 * title and scale ("Ground floor plan 1:100", or "… 1:100 on A3"), a scale bar, and the north
 * point beside them, turned to the north the plan states, or a line saying none is stated.
 *
 * The picture itself is `planPicture`'s, drawn by the caller at that scale's size and pen set
 * (`paperScale`); this only moves its corner north arrow into the band and stacks the band on top
 * of its key, so every other picture is drawn as before. The scale bar is VEW-92's
 * (`scaleBarNodes`), the north point SHT-7's symbol (`northShape`), the words the sheet's own.
 *
 * Pure: no DOM, no React.
 */
import { planFloors, planOrientation, type FloorPlan } from '@ongrid/floorplan/geometry'
import { num } from '@ongrid/floorplan/messages'
import { estimateTextWidth } from '../canvas2d/labelPlacement'
import type { PictureKey } from './faults'
import { TEXT_PX, lengthText } from './look'
import type { Picture } from './planSvg'
import { BAR_PAPER_MM, scaleBarNodes, scaleWords } from './sideTitle'
import { roundLength } from './sitePlan'
import { el, type SvgNode } from './svgNode'
import { drawingText, type DrawingWords } from './words'
import { northShape, stackBands } from './writing'

/** The band's margin, in pixels, as the elevations' band (`scaleBand`). */
const BAND_MARGIN_PX = 16
/** The space between the title or the scale bar's words and the north point, in pixels. */
const NORTH_GAP_PX = 24
/** The north point's reach from its middle, in pixels: its arrowhead and the N over it. */
const NORTH_REACH_PX = 27
/** The scale bar's words stand this far past its end, in pixels (`scaleBarNodes`). */
const BAR_WORDS_PX = 4

/** What the band says and draws. */
export interface PlanPaperHeading {
  /** N in 1:N. */
  readonly scale: number
  /** The paper the picture is laid out for, as named (`A3`), when one is asked. */
  readonly paper?: string
}

/** What the band holds, for the answer. */
export interface PlanPaperBand {
  readonly title: string
  /** The scale bar's length in metres. */
  readonly barMetres: number
  /** The north the plan states, in degrees, or null when it states none. */
  readonly north: number | null
  /** The band draws the north point: the plan states its north and draws no north symbol of its own. */
  readonly northPoint: boolean
}

/** The drawing's title at its scale: "Ground floor plan 1:100", "… 1:100 on A3" with a paper. */
export function planPaperTitle(plan: FloorPlan, floor: string, heading: PlanPaperHeading, words: DrawingWords): string {
  const name = planFloors(plan).find((f) => f.id === floor)?.name ?? floor
  const title = drawingText(words, 'sheet.drawing.title', { floor: name })
  const scale = heading.paper === undefined ? scaleWords(heading.scale) : drawingText(words, 'sheet.block.scaleOn', { scale: scaleWords(heading.scale), paper: heading.paper })
  return drawingText(words, 'drawing.atScale', { title, scale })
}

/** The scale bar's words, as `scaleBarNodes` writes them. */
const barWords = (metres: number, words: DrawingWords): string => drawingText(words, 'sheet.scaleBar.metres', { length: num(String(metres)) })

/** Where the north point's middle stands across the band: past the title and the scale bar's words. */
function northAcross(title: string, barPixels: number, metres: number, words: DrawingWords): number {
  const bar = barPixels + BAR_WORDS_PX + estimateTextWidth(barWords(metres, words), TEXT_PX.siteLabel)
  return BAND_MARGIN_PX + Math.max(estimateTextWidth(title, TEXT_PX.title), bar) + NORTH_GAP_PX + NORTH_REACH_PX
}

/**
 * The fewest pixels across a picture at this scale needs for its band: the title, the longest
 * scale bar it may draw (`BAR_PAPER_MM` on the paper) with its words, and the north point.
 */
export function planPaperLeastWidth(title: string, metresPerPixel: number, scale: number, words: DrawingWords): number {
  const metres = roundLength((BAR_PAPER_MM * scale) / 1000)
  return Math.ceil(northAcross(title, metres / metresPerPixel, metres, words) + NORTH_REACH_PX + BAND_MARGIN_PX)
}

/**
 * The band under a plan at a paper scale: its title, then the scale bar, and the north point
 * beside them. `north` is the turn the plan states in degrees counter-clockwise, or null; `own`
 * when the plan draws a north symbol of its own, so the band draws none and says nothing of it.
 */
function planPaperKey(picture: Picture, title: string, scale: number, north: number | null, own: boolean, words: DrawingWords): { key: PictureKey; barMetres: number } {
  const { look } = picture
  const metresPerPixel = picture.view.width / picture.width
  const titleY = BAND_MARGIN_PX + TEXT_PX.title
  const barY = titleY + 10
  const bar = scaleBarNodes(look, BAND_MARGIN_PX, barY, metresPerPixel, scale, picture.width, words)
  const nodes: SvgNode[] = [
    el('text', { 'data-part': 'title', x: BAND_MARGIN_PX, y: lengthText(titleY), fill: look.colors.label, 'font-family': look.colors.font, 'font-size': TEXT_PX.title }, [title]),
    ...bar.nodes,
  ]
  const bottom = barY + bar.height
  let height = bottom
  if (north !== null && !own) {
    // Its middle half way down the title and the bar, so its N stays inside the band whichever way it turns.
    const middle = Math.max((BAND_MARGIN_PX + bottom) / 2, BAND_MARGIN_PX + NORTH_REACH_PX)
    const at = northAcross(title, bar.metres / metresPerPixel, bar.metres, words)
    const turn = north === 0 ? '' : ` rotate(${lengthText(-north)})`
    nodes.push(el('g', { 'data-part': 'north-point', 'data-north': lengthText(north), transform: `translate(${lengthText(at)} ${lengthText(middle)})${turn}` }, northShape(look.colors), 'north-point'))
    height = Math.max(height, middle + NORTH_REACH_PX)
  } else if (north === null) {
    const y = bottom + TEXT_PX.siteLabel + 6
    nodes.push(el('text', { 'data-part': 'north-not-stated', x: BAND_MARGIN_PX, y: lengthText(y), fill: look.colors.labelSoft, 'font-family': look.colors.font, 'font-size': TEXT_PX.siteLabel }, [drawingText(words, 'sheet.north.notStated')]))
    height = y
  }
  return { key: { height: Math.ceil(height + BAND_MARGIN_PX), nodes: [el('g', { 'data-part': 'paper-scale' }, nodes)] }, barMetres: bar.metres }
}

/**
 * A plan's picture laid out at a paper scale, given its band: the corner north arrow taken off
 * and drawn in the band beside the scale bar, the band on top of the picture's own key.
 * `picture` is `planPicture`'s for `floor`, drawn with `paperScale: heading.scale`.
 */
export function atPaperScale(picture: Picture, plan: FloorPlan, floor: string, heading: PlanPaperHeading, words: DrawingWords): { picture: Picture; band: PlanPaperBand } {
  const stated = planOrientation(plan).north
  const arrow = picture.nodes.some((node) => node.attrs['data-part'] === 'north-arrow')
  // A plan with a north symbol of its own (SHT-22) has no corner arrow: the band draws no second one.
  const own = stated !== null && !arrow
  const title = planPaperTitle(plan, floor, heading, words)
  const { key, barMetres } = planPaperKey(picture, title, heading.scale, stated, own, words)
  const nodes = arrow ? picture.nodes.filter((node) => node.attrs['data-part'] !== 'north-arrow') : picture.nodes
  return {
    picture: { ...picture, nodes, key: stackBands(key, picture.key) },
    band: { title, barMetres, north: stated, northPoint: stated !== null && !own },
  }
}

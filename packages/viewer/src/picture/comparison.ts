/**
 * WRT-8: a picture of a comparison. The later plan in pale, what was removed in one colour, what
 * was added in another, and the rooms that changed tinted and labelled with their old and new
 * area. WRT-12: a wall that moved or an opening that changed is drawn as changed, at its new place
 * in the changed colour with its old place outlined, never as removed under added.
 *
 * Nothing here works out what changed: the core does (`compareBuildings` and its `marks`), and
 * gives the earlier plan laid on the later one. This draws the later plan with the comparison
 * look through the one drawing function (`planPicture`), then each plan's own drawing of the
 * parts the marks name: the earlier plan's for what was removed, the later plan's for the rest.
 *
 * CMD-61: fit to send to a client. Given what it was compared with, the changes and the issues
 * as the answer numbers them, and the plan's turn, it carries a title (the plan's name, the floor,
 * the version compared with and when), the changes' numbers at their parts and the issues' marks,
 * listed under it with the same numbers, an arrow and its distance for each room that moved, a
 * label for each room added, the mirror or turn said, a scale bar and the north (or that it is not
 * stated). Every place and every word comes from the core and the answer: nothing is worked out.
 *
 * Pure: no DOM, no React.
 */
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { Bounds, ComparisonMarks, EntityRef, PlanDrawing, PlanTurnId, Vec2 } from '@ongrid/floorplan/geometry'
import { buildFloorPlan, computeBounds, planFloors, planForFloor, resolveFloor } from '@ongrid/floorplan/geometry'
import { estimateTextWidth } from '../canvas2d/labelPlacement'
import { pathOf } from '../canvas2d/viewport'
import { lengthText, lookWithColors, PICTURE_FONT, TEXT_PX, type Look, type PlanLook } from './look'
import { wrapText, type PictureKey } from './faults'
import { planPicture, type Picture } from './planSvg'
import { roundLength } from './sitePlan'
import { el, type SvgNode } from './svgNode'
import { drawingText, saidText, wordsOf, type DrawingWords } from './words'
import { stackBands } from './writing'
import type { Language, Said } from '@ongrid/floorplan/messages'
import { showLength, statedDisplay, type Display } from '@ongrid/floorplan/types/units'

/** The colours of a comparison: removed, added and changed, each with the pale tint of its fill. */
export const COMPARISON_COLORS = {
  removed: '#c0392b',
  removedFill: '#f5d0cb',
  added: '#1e8449',
  addedFill: '#cdebd6',
  changed: '#b9770e',
  changedFill: '#f8e3bf'
} as const

/** What stayed: the working look's parts, all pale, so what changed stands out. */
export const UNCHANGED_COLORS: PlanLook = {
  paper: '#ffffff',
  room: '#f7f6f2',
  wall: '#c9c6bd',
  wallExterior: '#bdb9ae',
  virtual: '#dcd9d0',
  window: '#eef3f6',
  label: '#9c998f',
  labelSoft: '#b3b0a6',
  dimension: '#c9c6bd',
  dimensionSoft: '#dcd9d0',
  dimensionText: '#b3b0a6',
  dimensionSoftText: '#c9c6bd',
  warning: '#c9c6bd',
  font: PICTURE_FONT
}

/** The comparison look: the working look's lines in the pale colours. */
export const COMPARISON_LOOK: Look = { ...lookWithColors(UNCHANGED_COLORS), name: 'comparison' }

export interface ComparisonPictureOptions {
  /** The floor to draw: the later plan's lowest when left out. */
  readonly floor?: string | null
  /** Width in pixels. 1200 by default. */
  readonly width?: number
  /** MSG-34: the language of its key, labels and caption; the later plan's own display language when left out. */
  readonly language?: Language
  /** CMD-61: what the later plan was compared with, for the title; the title is left out when this is. */
  readonly heading?: ComparisonHeading
  /** CMD-61: the changes as the answer lists them, numbered, each with the parts it is about. */
  readonly changes?: NumberedLines
  /** CMD-61: the issues as the answer lists them, numbered, each with the parts it is about. */
  readonly issues?: NumberedLines
  /** CMD-61: the plan is the earlier one mirrored or turned: said under the title. */
  readonly turn?: PlanTurnId | null
}

/** CMD-61: a version of the plan as the title names it: its kind, its name (a marker's, a commit's, a revision's) and when it is from. */
export interface ComparisonVersion {
  readonly kind: 'marker' | 'git' | 'revision' | 'phase' | 'now'
  readonly name: string | null
  readonly at: string | null
}

/** CMD-61: what the title says the plan was compared with; `to` is the later version when it is not the plan now. */
export interface ComparisonHeading {
  readonly since: ComparisonVersion
  readonly to?: ComparisonVersion | null
}

/** CMD-61: one line of a numbered list under the picture, with the parts its number is drawn at. */
export interface NumberedLine {
  readonly number: number
  readonly text: string
  readonly entities: readonly EntityRef[]
}

/** CMD-61: a numbered list and how many lines past it the answer has. */
export interface NumberedLines {
  readonly lines: readonly NumberedLine[]
  readonly more?: number
}

const LABEL_PX = 13
const MARGIN_M = 0.6

function drawingOf(plan: FloorPlan, floor: string): PlanDrawing {
  return buildFloorPlan(planForFloor(plan, floor))
}

function pointsOf(drawing: PlanDrawing): Vec2[] {
  return [...drawing.walls.flatMap((w) => [...w.slices.flat(), ...w.centerline]), ...drawing.rooms.flatMap((r) => r.polygon)]
}

/** The parts the marks name, in one plan's own drawing, filled and outlined in one colour; with `outline`, outlined only, dashed. */
function markNodes(drawing: PlanDrawing, ids: { walls: readonly string[]; openings: readonly string[]; rooms: readonly string[] }, colour: string, fill: string, mpp: number, part: string, outline = false): SvgNode[] {
  const walls = new Set(ids.walls)
  const openings = new Set(ids.openings)
  const rooms = new Set(ids.rooms)
  const nodes: SvgNode[] = []
  for (const room of drawing.rooms) {
    if (!rooms.has(room.id) || room.polygon.length < 3) continue
    nodes.push(el('path', { 'data-part': `${part}-room`, 'data-id': room.id, d: pathOf(room.polygon), fill, 'fill-opacity': 0.7, stroke: colour, 'stroke-width': lengthText(2 * mpp), 'stroke-dasharray': `${lengthText(6 * mpp)} ${lengthText(4 * mpp)}` }))
  }
  for (const wall of drawing.walls) {
    if (!walls.has(wall.id)) continue
    if (wall.virtual || wall.slices.length === 0) {
      nodes.push(el('path', { 'data-part': `${part}-wall`, 'data-id': wall.id, d: pathOf(wall.centerline).replace(/Z$/, ''), fill: 'none', stroke: colour, 'stroke-width': lengthText(2 * mpp) }))
      continue
    }
    for (const slice of wall.slices) {
      const paint = outline ? { fill: 'none', 'stroke-dasharray': `${lengthText(4 * mpp)} ${lengthText(3 * mpp)}`, 'stroke-width': lengthText(1.5 * mpp) } : { fill: colour, 'fill-opacity': 0.8, 'stroke-width': lengthText(mpp) }
      nodes.push(el('path', { 'data-part': `${part}-wall`, 'data-id': wall.id, d: pathOf(slice), stroke: colour, ...paint }))
    }
  }
  for (const opening of drawing.openings) {
    if (!openings.has(opening.id)) continue
    const half = opening.thickness / 2
    const side = { x: opening.normal.x * half, y: opening.normal.y * half }
    const corners = [
      { x: opening.from.x + side.x, y: opening.from.y + side.y },
      { x: opening.to.x + side.x, y: opening.to.y + side.y },
      { x: opening.to.x - side.x, y: opening.to.y - side.y },
      { x: opening.from.x - side.x, y: opening.from.y - side.y }
    ]
    const paint = outline ? { fill: 'none', 'stroke-dasharray': `${lengthText(4 * mpp)} ${lengthText(3 * mpp)}` } : { fill }
    nodes.push(el('path', { 'data-part': `${part}-opening`, 'data-id': opening.id, d: pathOf(corners), ...paint, stroke: colour, 'stroke-width': lengthText(2 * mpp) }))
  }
  return nodes
}

/**
 * MSG-27: the stretches a wall gained or lost along its line, each a band of its thickness in one
 * colour, drawn only on the floor whose drawing holds the wall.
 */
function stretchNodes(drawing: PlanDrawing, stretches: ComparisonMarks['stretches'], kind: 'added' | 'removed', colour: string, mpp: number): SvgNode[] {
  const here = new Set(drawing.walls.map((w) => w.id))
  const nodes: SvgNode[] = []
  for (const stretch of stretches) {
    if (stretch.kind !== kind || !here.has(stretch.wall)) continue
    const dx = stretch.to[0] - stretch.from[0]
    const dy = stretch.to[1] - stretch.from[1]
    const length = Math.hypot(dx, dy)
    if (length === 0) continue
    const half = stretch.thickness / 2
    const side = { x: (-dy / length) * half, y: (dx / length) * half }
    const corners = [
      { x: stretch.from[0] + side.x, y: stretch.from[1] + side.y },
      { x: stretch.to[0] + side.x, y: stretch.to[1] + side.y },
      { x: stretch.to[0] - side.x, y: stretch.to[1] - side.y },
      { x: stretch.from[0] - side.x, y: stretch.from[1] - side.y }
    ]
    nodes.push(el('path', { 'data-part': `${kind}-stretch`, 'data-id': stretch.wall, d: pathOf(corners), fill: colour, 'fill-opacity': 0.8, stroke: colour, 'stroke-width': lengthText(mpp) }))
  }
  return nodes
}

/** Words on a paper strip, in pixels, at a point of the plan. */
function labelAt(at: Vec2, text: string, colour: string, mpp: number, dy: number, part: string): SvgNode {
  const width = text.length * LABEL_PX * 0.56 + 10
  return el('g', { 'data-part': part, transform: `translate(${lengthText(at.x)} ${lengthText(-at.y)}) scale(${lengthText(mpp)})` }, [
    el('rect', { x: lengthText(-width / 2), y: dy - LABEL_PX, width: lengthText(width), height: LABEL_PX + 6, fill: '#ffffff', opacity: 0.9, rx: 3 }),
    el('text', { x: 0, y: dy, 'text-anchor': 'middle', fill: colour, 'font-family': PICTURE_FONT, 'font-size': LABEL_PX, 'font-weight': 'bold' }, [text])
  ])
}

/** The key in a band under the drawing, so it never covers the plan's corner (VEW-17); MSG-34: in the drawing's language. */
function keyBand(words: DrawingWords): PictureKey {
  const entries: Array<[string, string]> = [
    [drawingText(words, 'drawing.comparison.key.removed'), COMPARISON_COLORS.removed],
    [drawingText(words, 'drawing.comparison.key.added'), COMPARISON_COLORS.added],
    [drawingText(words, 'drawing.comparison.key.changed'), COMPARISON_COLORS.changed],
    [drawingText(words, 'drawing.comparison.key.unchanged'), UNCHANGED_COLORS.wallExterior]
  ]
  const children: SvgNode[] = []
  entries.forEach(([words, colour], i) => {
    const x = 16 + i * 110
    children.push(el('rect', { x, y: 11, width: 14, height: 10, fill: colour }))
    children.push(el('text', { x: x + 22, y: 20, fill: '#232320', 'font-family': PICTURE_FONT, 'font-size': 12 }, [words]))
  })
  return { height: 32, nodes: [el('g', { 'data-part': 'comparison-key' }, children)] }
}

const INK = '#232320'
const NUMBER_R_PX = 10
const BAND_MARGIN_PX = 16
const BAND_ROW_PX = 18
const LIST_INDENT_PX = 40
const ARROW_HEAD_PX = 9
const BAR_PIECES = 4
const BAR_PX = 6
const BAR_SHARE = 0.25

/** CMD-61: where a part the lists name is drawn: a room by its label, a wall by its middle, an opening by its middle. */
function placeOf(ref: EntityRef, drawings: readonly PlanDrawing[]): { at: Vec2; room: boolean } | null {
  for (const drawing of drawings) {
    if (ref.type === 'room') {
      const room = drawing.rooms.find((r) => r.id === ref.id)
      if (room !== undefined) return { at: room.labelAt, room: true }
    } else if (ref.type === 'wall') {
      const wall = drawing.walls.find((w) => w.id === ref.id)
      const ends = wall?.centerline
      if (ends !== undefined && ends.length > 0) {
        const a = ends[0]!
        const b = ends[ends.length - 1]!
        return { at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, room: false }
      }
    } else if (ref.type === 'opening') {
      const opening = drawing.openings.find((o) => o.id === ref.id)
      if (opening !== undefined) return { at: { x: (opening.from.x + opening.to.x) / 2, y: (opening.from.y + opening.to.y) / 2 }, room: false }
    }
  }
  return null
}

/**
 * CMD-61: a number in a disc (a change) or a box (an issue, `!` before it) at each part its line is
 * about, in pixels over the plan; a room's above its label. One already there pushes it along.
 */
function numberNodes(lists: readonly { lines: readonly NumberedLine[]; issue: boolean }[], drawings: readonly PlanDrawing[], mpp: number): SvgNode[] {
  const taken: Vec2[] = []
  const nodes: SvgNode[] = []
  const step = 2.4 * NUMBER_R_PX * mpp
  for (const { lines, issue } of lists) {
    for (const line of lines) {
      const seen = new Set<string>()
      for (const ref of line.entities) {
        const place = placeOf(ref, drawings)
        if (place === null) continue
        let at = place.room ? { x: place.at.x, y: place.at.y + 2.6 * NUMBER_R_PX * mpp } : place.at
        const key = `${lengthText(at.x)},${lengthText(at.y)}`
        if (seen.has(key)) continue
        seen.add(key)
        while (taken.some((t) => Math.hypot(t.x - at.x, t.y - at.y) < step)) at = { x: at.x + step, y: at.y }
        taken.push(at)
        const words = issue ? `!${line.number}` : String(line.number)
        const width = Math.max(2 * NUMBER_R_PX, estimateTextWidth(words, 12) + 8)
        const shape = issue
          ? el('rect', { x: lengthText(-width / 2), y: -NUMBER_R_PX, width: lengthText(width), height: 2 * NUMBER_R_PX, rx: 3, fill: '#ffffff', stroke: COMPARISON_COLORS.removed, 'stroke-width': 2 })
          : el('circle', { r: NUMBER_R_PX, fill: INK, stroke: '#ffffff', 'stroke-width': 1.5 })
        nodes.push(el('g', { 'data-part': issue ? 'issue-mark' : 'change-number', 'data-number': line.number, 'data-id': ref.id, transform: `translate(${lengthText(at.x)} ${lengthText(-at.y)}) scale(${lengthText(mpp)})` }, [
          shape,
          el('text', { x: 0, y: 4, 'text-anchor': 'middle', fill: issue ? COMPARISON_COLORS.removed : '#ffffff', 'font-family': PICTURE_FONT, 'font-size': 12, 'font-weight': 'bold' }, [words])
        ]))
      }
    }
  }
  return nodes
}

/** CMD-61: an arrow from where a room stood to where it stands, with how far, in the changed colour. */
function moveNodes(after: PlanDrawing, moves: ComparisonMarks['moves'], mpp: number, units: Display): SvgNode[] {
  const nodes: SvgNode[] = []
  for (const move of moves) {
    const to = after.rooms.find((r) => r.id === move.room)?.labelAt
    if (to === undefined) continue
    const from = { x: to.x - move.by[0], y: to.y - move.by[1] }
    const length = Math.hypot(move.by[0], move.by[1])
    if (length === 0) continue
    const ux = move.by[0] / length
    const uy = move.by[1] / length
    const head = ARROW_HEAD_PX * mpp
    const tip = { x: to.x, y: to.y }
    const wing = (side: number): Vec2 => ({ x: tip.x - ux * head - side * uy * head * 0.5, y: tip.y - uy * head + side * ux * head * 0.5 })
    const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
    const words = showLength(length, units)
    nodes.push(el('g', { 'data-part': 'move-arrow', 'data-id': move.room, 'data-metres': lengthText(length) }, [
      el('path', { d: `M${lengthText(from.x)},${lengthText(-from.y)}L${lengthText(tip.x)},${lengthText(-tip.y)}`, stroke: COMPARISON_COLORS.changed, 'stroke-width': lengthText(2 * mpp), fill: 'none' }),
      el('path', { d: pathOf([tip, wing(1), wing(-1)]), fill: COMPARISON_COLORS.changed, stroke: 'none' }),
      labelAt(middle, words, COMPARISON_COLORS.changed, mpp, -6, 'move-distance')
    ]))
    // Where it stood, as a dot the arrow starts from.
    nodes.push(el('circle', { 'data-part': 'move-from', 'data-id': move.room, cx: lengthText(from.x), cy: lengthText(-from.y), r: lengthText(3 * mpp), fill: COMPARISON_COLORS.changed }))
  }
  return nodes
}

/** CMD-61: a version as the title names it, with when it is from. */
function versionWords(words: DrawingWords, version: ComparisonVersion): string {
  const named = drawingText(words, `drawing.comparison.version.${version.kind}`, version.name === null ? {} : { name: version.name })
  return version.at === null ? named : drawingText(words, 'drawing.comparison.version.at', { version: named, at: version.at })
}

/** CMD-61: the band under the drawing: the title, the turn said, a scale bar and the north when the plan states none. */
function titleBand(title: string | null, turn: string | null, north: boolean, width: number, pxPerMetre: number, units: Display, words: DrawingWords): PictureKey {
  const nodes: SvgNode[] = []
  let y = BAND_MARGIN_PX
  if (title !== null) {
    for (const line of wrapText(title, TEXT_PX.title, Math.max(width - 2 * BAND_MARGIN_PX, 80))) {
      y += TEXT_PX.title
      nodes.push(el('text', { 'data-part': 'comparison-title', x: BAND_MARGIN_PX, y: lengthText(y), fill: INK, 'font-family': PICTURE_FONT, 'font-size': TEXT_PX.title, 'font-weight': 'bold' }, [line]))
      y += 6
    }
  }
  if (turn !== null) {
    y += TEXT_PX.title
    nodes.push(el('text', { 'data-part': 'comparison-turn', x: BAND_MARGIN_PX, y: lengthText(y), fill: COMPARISON_COLORS.changed, 'font-family': PICTURE_FONT, 'font-size': TEXT_PX.title, 'font-weight': 'bold' }, [turn]))
    y += 6
  }
  // The scale bar: its pieces alternately ink and paper, 0 at its left and its length at its right.
  y += 22
  const metres = roundLength((width * BAR_SHARE) / pxPerMetre)
  const piece = (metres * pxPerMetre) / BAR_PIECES
  const bar: SvgNode[] = Array.from({ length: BAR_PIECES }, (_, i) => el('rect', { x: lengthText(BAND_MARGIN_PX + i * piece), y: lengthText(y - BAR_PX), width: lengthText(piece), height: BAR_PX, fill: i % 2 === 0 ? INK : '#ffffff', stroke: INK, 'stroke-width': 1 }))
  const tick = (x: number, text: string): SvgNode => el('text', { x: lengthText(x), y: lengthText(y - BAR_PX - 4), 'text-anchor': 'middle', fill: INK, 'font-family': PICTURE_FONT, 'font-size': 11 }, [text])
  nodes.push(el('g', { 'data-part': 'scale-bar', 'data-metres': lengthText(metres) }, [...bar, tick(BAND_MARGIN_PX, '0'), tick(BAND_MARGIN_PX + metres * pxPerMetre, showLength(metres, { ...units, precision: metres < 1 ? 1 : 0 }))]))
  if (!north) nodes.push(el('text', { 'data-part': 'north-none', x: lengthText(BAND_MARGIN_PX + metres * pxPerMetre + 40), y: lengthText(y), fill: INK, 'font-family': PICTURE_FONT, 'font-size': 12 }, [drawingText(words, 'drawing.comparison.north.none')]))
  y += BAND_ROW_PX
  return { height: Math.ceil(y), nodes: [el('g', { 'data-part': 'comparison-heading' }, nodes)] }
}

/** CMD-61: a numbered list under the drawing, each line by the number its mark on the plan carries. */
function listBand(heading: string, list: NumberedLines | undefined, issue: boolean, width: number, words: DrawingWords): PictureKey | null {
  if (list === undefined || list.lines.length === 0) return null
  const part = issue ? 'comparison-issues' : 'comparison-changes'
  const colour = issue ? COMPARISON_COLORS.removed : INK
  const size = TEXT_PX.warning
  let y = 8
  const nodes: SvgNode[] = [el('text', { 'data-part': `${part}-title`, x: BAND_MARGIN_PX, y: lengthText(y + 9), fill: colour, 'font-family': PICTURE_FONT, 'font-size': size, 'font-weight': 'bold' }, [heading])]
  y += BAND_ROW_PX
  const say = (number: string, text: string): void => {
    nodes.push(el('text', { 'data-part': `${part}-number`, x: BAND_MARGIN_PX + LIST_INDENT_PX - 8, y: lengthText(y + 9), 'text-anchor': 'end', fill: colour, 'font-family': PICTURE_FONT, 'font-size': size }, [number]))
    for (const line of wrapText(text, size, Math.max(width - 2 * BAND_MARGIN_PX - LIST_INDENT_PX, 80))) {
      nodes.push(el('text', { 'data-part': `${part}-text`, x: BAND_MARGIN_PX + LIST_INDENT_PX, y: lengthText(y + 9), fill: INK, 'font-family': PICTURE_FONT, 'font-size': size }, [line]))
      y += BAND_ROW_PX
    }
  }
  // The answer's lines are in English, with an arrow the picture's fonts lack: it is written as the word.
  for (const line of list.lines) say(issue ? `!${line.number}` : `${line.number}.`, line.text.replace(/\s*→\s*/g, ' to '))
  if ((list.more ?? 0) > 0) say('', drawingText(words, 'drawing.comparison.more', { count: list.more ?? 0 }))
  return { height: Math.ceil(y + BAND_MARGIN_PX / 2), nodes: [el('g', { 'data-part': part }, nodes)] }
}

/** CMD-61: the title: the plan's name, the floor, and what it was compared with and when. */
function titleOf(later: FloorPlan, floor: string, heading: ComparisonHeading, words: DrawingWords): string {
  const plan = later.title ?? later.site?.name ?? later.name ?? drawingText(words, 'drawing.comparison.untitled')
  // A floor by its name; by its id, as a floor, when its name is no more than that.
  const named = planFloors(later).find((f) => f.id === floor)?.name ?? floor
  const values = { plan, floor: named === floor ? drawingText(words, 'drawing.comparison.floor', { name: named }) : named, since: versionWords(words, heading.since) }
  const to = heading.to ?? null
  return to === null ? drawingText(words, 'drawing.comparison.title', values) : drawingText(words, 'drawing.comparison.title.to', { ...values, to: versionWords(words, to) })
}

/** The comparison as a picture of one floor. `earlier` is the earlier plan laid on `later` (`BuildingComparison.aligned`). */
export function comparisonPicture(earlier: FloorPlan, later: FloorPlan, marks: ComparisonMarks, options: ComparisonPictureOptions = {}): Picture {
  const floor = resolveFloor(later, options.floor)
  // MSG-34: the words of the later plan's display, in the language asked for when one is.
  const words = wordsOf(statedDisplay({ ...(later.display ?? {}), ...(options.language === undefined ? {} : { language: options.language }) }))
  const before = drawingOf(earlier, floor)
  const after = drawingOf(later, floor)
  const box = computeBounds([...pointsOf(before), ...pointsOf(after)])
  const frame: Bounds = {
    min: { x: box.min.x - MARGIN_M, y: box.min.y - MARGIN_M },
    max: { x: box.max.x + MARGIN_M, y: box.max.y + MARGIN_M },
    width: box.width + 2 * MARGIN_M,
    height: box.height + 2 * MARGIN_M
  }
  const base = planPicture(later, {
    floor,
    look: COMPARISON_LOOK,
    showDimensions: false,
    frame,
    ...(options.width === undefined ? {} : { width: options.width }),
    ...(words.language === 'en' ? {} : { language: words.language }),
    show: { title: false, key: false, notes: false, sketch: false, areas: false, warnings: false, above: false }
  })
  const mpp = base.view.width / base.width
  const changed = new Map(marks.changedRooms.map((r) => [r.room, saidText(words, r.label, (r as { readonly said?: Said }).said)] as const))
  const nodes: SvgNode[] = [
    ...base.nodes,
    ...markNodes(after, { walls: [], openings: [], rooms: [...changed.keys()] }, COMPARISON_COLORS.changed, COMPARISON_COLORS.changedFill, mpp, 'changed'),
    // What changed in both versions: where it was, outlined, under where it is now.
    ...markNodes(before, { ...marks.changed, rooms: [] }, COMPARISON_COLORS.changed, COMPARISON_COLORS.changedFill, mpp, 'changed-was', true),
    ...markNodes(after, { ...marks.changed, rooms: [] }, COMPARISON_COLORS.changed, COMPARISON_COLORS.changedFill, mpp, 'changed'),
    ...markNodes(before, marks.removed, COMPARISON_COLORS.removed, COMPARISON_COLORS.removedFill, mpp, 'removed'),
    ...markNodes(after, marks.added, COMPARISON_COLORS.added, COMPARISON_COLORS.addedFill, mpp, 'added'),
    // MSG-27: a wall made longer or shorter: only the stretch it gained or lost.
    ...stretchNodes(before, marks.stretches, 'removed', COMPARISON_COLORS.removed, mpp),
    ...stretchNodes(after, marks.stretches, 'added', COMPARISON_COLORS.added, mpp)
  ]
  for (const room of after.rooms) {
    const label = changed.get(room.id)
    if (label !== undefined) nodes.push(labelAt(room.labelAt, label, COMPARISON_COLORS.changed, mpp, 18, 'changed-label'))
  }
  const removedRooms = new Set(marks.removed.rooms)
  for (const room of before.rooms) {
    if (removedRooms.has(room.id)) nodes.push(labelAt(room.labelAt, drawingText(words, 'drawing.comparison.removed', { name: room.name || room.id }), COMPARISON_COLORS.removed, mpp, 18, 'removed-label'))
  }
  // CMD-61: each room added labelled, each room moved with its arrow, the numbers of the lists at their parts.
  const added = new Map(marks.addedRooms.map((r) => [r.room, saidText(words, r.label, (r as { readonly said?: Said }).said)] as const))
  for (const room of after.rooms) {
    const label = added.get(room.id)
    if (label !== undefined) nodes.push(labelAt(room.labelAt, label, COMPARISON_COLORS.added, mpp, 18, 'added-label'))
  }
  const units: Display = { ...statedDisplay(later.display ?? {}), decimal: words.decimal }
  nodes.push(...moveNodes(after, marks.moves, mpp, units))
  nodes.push(...numberNodes([{ lines: options.changes?.lines ?? [], issue: false }, { lines: options.issues?.lines ?? [], issue: true }], [after, before], mpp))
  const turn = options.turn === undefined || options.turn === null ? null : drawingText(words, `drawing.comparison.turn.${options.turn}`)
  const title = options.heading === undefined ? null : titleOf(later, floor, options.heading, words)
  const heading = titleBand(title, turn, after.north !== null, base.width, 1 / mpp, units, words)
  const lists = stackBands(listBand(drawingText(words, 'drawing.comparison.changes'), options.changes, false, base.width, words), listBand(drawingText(words, 'drawing.comparison.issues'), options.issues, true, base.width, words))
  const key = stackBands(stackBands(heading, keyBand(words)), lists)
  return { ...base, look: COMPARISON_LOOK, nodes, key: key ?? keyBand(words), ...(title === null ? {} : { title }) }
}

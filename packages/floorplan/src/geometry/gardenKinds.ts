/**
 * CNT-72: the garden's things in the kinds registry (`itemKinds.ts`): a fountain, a pergola and a
 * planter. A garden bench is the `bench` (`joineryKinds.ts`). Each may stand in the open, in no
 * room (`outdoor`), and is drawn, raised in 3D, seen in the elevations, exported, counted and
 * checked as every item is: never as a wall, so it adds nothing to what is said of the walls.
 *
 * A fountain and a planter are fixtures: they take the floor they stand on. A pergola is open
 * beneath: it takes no floor, and what stands under it (a table, a bench) does not stand in it
 * (`underfoot`, as a rug). Its posts, its beams and its slats are laid out from Grid's own drawing
 * sizes (`pergolaPost`, `pergolaSpan`, `pergolaSlats` in the tolerance table).
 *
 * As for Grid's other kinds, every symbol and solid is drawn inside the footprint the plan states,
 * in shares of it, and says nothing about how big a thing should be.
 *
 * Pure: plain data and functions of an item.
 */

import type { ItemBlock, ItemKindDefinition, ItemSymbol, SymbolPen } from './itemKinds'
import type { ItemKind } from '../types/floorplan'
import { said } from '../messages/say'
import { limit } from './tolerances'
import type { Vec2 } from './vec2'

const outline = (p: SymbolPen): Vec2[] => p.box(-0.5, -0.5, 0.5, 0.5)
const block = (shape: readonly Vec2[], bottom: number, top: number): ItemBlock => ({ outline: shape, bottom, top })
const about = (kind: ItemKind): ReturnType<typeof said> => said(`kind.about.${kind}`)

/** The share of a fountain's spread its water takes inside the rim, and its jet in the middle. */
const WATER = 0.42
const JET = 1 / 12
/** The share of a fountain's height its basin stands to. */
const BASIN = 0.4
/** The share of a planter's footprint inside its rim. */
const RIM = 0.42

/**
 * How a pergola is laid out, in shares of its footprint: its posts' middles along its length
 * (`posts`), each `postU` long and `postV` deep, set in a row along its back and one along its
 * front, its beams over each row, as deep as a post, and its slats' middles (`slats`), each
 * `slatU` wide, running across it from its back to its front.
 */
export interface PergolaLayout {
  readonly posts: readonly number[]
  readonly postU: number
  readonly postV: number
  readonly slats: readonly number[]
  readonly slatU: number
}

/**
 * A pergola's layout for a width and a depth in metres: a post at each corner and as many more
 * between, evenly, as keep each span within `pergolaSpan`; slats `pergolaSlats` apart, middle to
 * middle, spread evenly about its middle. A post is `pergolaPost` square, or as much of the
 * pergola as half its width or depth when that is less.
 */
export function pergolaLayout(width: number, depth: number): PergolaLayout {
  const post = limit('pergolaPost')
  const across = Math.min(post, width / 2)
  const postU = across / width
  const postV = Math.min(post, depth / 2) / depth
  const spans = Math.max(1, Math.ceil((width - across) / limit('pergolaSpan')))
  const posts = Array.from({ length: spans + 1 }, (_, i) => -0.5 + postU / 2 + ((1 - postU) * i) / spans)
  const slatWidth = across / 3
  const spacing = limit('pergolaSlats')
  const count = Math.max(1, Math.floor((width - slatWidth) / spacing) + 1)
  const slats = Array.from({ length: count }, (_, i) => ((i - (count - 1) / 2) * spacing) / width)
  return { posts, postU, postV, slats, slatU: slatWidth / width }
}

/** The pergola's posts, in plan, in rows along its back and its front. */
function pergolaPosts(p: SymbolPen, layout: PergolaLayout): Vec2[][] {
  const { posts, postU, postV } = layout
  return posts.flatMap((u) => [p.box(u - postU / 2, -0.5, u + postU / 2, -0.5 + postV), p.box(u - postU / 2, 0.5 - postV, u + postU / 2, 0.5)])
}

/** The pergola's two beams, along its back and its front. */
function pergolaBeams(p: SymbolPen, layout: PergolaLayout): Vec2[][] {
  return [p.box(-0.5, -0.5, 0.5, -0.5 + layout.postV), p.box(-0.5, 0.5 - layout.postV, 0.5, 0.5)]
}

/** The pergola in plan: its beams and its posts, and each slat a line across it. */
function pergolaSymbol(p: SymbolPen): ItemSymbol {
  const layout = pergolaLayout(p.width, p.depth)
  return {
    rings: [...pergolaBeams(p, layout), ...pergolaPosts(p, layout)],
    lines: layout.slats.map((u) => [p.point(u, -0.5), p.point(u, 0.5)]),
  }
}

/**
 * The pergola in 3D: its posts up to its beams, its beams on them and its slats on top, the beams
 * and the slats each as deep as a post is wide (no more than a quarter of its height).
 */
function pergolaSolid(p: SymbolPen, height: number): ItemBlock[] {
  const layout = pergolaLayout(p.width, p.depth)
  const deep = Math.min(limit('pergolaPost'), height / 4)
  const beams = height - 2 * deep
  const slats = height - deep
  return [
    ...pergolaPosts(p, layout).map((shape) => block(shape, 0, beams)),
    ...pergolaBeams(p, layout).map((shape) => block(shape, beams, slats)),
    ...layout.slats.map((u) => block(p.box(u - layout.slatU / 2, -0.5, u + layout.slatU / 2, 0.5), slats, height)),
  ]
}

/**
 * The garden kinds, in `GARDEN_KINDS` order:
 *
 * - fountain: its basin's rim, its water inside it and its jet in the middle;
 * - pergola: its two beams along its back and its front, its posts under them and its slats across;
 * - planter: its outline and its rim.
 *
 * In 3D, a fountain is its basin and its jet rising from the middle; a pergola its posts, beams and
 * slats; a planter its footprint to its height.
 */
export const GARDEN_KIND_DEFINITIONS: readonly ItemKindDefinition[] = [
  {
    kind: 'fountain',
    group: 'fixture',
    outdoor: true,
    word: 'fountain',
    about: about('fountain'),
    symbol: (p) => ({ rings: [p.ellipse(0, 0, 0.5, 0.5), p.ellipse(0, 0, WATER, WATER), p.ellipse(0, 0, JET, JET)], lines: [] }),
    solid: (p, h) => [block(p.ellipse(0, 0, 0.5, 0.5), 0, h * BASIN), block(p.ellipse(0, 0, JET, JET), 0, h)],
  },
  {
    kind: 'pergola',
    group: 'furniture',
    outdoor: true,
    underfoot: true,
    sides: false,
    word: 'pergola',
    about: about('pergola'),
    symbol: pergolaSymbol,
    solid: pergolaSolid,
  },
  {
    kind: 'planter',
    group: 'fixture',
    outdoor: true,
    word: 'planter',
    about: about('planter'),
    symbol: (p) => ({ rings: [outline(p), p.box(-RIM, -RIM, RIM, RIM)], lines: [] }),
  },
]

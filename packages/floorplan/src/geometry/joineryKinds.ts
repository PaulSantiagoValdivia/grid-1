/**
 * CNT-62: the counters and built-in joinery of the kinds registry (`itemKinds.ts`): a counter (a
 * shop's, a café's or a bar's: a top on a solid base, the top reaching out past the base at its
 * front, where its stools stand), a built-in bench seat, and `joinery` for any other built-in unit
 * (a reception desk, a run of shelving, a banquette's frame), drawn as a box and called by its
 * label. Each is a fixture, so it takes the floor it stands on, and is drawn, raised in 3D,
 * exported, counted and checked as every item is.
 *
 * Any of them may be curved (`curve` on the item): the pen bends every box and line along the
 * item's curve (`along`), so the symbols and solids below are the same for a straight counter and
 * a curved bar. A counter's stools are drawn by `itemStools`, in front of it.
 *
 * As for Grid's other kinds, every symbol and solid is drawn inside the footprint the plan states,
 * in shares of it, and says nothing about how big a thing should be.
 *
 * Pure: plain data and functions of an item.
 */

import type { ItemBlock, ItemKindDefinition, SymbolPen } from './itemKinds'
import type { ItemKind } from '../types/floorplan'
import { said } from '../messages/say'
import type { Vec2 } from './vec2'

const outline = (p: SymbolPen): Vec2[] => p.box(-0.5, -0.5, 0.5, 0.5)
const block = (shape: readonly Vec2[], bottom: number, top: number): ItemBlock => ({ outline: shape, bottom, top })
const about = (kind: ItemKind): ReturnType<typeof said> => said(`kind.about.${kind}`)

/** Where a counter's base stops short of its front, in shares of its depth: the top reaches out past it. */
const BASE_FRONT = 0.25

/**
 * The counter and joinery kinds, in `JOINERY_KINDS` order:
 *
 * - counter: its top's outline and the line of its base's front, under the top;
 * - bench: its outline and the line of its seat's front edge;
 * - joinery: its outline and a line across its front, where it opens, as a storage unit is drawn.
 *
 * In 3D, a counter is its base and its top, a twentieth of its height thick, reaching out over the
 * base at its front; a bench and joinery their footprint to their height.
 */
export const JOINERY_KIND_DEFINITIONS: readonly ItemKindDefinition[] = [
  {
    kind: 'counter',
    group: 'fixture',
    sides: false,
    word: 'counter',
    about: about('counter'),
    symbol: (p) => ({ rings: [outline(p)], lines: [p.along(BASE_FRONT)] }),
    solid: (p, h) => [block(p.box(-0.5, -0.5, 0.5, BASE_FRONT), 0, h * 0.95), block(outline(p), h * 0.95, h)],
  },
  {
    kind: 'bench',
    group: 'fixture',
    sides: false,
    // CNT-72: a garden bench too, standing in the open.
    outdoor: true,
    word: 'bench',
    about: about('bench'),
    symbol: (p) => ({ rings: [outline(p)], lines: [p.along(0.4)] }),
  },
  {
    kind: 'joinery',
    group: 'fixture',
    sides: false,
    labelled: true,
    word: 'joinery',
    about: about('joinery'),
    symbol: (p) => ({ rings: [outline(p)], lines: [p.along(0.4)] }),
  },
]

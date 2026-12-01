/**
 * CNT-68: the shelving of the kinds registry (`itemKinds.ts`): a run of shelving, a library's
 * stack or a store's racking, single or double sided. It is a fixture, so it takes the floor it
 * stands on, and is drawn, raised in 3D, exported, counted and checked as every item is. Its
 * shelves and sides are the item's own (`shelving` on the item), counted as shelf metres by
 * `itemShelving` (`shelving.ts`).
 *
 * As for Grid's other kinds, its symbol is drawn inside the footprint the plan states, in shares
 * of it, and says nothing about how big a run should be; it follows a curved run's curve.
 *
 * Pure: plain data and functions of an item.
 */

import type { ItemKindDefinition, SymbolPen } from './itemKinds'
import { said } from '../messages/say'
import type { Vec2 } from './vec2'

const outline = (p: SymbolPen): Vec2[] => p.box(-0.5, -0.5, 0.5, 0.5)

/**
 * The shelving kinds, in `SHELVING_KINDS` order:
 *
 * - shelving: its outline and its spine along its middle, the back its shelves stand against on
 *   a double-sided run. In 3D, its footprint to its height.
 */
export const SHELVING_KIND_DEFINITIONS: readonly ItemKindDefinition[] = [
  {
    kind: 'shelving',
    group: 'fixture',
    sides: false,
    word: 'shelving',
    about: said('kind.about.shelving'),
    symbol: (p) => ({ rings: [outline(p)], lines: [p.along(0)] }),
  },
]

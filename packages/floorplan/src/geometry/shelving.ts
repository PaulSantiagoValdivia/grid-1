/**
 * CNT-68: one item's shelf metres, from the figures it states: its length along the run (its
 * width, its length along its middle line when curved) times its shelves times its sides (1, its
 * front only, or 2, its front and its back). Unstated sides are read as 1. An item that states no
 * `shelving` has none. Grid's own way of counting the shelves as drawn, citing no document.
 *
 * Pure: an item in, plain data out.
 */

import type { Item } from '../types/floorplan'

/** One item's shelves, as counted. */
export interface ItemShelving {
  /** The run's length, its width, in metres. */
  readonly length: number
  readonly shelves: number
  readonly sides: 1 | 2
  /** Whether `sides` was stated, or read as 1. */
  readonly sidesStated: boolean
  /** Its shelf metres: length × shelves × sides. */
  readonly metres: number
}

/** An item's shelf metres, or null for one that states no shelves. */
export function itemShelving(item: Pick<Item, 'size' | 'shelving'>): ItemShelving | null {
  const stated = item.shelving
  if (stated === undefined) return null
  const sides = stated.sides ?? 1
  const length = item.size[0]
  return { length, shelves: stated.shelves, sides, sidesStated: stated.sides !== undefined, metres: length * stated.shelves * sides }
}

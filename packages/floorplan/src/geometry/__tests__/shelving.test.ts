/**
 * CNT-68: shelving, a fixture whose shelves and sides the item states, and its shelf metres: the
 * run's length times its shelves times its sides.
 */
import { describe, expect, it } from 'vitest'
import { ItemSchema, readItemKind, type Item } from '../../types/floorplan'
import { isItemKind, itemKindDefinition, takesFloor } from '../itemKinds'
import { itemSymbol } from '../items'
import { itemShelving } from '../shelving'
import { builtInItem } from '../../library'

const run = (extra: Partial<Item> = {}): Item => ({ id: 's1', kind: 'shelving', at: [2, 2], size: [4.5, 0.6], height: 2, ...extra })

describe('the shelving kind (CNT-68)', () => {
  it('is a fixture the registry holds, drawn with its outline and its spine', () => {
    expect(isItemKind('shelving')).toBe(true)
    expect(takesFloor('shelving')).toBe(true)
    expect(itemKindDefinition('shelving')?.word).toBe('shelving')
    const symbol = itemSymbol(run())!
    expect(symbol.rings).toHaveLength(1)
    expect(symbol.lines).toHaveLength(1)
  })

  it('reads the plain words for it as the kind', () => {
    for (const word of ['bookcase', 'Bookshelf', 'bookshelves', 'shelves', 'Shelving']) expect(readItemKind(word), word).toBe('shelving')
  })

  it('is in Grid\'s library, single and double sided', () => {
    expect(builtInItem('shelving')).toMatchObject({ kind: 'shelving', size: [0.9, 0.3] })
    expect(builtInItem('shelving-double')).toMatchObject({ kind: 'shelving', size: [0.9, 0.6] })
  })
})

describe('an item\'s shelving field (CNT-68)', () => {
  it('reads shelves and sides, and leaves an item that states none as it was', () => {
    expect(ItemSchema.parse(run({ shelving: { shelves: 6, sides: 2 } })).shelving).toEqual({ shelves: 6, sides: 2 })
    expect(ItemSchema.parse(run({ shelving: { shelves: 5 } })).shelving).toEqual({ shelves: 5 })
    expect('shelving' in ItemSchema.parse(run())).toBe(false)
  })

  it('refuses shelves that are not a whole number of one or more, sides other than 1 or 2, and any other field', () => {
    for (const shelving of [{ shelves: 0 }, { shelves: 2.5 }, { shelves: -1 }, { shelves: 4, sides: 3 }, { shelves: 4, sides: 0 }, { shelves: 4, faces: 2 }, {}]) {
      expect(ItemSchema.safeParse({ ...run(), shelving }).success, JSON.stringify(shelving)).toBe(false)
    }
  })
})

describe('shelf metres (CNT-68)', () => {
  it('are the run\'s length times its shelves, on one side', () => {
    expect(itemShelving(run({ shelving: { shelves: 6, sides: 1 } }))).toEqual({ length: 4.5, shelves: 6, sides: 1, sidesStated: true, metres: 27 })
  })

  it('are twice that on a double-sided run', () => {
    expect(itemShelving(run({ shelving: { shelves: 6, sides: 2 } }))?.metres).toBe(54)
  })

  it('read unstated sides as one, and say so', () => {
    expect(itemShelving(run({ shelving: { shelves: 5 } }))).toMatchObject({ sides: 1, sidesStated: false, metres: 22.5 })
  })

  it('take a curved run\'s length along its middle line, its width', () => {
    expect(itemShelving(run({ curve: { radius: 6 }, shelving: { shelves: 4, sides: 2 } }))?.metres).toBe(36)
  })

  it('count any item that states its shelves, and none for one that does not', () => {
    expect(itemShelving({ size: [1.2, 0.4], shelving: { shelves: 5 } })?.metres).toBeCloseTo(6, 12)
    expect(itemShelving(run())).toBeNull()
  })
})

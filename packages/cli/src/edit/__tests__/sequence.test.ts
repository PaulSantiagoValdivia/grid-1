/**
 * CMD-69: two patches one after another as one patch give the file what the two give in turn: a
 * part the first adds and the second changes or takes out, changes to one part merged, the later
 * winning, and rooms made part of others followed through both.
 */
import { describe, expect, it } from 'vitest'
import { applyPatch, emptyPatch, type Patch } from '../edits'
import { thenPatch } from '../sequence'

const raw = (): Record<string, unknown> => ({
  version: '1',
  walls: [
    { id: 'a', start: [0, 0], end: [4, 0], thickness: 0.1 },
    { id: 'b', start: [4, 0], end: [4, 3], thickness: 0.1 },
    { id: 'c', start: [4, 3], end: [0, 3], thickness: 0.1 },
  ],
  rooms: [
    { id: 'r1', name: 'One', use: 'bedroom', boundary: ['a', 'b', 'c'] },
    { id: 'r2', name: 'Two', boundary: ['b'] },
    { id: 'r3', name: 'Three', boundary: ['c'] },
  ],
  openings: [
    { id: 'o1', wall: 'a', type: 'door', offset: 1, width: 0.8 },
    { id: 'o2', wall: 'b', type: 'window', offset: 1, width: 1 },
  ],
  items: [{ id: 'i1', kind: 'bed', at: [1, 1], size: [1, 2], height: 0.5 }],
})

const first: Patch = {
  ...emptyPatch(['first']),
  walls: new Map([['b', { end: [4, 2.5] as [number, number] }]]),
  removeWalls: new Set(['a']),
  addWalls: [{ id: 'a-1', start: [0, 0], end: [2, 0], thickness: 0.1 }, { id: 'a-2', start: [2, 0], end: [4, 0], thickness: 0.1 }],
  rooms: new Map([['r1', { name: 'Uno', boundary: ['a-1', 'a-2', 'b', 'c'] }]]),
  removeRooms: new Set(['r3']),
  openings: new Map([['o1', { wall: 'a-1', offset: 1 }]]),
  roomsBecome: new Map([['r3', 'r2']]),
}

const second: Patch = {
  ...emptyPatch(['second']),
  walls: new Map([['a-1', { end: [1.5, 0] as [number, number] }], ['b', { start: [4, 0.1] as [number, number] }]]),
  removeWalls: new Set(['a-2']),
  addWalls: [{ id: 'a-3', start: [1.5, 0], end: [4, 0], thickness: 0.1 }],
  rooms: new Map([['r1', { use: 'living' }]]),
  removeRooms: new Set(['r2']),
  removeOpenings: new Set(['o2']),
  removeItems: new Set(['i1']),
  roomsBecome: new Map([['r2', 'r1']]),
  guessed: ['a guess'],
}

describe('two patches in sequence (CMD-69)', () => {
  it('give the file what the second gives after the first', () => {
    const inTurn = applyPatch(applyPatch(raw(), first), second)
    const once = applyPatch(raw(), thenPatch(first, second))
    const byId = (plan: Record<string, unknown>, key: string) => Object.fromEntries((plan[key] as Array<{ id: string }>).map((part) => [part.id, part]))
    for (const key of ['walls', 'rooms', 'openings']) expect(byId(once, key), key).toEqual(byId(inTurn, key))
    expect(once['items']).toEqual(inTurn['items'])
  })

  it('follows a room made part of another through both, and keeps both lists of lines', () => {
    const both = thenPatch(first, second)
    expect([...(both.roomsBecome ?? [])]).toEqual([['r3', 'r1'], ['r2', 'r1']])
    expect(both.said).toEqual(['first', 'second'])
    expect(both.guessed).toEqual(['a guess'])
  })

  it('refuses a patch with parts it does not sequence', () => {
    expect(() => thenPatch(first, { ...emptyPatch([]), whole: true })).toThrow()
  })
})

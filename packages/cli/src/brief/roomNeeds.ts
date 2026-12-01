/**
 * ARE-119: what a room wish asks of each room beyond its size: the fixtures it holds, a door
 * straight into a named room (an outdoor space most often), and the people it is for, with the
 * net area per person and one fixture per so many of them.
 *
 * - A fixture is counted in the room that holds the middle of its footprint, as every count of
 *   the plan's items reads it (`planFixtures`), with the rooms inside it when the wish says
 *   `with_inner`.
 * - One fixture per so many people is counted in the whole plan against the people of every room
 *   the wish means together, since one toilet room may serve several group rooms.
 * - The area per person is the room's net area (with its inner rooms when asked) over its people.
 * - A door to a room is a door or a doorless opening of the door graph (`wayGraph`) straight
 *   between the two, on the room's floor; a window is never one.
 *
 * Every figure is the person's own, never a code's. Pure: the measures come in, needs go out, and
 * `lines.ts` makes them lines met or missed by the wish's level.
 */
import { floorOf, itemKindWord, tolerance, type FloorPlan } from '@ongrid/floorplan/geometry'
import { say } from '@ongrid/floorplan/messages'
import { smallMetres } from '../quantities/units'
import type { Fixtures } from '../quantities/fixtures'
import type { Survey } from '../quantities/survey'
import type { ItemWish, RoomWish } from './brief'

type Room = FloorPlan['rooms'][number]

/** A part of the plan a need is about. */
export interface NeedPart {
  readonly kind: 'room' | 'opening'
  readonly id: string
}

/** One thing a wish asks, measured: holds or not, or null when it can't be measured. */
export interface Need {
  readonly holds: boolean | null
  readonly text: string
  readonly asked: string
  readonly drawn: string | null
  readonly unit: string
  readonly parts: readonly NeedPart[]
}

/** What the measuring needs from the brief's lines. */
export interface NeedsContext {
  readonly survey: Survey
  /** The plan's fixtures, counted on first use. */
  fixtures(): Fixtures
  /** The ways from room to room on a floor. */
  ways(floor: string): ReadonlyMap<string, ReadonlyArray<{ readonly room: string; readonly via: string }>>
  /** The rooms a name means, as the brief's lines find them. */
  named(name: string): readonly Room[]
}

/** How one room of the wish is measured: its words, its net area and the rooms inside it. */
export interface NeedsRoom {
  readonly room: Room
  /** The room's name as a line says it, with the rooms inside it when the wish asks. */
  readonly label: string
  /** Its net area, with the rooms inside it when asked; null when it can't be measured. */
  readonly net: number | null
  /** The rooms inside it the wish measures with it. */
  readonly inner: readonly Room[]
}

const q = (text: string): string => JSON.stringify(text)

/** "toilets", "basins": the kind as a person calls it, more than one. */
export const kindsWord = (kind: string): string => `${itemKindWord(kind)}s`

/** "3", "at least 3", "2 to 4": a count of fixtures asked. */
function countAsked(item: ItemWish): string {
  if (item.count !== null) return String(item.count)
  if (item.atLeast !== null && item.atMost !== null) return `${item.atLeast} to ${item.atMost}`
  return item.atLeast !== null ? `at least ${item.atLeast}` : `at most ${item.atMost}`
}

function countHolds(item: ItemWish, n: number): boolean {
  if (item.count !== null) return n === item.count
  return (item.atLeast === null || n >= item.atLeast) && (item.atMost === null || n <= item.atMost)
}

/** Whether a wish asks anything of its rooms this file measures. */
export function asksNeeds(wish: RoomWish): boolean {
  return wish.items.length > 0 || wish.doorTo !== null || wish.areaPerOccupant !== null
}

/** Each room's fixtures, its area per person and its door; `word` is "asked", "assumed" or "asked to avoid". */
export function roomNeeds(c: NeedsContext, wish: RoomWish, rooms: readonly NeedsRoom[], word: string): Need[] {
  const out: Need[] = []
  const perRoom = wish.items.filter((item) => item.perOccupants === null)
  const target = wish.doorTo === null ? [] : c.named(wish.doorTo)
  for (const each of rooms) {
    const ids = new Set([each.room.id, ...each.inner.map((r) => r.id)])
    const parts: NeedPart[] = [...ids].map((id) => ({ kind: 'room', id }))
    for (const item of perRoom) {
      const drawn = c.fixtures().rows.filter((row) => row.kind === item.kind && row.room !== null && ids.has(row.room)).length
      const asked = countAsked(item)
      out.push({ holds: countHolds(item, drawn), text: say('en', 'brief.items', { room: each.label, kinds: kindsWord(item.kind), word, asked, drawn }), asked, drawn: String(drawn), unit: kindsWord(item.kind), parts })
    }
    if (wish.areaPerOccupant !== null && wish.occupants !== null) {
      const asked = `at least ${wish.areaPerOccupant}`
      const values = { room: each.label, word, asked: wish.areaPerOccupant, occupants: wish.occupants }
      if (each.net === null) {
        out.push({ holds: null, text: say('en', 'brief.perOccupant.open', values), asked, drawn: null, unit: 'm²', parts })
      } else {
        const per = each.net / wish.occupants
        const holds = per >= wish.areaPerOccupant - tolerance('areaEqual') / wish.occupants
        out.push({ holds, text: say('en', 'brief.perOccupant', { ...values, drawn: smallMetres(per), net: smallMetres(each.net) }), asked, drawn: smallMetres(per), unit: 'm²', parts })
      }
    }
    if (wish.doorTo !== null) out.push(doorNeed(c, wish.doorTo, each, target, word))
  }
  const ratios = wish.items.filter((item) => item.perOccupants !== null)
  if (ratios.length > 0 && wish.occupants !== null && rooms.length > 0) {
    const people = wish.occupants * rooms.length
    for (const item of ratios) {
      const needed = Math.ceil(people / item.perOccupants!)
      const found = c.fixtures().rows.filter((row) => row.kind === item.kind)
      const asked = `at least ${needed}`
      out.push({
        holds: found.length >= needed,
        text: say('en', 'brief.items.ratio', { kinds: kindsWord(item.kind), word, per: item.perOccupants!, occupants: wish.occupants, count: rooms.length, people, needed, drawn: found.length }),
        asked,
        drawn: String(found.length),
        unit: kindsWord(item.kind),
        parts: rooms.map((r) => ({ kind: 'room', id: r.room.id })),
      })
    }
  }
  return out
}

/** A door, or a doorless opening, straight between a room and a room the name means, on the room's floor. */
function doorNeed(c: NeedsContext, to: string, each: NeedsRoom, target: readonly Room[], word: string): Need {
  const asked = q(to)
  const parts: NeedPart[] = [{ kind: 'room', id: each.room.id }, ...target.map((r): NeedPart => ({ kind: 'room', id: r.id }))]
  const values = { room: each.label, to: asked, word }
  const there = new Set(target.filter((r) => r.id !== each.room.id && floorOf(r) === floorOf(each.room)).map((r) => r.id))
  if (there.size === 0) return { holds: false, text: say('en', 'brief.doorTo.missing', values), asked, drawn: null, unit: 'doors', parts }
  const vias = (c.ways(floorOf(each.room)).get(each.room.id) ?? []).filter((w) => there.has(w.room) && c.survey.facts.openings.get(w.via)?.type !== 'window')
  const seen = [...new Set(vias.map((w) => w.via))]
  if (seen.length === 0) return { holds: false, text: say('en', 'brief.doorTo.none', values), asked, drawn: '0', unit: 'doors', parts }
  const said = seen.map((via) => {
    const opening = c.survey.facts.openings.get(via)
    return opening === undefined ? say('en', 'brief.doorTo.edge') : `${opening.type} ${q(via)}`
  })
  const openings = seen.filter((via) => c.survey.facts.openings.has(via)).map((id): NeedPart => ({ kind: 'opening', id }))
  return { holds: true, text: say('en', 'brief.doorTo.found', { ...values, via: said.join(', ') }), asked, drawn: String(seen.length), unit: 'doors', parts: [...parts, ...openings] }
}

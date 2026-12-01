/**
 * CNT-67: the fixtures' set-out from the wall faces, as `grid_schedule of=setout` gives it: one
 * table per room, each fixture with its centre line from the nearer wall face at its side, its
 * front from the wall face behind it, the wall it backs onto and, when Grid knows one, its outlet.
 * The figures are the core's (`itemSetOut`); the room each stands in and what is left out are
 * `planFixtures`'s, so the set-out lists the fixtures the other schedules list.
 */
import { itemSetOut, tolerance, type FloorPlan, type ItemSetOut } from '@ongrid/floorplan/geometry'
import { planFixtures } from './fixtures'
import { rounded } from './geometry'

export interface SetOutRow {
  readonly number: number
  readonly id: string
  readonly kind: string
  readonly label: string
  readonly floor: string
  readonly room: string | null
  readonly at: readonly [number, number]
  readonly turn: number
  /** Its centre line from the nearer wall face to its left or right (seen from its front); null with none either way. */
  readonly centre: { readonly wall: string; readonly toward: 'left' | 'right'; readonly distance: number } | null
  /** Its front from the wall face behind it, and the gap at its back; null with none behind. */
  readonly front: { readonly wall: string; readonly distance: number; readonly gap: number } | null
  /** The wall it backs onto; null when it stands free. */
  readonly backsOnto: string | null
  /** Where Grid's symbol draws its waste, from the same two faces; null when its kind draws none. */
  readonly outlet: { readonly at: readonly [number, number]; readonly fromSide: number | null; readonly fromBack: number | null } | null
}

export interface SetOutTable {
  /** Every fixture set out, numbered in plan order. */
  readonly rows: readonly SetOutRow[]
  /** The rooms in the order their first fixture comes, each with its rows' ids; null for no room. */
  readonly rooms: readonly { readonly room: string | null; readonly items: readonly string[] }[]
  /** Items left out, as `planFixtures` leaves them out. */
  readonly leftOut: readonly string[]
  /** The gap within which a fixture backs onto a wall (`setOutBacksOnto`). */
  readonly backsOntoWithin: number
}

/** The wall each item backs onto, by id, for every fixture and piece of furniture on the floor. */
export function backsOntoById(plan: FloorPlan, floor?: string): ReadonlyMap<string, string | null> {
  return new Map(itemSetOut(plan, floor === undefined ? {} : { floor }).map((row) => [row.id, row.backsOnto] as const))
}

const point = (x: number, y: number): [number, number] => [rounded(x), rounded(y)]

function rowOf(number: number, set: ItemSetOut, label: string, room: string | null): SetOutRow {
  return {
    number,
    id: set.id,
    kind: set.kind,
    label,
    floor: set.floor,
    room,
    at: point(set.at.x, set.at.y),
    turn: set.turn,
    centre: set.side === null ? null : { wall: set.side.wall, toward: set.side.toward, distance: rounded(set.side.centre) },
    front: set.back === null ? null : { wall: set.back.wall, distance: rounded(set.back.front), gap: rounded(set.back.gap) },
    backsOnto: set.backsOnto,
    outlet: set.outlet === null ? null : { at: point(set.outlet.at.x, set.outlet.at.y), fromSide: set.outlet.fromSide === null ? null : rounded(set.outlet.fromSide), fromBack: set.outlet.fromBack === null ? null : rounded(set.outlet.fromBack) },
  }
}

/** The set-out of the plan's fixtures (furniture and points are not set out), on one floor or all. */
export function setOutTable(plan: FloorPlan, floor?: string): SetOutTable {
  const fixtures = planFixtures(plan, floor === undefined ? undefined : [floor])
  const listed = new Map(fixtures.rows.filter((row) => row.group === 'fixture').map((row) => [row.id, row] as const))
  const rows: SetOutRow[] = []
  for (const set of itemSetOut(plan, { ...(floor === undefined ? {} : { floor }), groups: ['fixture'] })) {
    const row = listed.get(set.id)
    if (row !== undefined) rows.push(rowOf(rows.length + 1, set, row.label, row.room))
  }
  const rooms: { room: string | null; items: string[] }[] = []
  for (const row of rows) {
    const group = rooms.find((r) => r.room === row.room)
    if (group === undefined) rooms.push({ room: row.room, items: [row.id] })
    else group.items.push(row.id)
  }
  return { rows, rooms, leftOut: fixtures.leftOut, backsOntoWithin: tolerance('setOutBacksOnto') }
}

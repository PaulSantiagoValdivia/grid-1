/**
 * ARE-102: the parts of a change's lists that come from comparing the building before the work
 * with the building after it, piece by piece, rather than from the phase of one part.
 *
 * - The slabs and the roofs (`changeSlabsAndRoofs`): `planEnvelope` of each state, floor by floor.
 *   The part of a floor's slab after the work that was no slab before is new slab; the part before
 *   that is no slab after is broken out. The same for its roof: a storey built on an old roof
 *   strips the part of it under the storey, and the new storey has a slab and a roof of its own.
 *   Each is marked assumed, as `grid_takeoff`'s are: the plan states no slab and no roof. A fit-out
 *   on a base plan has none: its shell's slab and roof are the base's (ARE-55).
 * - The floors of the new rooms (`changeFloors`): a new room made of old rooms is new floor only
 *   where no room stood before (where a wall stood, or outside the building), unless it names a
 *   floor finish the old room under it did not name, when that part is new finish too.
 *
 * Pieces under `areaReported` are dropped (`cutOutline`), so no sliver where two outlines meet is
 * priced. Pure: a plan in, lines out.
 */
import { planEnvelope, tolerance, type FloorEnvelope, type FloorPlan, type Room } from '@ongrid/floorplan/geometry'
import { cutOutline, multiArea } from '@ongrid/floorplan/geometry/polygons'
import { english, said } from '@ongrid/floorplan/messages'
import { planAreas } from './areas'
import type { ChangeLine } from './change'
import { planAsItStands } from './phaseState'
import { surveyPlan, type SurveyRoom } from './survey'

/** Pieces of floor on plan, as `polygon-clipping` (MIT) takes them. */
type MultiPolygon = NonNullable<FloorEnvelope['outline']>

/** A size as a key writes it: metres, to the millimetre, with no trailing zeros. */
const size = (value: number): string => String(Math.round(value * 1000) / 1000)

const diff = (a: MultiPolygon, b: MultiPolygon): MultiPolygon => (a.length === 0 ? [] : b.length === 0 ? a : cutOutline('difference', a, [b]) ?? [])
const meet = (a: MultiPolygon, b: MultiPolygon): MultiPolygon => (a.length === 0 || b.length === 0 ? [] : cutOutline('intersection', a, [b]) ?? [])

/** A change line with where it goes in its list. */
export type ShellLine = ChangeLine & { readonly order: readonly (number | string)[] }

const byFloor = (envelope: { readonly floors: readonly FloorEnvelope[] }): Map<string, FloorEnvelope> => new Map(envelope.floors.map((f) => [f.floor, f] as const))

/** A roof piece's area on its slope: on each facet it lies on, its plan area over the cosine of the facet's pitch. */
function onSlope(pieces: MultiPolygon, roof: NonNullable<FloorEnvelope['roof']>): number {
  const area = multiArea(pieces)
  let extra = 0
  for (const facet of roof.facets) {
    if (facet.part !== undefined || facet.area <= tolerance('areaEqual') || facet.slopeArea <= facet.area) continue
    extra += multiArea(meet(pieces, facet.pieces)) * (facet.slopeArea / facet.area - 1)
  }
  return area + extra
}

/** The slabs and roofs the work builds and takes away, floor by floor. */
export function changeSlabsAndRoofs(plan: FloorPlan, floors?: readonly string[]): ShellLine[] {
  if (plan.base !== undefined) return []
  const options = floors === undefined ? {} : { floors }
  const before = byFloor(planEnvelope(planAsItStands(plan, 'before'), options))
  const after = byFloor(planEnvelope(planAsItStands(plan, 'after'), options))
  const lines: ShellLine[] = []
  const slabRule = english(said('change.rule.slab'))
  const roofRule = english(said('change.rule.roof'))
  for (const floor of [...new Set([...before.keys(), ...after.keys()])]) {
    const was = before.get(floor)
    const now = after.get(floor)
    const slab = (env: FloorEnvelope | undefined): MultiPolygon => env?.slab?.pieces ?? []
    const roof = (env: FloorEnvelope | undefined): MultiPolygon => env?.roof?.pieces ?? []
    for (const [list, from, to, env] of [['new', now, was, now], ['demolish', was, now, was]] as const) {
      const s = env?.slab
      const slabPieces = diff(slab(from), slab(to))
      if (s != null && slabPieces.length > 0) {
        const kind = english(said(s.kind === 'base' ? 'change.slab.base' : 'change.slab.floor'))
        lines.push({
          key: `${list}:slab:${s.kind}:${size(s.thickness)}`,
          what: english(said(list === 'new' ? 'change.what.slab.new' : 'change.what.slab.demolish', { kind, thickness: `${s.thickness.toFixed(2)} m` })),
          quantity: multiArea(slabPieces),
          unit: 'm2',
          rule: slabRule,
          assumed: true,
          list,
          order: [s.kind === 'base' ? 0 : 1, s.thickness],
        })
      }
      const r = env?.roof
      const roofPieces = diff(roof(from), roof(to))
      if (r != null && roofPieces.length > 0) {
        const shape = r.shape ?? 'flat'
        lines.push({
          key: `${list}:roof:${shape}`,
          what: english(said(list === 'new' ? 'change.what.roof.new' : 'change.what.roof.demolish', { shape })),
          quantity: onSlope(roofPieces, r),
          unit: 'm2',
          rule: roofRule,
          assumed: true,
          list,
          order: [2, shape],
        })
      }
    }
  }
  return lines
}

/** A room's floor as pieces, with its holes; none when it has no outline. */
function piecesOf(room: SurveyRoom | undefined): MultiPolygon {
  if (room === undefined || room.polygon.length < 3) return []
  const ring = (points: readonly { readonly x: number; readonly y: number }[]): [number, number][] => points.map((p): [number, number] => [p.x, p.y])
  return [[ring(room.polygon), ...room.holes.filter((h) => h.length >= 3).map(ring)]]
}

const floorFinish = (room: Pick<Room, 'finishes'> | undefined): string | null => {
  const finish = room?.finishes?.floor
  return typeof finish === 'string' ? finish : null
}

/** The floor of each new room that is new: where no room stood before, or under a floor finish it names that the old room did not. */
export function changeFloors(plan: FloorPlan, phaseOf: (id: string) => string | undefined, floors?: readonly string[]): ShellLine[] {
  const request = floors === undefined ? {} : { floors }
  const afterSurvey = surveyPlan(plan)
  const after = planAreas(afterSurvey, request)
  const stood = planAsItStands(plan, 'before')
  const beforeSurvey = surveyPlan(stood)
  const before = planAreas(beforeSurvey, request)
  const stated = new Map(plan.rooms.map((r) => [r.id, r] as const))
  const old = new Map<string, { readonly pieces: MultiPolygon; readonly finish: string | null }[]>()
  for (const floor of before.floors) {
    for (const room of floor.rooms) {
      const own = stood.rooms.find((r) => r.id === room.id)
      if (own?.partOf !== undefined) continue
      const pieces = piecesOf(beforeSurvey.byId.get(room.id))
      if (pieces.length === 0) continue
      old.set(floor.floor, [...(old.get(floor.floor) ?? []), { pieces, finish: floorFinish(own) }])
    }
  }
  const lines = new Map<string, ShellLine>()
  const rule = english(said('change.rule.floor'))
  for (const floor of after.floors) {
    for (const room of floor.rooms) {
      if (phaseOf(room.id) !== 'new' || room.net === null || room.countedWith !== undefined) continue
      const pieces = piecesOf(afterSurvey.byId.get(room.id))
      const whole = multiArea(pieces)
      const finish = floorFinish(stated.get(room.id))
      const under = old.get(floor.floor) ?? []
      // The part over no old room, and the part over an old room whose floor finish it changes.
      let fresh = whole
      if (whole > tolerance('areaEqual') && under.length > 0) {
        fresh = multiArea(cutOutline('difference', pieces, under.map((o) => o.pieces)) ?? pieces)
        if (finish !== null) for (const o of under) if (o.finish !== finish) fresh += multiArea(meet(pieces, o.pieces))
      }
      const quantity = whole > tolerance('areaEqual') ? room.net * Math.min(1, fresh / whole) : room.net
      if (quantity <= tolerance('areaEqual')) continue
      const use = room.use ?? 'no-use'
      const useWords = use === 'no-use' ? english(said('change.use.none')) : use
      const key = finish === null ? `new:floor:${use}` : `new:floor:${use}:${finish}`
      const was = lines.get(key)
      lines.set(key, {
        key,
        what: english(finish === null ? said('change.what.floor', { use: useWords }) : said('change.what.floor.finish', { use: useWords, finish })),
        quantity: (was?.quantity ?? 0) + quantity,
        unit: 'm2',
        rule,
        assumed: false,
        list: 'new',
        order: [9, use, finish ?? ''],
      })
    }
  }
  return [...lines.values()]
}

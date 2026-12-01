/**
 * ARE-120: the net and gross areas of a building of mixed use per kind of building (each floor's
 * `building`, else the plan's) or per zone (each room's `zone` fact, else its floor's), with the
 * shared core and plant apart as a group of its own and shared out by a stated rule.
 *
 * Every figure comes from `planAreas`' rooms and floors; nothing is measured here:
 * - a room the totals count goes to the core when its use is one of `CORE_USES`, else to its group;
 * - a floor's gross internal and gross external area are shared among the groups on it, the core
 *   one of them, by their net on that floor; a floor with no net goes whole to its own group;
 * - the core is shared among the other groups by each one's net over the floors measured.
 * So the groups and the core add up to the net and to each gross figure.
 *
 * Pure: the plan and its areas in, the figures out.
 */
import { floorBuilding, floorOf } from '@ongrid/floorplan/geometry'
import { factOf, factText, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { notCounted, type FloorAreas, type PlanAreas } from './areas'
import { CORE_USES } from './lettable'

/** What the areas are grouped by: each floor's kind of building, or each room's zone. */
export const AREAS_BY = ['kind', 'zone'] as const
export type AreasBy = (typeof AREAS_BY)[number]

/** The fact a room, or a floor, states its zone by. */
export const ZONE_FACT = 'zone'

/** The three figures of a group, or of its share of the core. Gross is null when a floor it stands on has none. */
export interface GroupFigures {
  readonly net: number
  readonly grossInternal: number | null
  readonly grossExternal: number | null
}

export interface AreaGroup extends GroupFigures {
  /** The kind of building or the zone; null for the rooms whose floor or room states none. */
  readonly group: string | null
  /** The floors it has floor on, in the plan's order. */
  readonly floors: readonly string[]
  /** Its net by room use. */
  readonly byUse: Readonly<Record<string, number>>
  /** Its share of the core, by its net over every group's. */
  readonly coreShare: GroupFigures
  /** Its own figures with its share of the core. */
  readonly withCore: GroupFigures
}

export interface AreasByFigures {
  readonly by: AreasBy
  readonly groups: readonly AreaGroup[]
  /** The shared core and plant: the rooms of `uses`, on every floor. */
  readonly core: GroupFigures & { readonly uses: readonly string[]; readonly floors: readonly string[]; readonly byUse: Readonly<Record<string, number>> }
}

type Room = FloorPlan['rooms'][number]

/** A part's zone fact as text, or undefined when it states none. */
function zoneOf(part: { readonly properties?: Room['properties'] }): string | undefined {
  const value = factOf(part, ZONE_FACT)
  return value === undefined ? undefined : factText(value)
}

/** The group a floor's own floor goes to: its kind, or its zone fact. */
function floorGroup(plan: FloorPlan, by: AreasBy, floor: string): string | null {
  if (by === 'kind') return floorBuilding(plan, floor) ?? null
  const stated = (plan.floors ?? []).find((f) => f.id === floor)
  return stated === undefined ? null : zoneOf(stated) ?? null
}

/** Whether the plan states groups for `by`: two kinds over its floors, or any room or floor stating a zone. */
export function statedGroups(plan: FloorPlan, areas: Pick<PlanAreas, 'floors'>, by: AreasBy): readonly string[] {
  const out = new Set<string>()
  if (by === 'kind') {
    for (const f of areas.floors) {
      const kind = floorBuilding(plan, f.floor)
      if (kind !== undefined) out.add(kind)
    }
    return [...out]
  }
  for (const f of areas.floors) {
    const own = floorGroup(plan, by, f.floor)
    if (own !== null) out.add(own)
  }
  for (const room of plan.rooms) {
    const zone = zoneOf(room)
    if (zone !== undefined) out.add(zone)
  }
  return [...out]
}

interface Tally {
  net: number
  grossInternal: number | null
  grossExternal: number | null
  floors: Set<string>
  byUse: Map<string, number>
}

const NO_USE = 'not said'

/** ARE-120: the areas per kind of building or zone, with the core apart and shared by net. */
export function areasBy(plan: FloorPlan, areas: Pick<PlanAreas, 'floors'>, by: AreasBy): AreasByFigures {
  const rooms = new Map(plan.rooms.map((room) => [`${floorOf(room)}\u0000${room.id}`, room] as const))
  const groups = new Map<string | null, Tally>()
  const core: Tally = { net: 0, grossInternal: 0, grossExternal: 0, floors: new Set(), byUse: new Map() }
  const tally = (group: string | null): Tally => {
    let t = groups.get(group)
    if (t === undefined) { t = { net: 0, grossInternal: 0, grossExternal: 0, floors: new Set(), byUse: new Map() }; groups.set(group, t) }
    return t
  }
  for (const f of areas.floors) addFloor(plan, by, f, rooms, tally, core)
  const own = [...groups.entries()]
  const shareable = own.reduce((sum, [, t]) => sum + t.net, 0)
  const shareOf = (t: Tally, m: 'net' | 'grossInternal' | 'grossExternal'): number | null => {
    const whole = core[m]
    if (whole === null) return null
    return shareable === 0 ? 0 : (whole * t.net) / shareable
  }
  const plus = (a: number | null, b: number | null): number | null => (a === null || b === null ? null : a + b)
  const floorOrder = areas.floors.map((f) => f.floor)
  const inOrder = (set: ReadonlySet<string>): string[] => floorOrder.filter((id) => set.has(id))
  const byUse = (t: Tally): Record<string, number> => Object.fromEntries(t.byUse)
  return {
    by,
    groups: own.map(([group, t]): AreaGroup => {
      const coreShare = { net: shareOf(t, 'net') ?? 0, grossInternal: shareOf(t, 'grossInternal'), grossExternal: shareOf(t, 'grossExternal') }
      return {
        group,
        floors: inOrder(t.floors),
        net: t.net,
        grossInternal: t.grossInternal,
        grossExternal: t.grossExternal,
        byUse: byUse(t),
        coreShare,
        withCore: { net: t.net + coreShare.net, grossInternal: plus(t.grossInternal, coreShare.grossInternal), grossExternal: plus(t.grossExternal, coreShare.grossExternal) },
      }
    }),
    core: { uses: CORE_USES, floors: inOrder(core.floors), net: core.net, grossInternal: core.grossInternal, grossExternal: core.grossExternal, byUse: byUse(core) },
  }
}

/** One floor's rooms into their groups and the core, and its gross shared among them by their net. */
function addFloor(plan: FloorPlan, by: AreasBy, f: FloorAreas, rooms: ReadonlyMap<string, Room>, tally: (group: string | null) => Tally, core: Tally): void {
  const own = floorGroup(plan, by, f.floor)
  const nets = new Map<Tally, number>()
  for (const room of f.rooms) {
    if (notCounted(room) !== null || room.net === null) continue
    const use = room.use ?? NO_USE
    const stated = rooms.get(`${f.floor}\u0000${room.id}`)
    const zone = by === 'zone' && stated !== undefined ? zoneOf(stated) : undefined
    const t = CORE_USES.includes(room.use ?? '') ? core : tally(zone ?? own)
    t.net += room.net
    t.byUse.set(use, (t.byUse.get(use) ?? 0) + room.net)
    t.floors.add(f.floor)
    nets.set(t, (nets.get(t) ?? 0) + room.net)
  }
  const floorNet = [...nets.values()].reduce((a, b) => a + b, 0)
  // A floor with no net (massing, or only rooms the totals leave out) goes whole to its own group.
  if (floorNet === 0) {
    const t = tally(own)
    t.floors.add(f.floor)
    nets.set(t, 1)
  }
  const total = floorNet === 0 ? 1 : floorNet
  for (const m of ['grossInternal', 'grossExternal'] as const) {
    const gross = f[m]
    for (const [t, net] of nets) t[m] = gross === null || t[m] === null ? null : t[m]! + (gross * net) / total
  }
}

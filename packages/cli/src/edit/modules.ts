/**
 * LVL-33: a row of volumetric modules placed (`placeModules`, `grid_place_modules`), on one floor
 * or stacked on several. A patch of the plan's own `modules`, and of its `moduleTypes` when the
 * type is new, as every change is.
 *
 * The row starts at a corner, `at`: the first module's outside corner on its own -x and -y sides.
 * Its modules stand side by side across their width (`join: 'side'`) or end to end along their
 * length (`'end'`), the joint between each two, and the whole row is turned `turn` degrees
 * counter-clockwise about that corner. The joint is the call's, else the type's, else none.
 * Each floor named gets the same row, so the modules above stand on the ones below. A group
 * placed again replaces its own modules (`<group>-<n>`).
 */
import { moduleSchedule, planFloors } from '@ongrid/floorplan/geometry'
import { english, said } from '@ongrid/floorplan/messages'
import type { FloorPlan, ModuleType, VolumetricModule } from '@ongrid/floorplan/types/floorplan'
import type { Survey } from '../quantities/survey'
import { emptyPatch, type Patch } from './edits'
import { EditRefused } from './refused'

type Pair = [number, number]

/** A new module type's sizes, in metres. */
export interface ModuleTypeSizes {
  readonly name?: string
  readonly width: number
  readonly length: number
  readonly height: number
  readonly wallThickness: number
  readonly floorThickness: number
  readonly ceilingThickness: number
  readonly joint?: number
}

/** What a `grid_place_modules` call says. */
export interface ModulesRequest {
  readonly group: string
  readonly type: string
  /** The type's sizes, when the plan does not hold it yet. */
  readonly sizes?: Partial<ModuleTypeSizes>
  readonly at: Pair
  readonly count: number
  readonly join?: 'side' | 'end'
  readonly turn?: number
  readonly joint?: number
  /** The floors to place the row on, each the same; the ground floor when left out. */
  readonly floors?: readonly string[]
}

const SIZE_KEYS = ['width', 'length', 'height', 'wallThickness', 'floorThickness', 'ceilingThickness'] as const

/** Whether a module is one of a group's: `<group>-<n>`. */
const ofGroup = (module: VolumetricModule, group: string): boolean => module.id.startsWith(`${group}-`) && /^\d+$/.test(module.id.slice(group.length + 1))

/** The ids of the plan's other parts, which a module's may not take. */
const otherIds = (plan: FloorPlan): Set<string> =>
  new Set([
    ...plan.walls.map((w) => w.id),
    ...plan.rooms.map((r) => r.id),
    ...plan.openings.map((o) => o.id),
    ...(plan.stairs ?? []).map((s) => s.id),
    ...(plan.items ?? []).map((i) => i.id),
    ...(plan.columns ?? []).map((c) => c.id),
    ...(plan.bays ?? []).map((b) => b.id),
    ...(plan.ramps ?? []).map((r) => r.id),
  ])

/** The type the row is of: the plan's own, or a new one from the sizes given. Refused when neither holds. */
function typeFor(plan: FloorPlan, request: ModulesRequest): { type: ModuleType; added: boolean } {
  const stated = (plan.moduleTypes ?? []).find((t) => t.id === request.type)
  const given = Object.entries(request.sizes ?? {}).filter(([, value]) => value !== undefined)
  if (stated !== undefined) {
    if (given.length > 0) throw new EditRefused(english(said('edit.modules.typeHeld', { type: request.type })))
    return { type: stated, added: false }
  }
  const sizes = request.sizes ?? {}
  const missing = SIZE_KEYS.filter((key) => sizes[key] === undefined)
  if (missing.length > 0) throw new EditRefused(english(said('edit.modules.typeNew', { type: request.type, missing: missing.join(', ') })))
  const type: ModuleType = {
    id: request.type,
    ...(sizes.name === undefined ? {} : { name: sizes.name }),
    width: sizes.width!,
    length: sizes.length!,
    height: sizes.height!,
    wallThickness: sizes.wallThickness!,
    floorThickness: sizes.floorThickness!,
    ceilingThickness: sizes.ceilingThickness!,
    ...(sizes.joint === undefined ? {} : { joint: sizes.joint }),
  }
  if (type.width - 2 * type.wallThickness <= 0 || type.length - 2 * type.wallThickness <= 0 || type.height - type.floorThickness - type.ceilingThickness <= 0) {
    throw new EditRefused(english(said('edit.modules.noInside', { type: request.type })))
  }
  return { type, added: true }
}

/** The middles of a row's modules, from its corner, turned about it. */
export function rowMiddles(type: Pick<ModuleType, 'width' | 'length'>, at: Pair, count: number, join: 'side' | 'end', joint: number, turn: number): Pair[] {
  const angle = (turn * Math.PI) / 180
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const out: Pair[] = []
  for (let n = 0; n < count; n++) {
    const u = join === 'side' ? n * (type.width + joint) + type.width / 2 : type.width / 2
    const v = join === 'side' ? type.length / 2 : n * (type.length + joint) + type.length / 2
    out.push([at[0] + c * u - s * v, at[1] + s * u + c * v])
  }
  return out
}

/** A row of modules placed on each floor asked, the type added when new; a group placed again is replaced. */
export function placeModules(survey: Survey, request: ModulesRequest): Patch {
  const plan = survey.plan
  const floorIds = planFloors(plan).map((f) => f.id)
  const floors = request.floors ?? []
  const unknown = floors.find((f) => !floorIds.includes(f))
  if (unknown !== undefined) throw new EditRefused(english(said('edit.modules.noFloor', { floor: unknown, floors: floorIds.join(', ') })))
  const { type, added } = typeFor(plan, request)
  const all = plan.modules ?? []
  const replaced = all.filter((m) => ofGroup(m, request.group))
  const kept = all.filter((m) => !ofGroup(m, request.group))
  const joint = request.joint ?? type.joint ?? 0
  const turn = request.turn ?? 0
  const middles = rowMiddles(type, request.at, request.count, request.join ?? 'side', joint, turn)
  const made: VolumetricModule[] = []
  for (const floor of floors.length === 0 ? [undefined] : floors) {
    for (const at of middles) {
      made.push({ id: `${request.group}-${made.length + 1}`, type: type.id, at: [round(at[0]), round(at[1])], ...(turn === 0 ? {} : { turn }), ...(floor === undefined ? {} : { floor }) })
    }
  }
  const taken = otherIds(plan)
  const keptIds = new Set(kept.map((m) => m.id))
  const clash = made.find((m) => taken.has(m.id) || keptIds.has(m.id))
  if (clash !== undefined) throw new EditRefused(english(said('edit.modules.idTaken', { id: clash.id })))
  const modules = [...kept, ...made]
  const moduleTypes = added ? [...(plan.moduleTypes ?? []), type] : plan.moduleTypes
  const after = moduleSchedule({ ...plan, modules, ...(moduleTypes === undefined ? {} : { moduleTypes }) })
  const lines = [
    english(
      said(replaced.length === 0 ? 'edit.modules.placed' : 'edit.modules.placedAgain', {
        count: made.length,
        type: type.id,
        floors: floors.length === 0 ? 1 : floors.length,
        joint: String(joint),
        first: made[0]!.id,
        last: made[made.length - 1]!.id,
        replaced: replaced.length,
      })
    ),
    ...(added ? [english(said('edit.modules.typeAdded', { type: type.id }))] : []),
    english(said('edit.modules.total', { count: after.total.count })),
  ]
  return {
    ...emptyPatch(lines),
    plan: { modules, ...(added ? { moduleTypes } : {}) },
    extra: { modules: made.length, group: request.group, type: type.id, first: made[0]!.id, last: made[made.length - 1]!.id, total: after.total.count },
  }
}

/** A place to the tenth of a millimetre, so a row's sums write no floating-point tail into the file. */
const round = (value: number): number => Math.round(value * 10_000) / 10_000 + 0

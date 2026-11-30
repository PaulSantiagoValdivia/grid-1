/**
 * ARE-72: the measures for homes, asked about as questions after the check.
 *
 * A home is each flat the plan lists (`planFlats`), or, with none, the whole plan when it says it
 * is a home (`buildingKind`: a room used as a bedroom or a living room). While rooms ask what kind
 * of building it is (ARE-85), no question about homes is asked of them. Of each home Grid asks:
 *
 * - whether it has a bathroom, a kitchen and a way in: a room used as one, or named so, and a
 *   door, an opening or an open edge from one of its rooms to the outside or to a room that is
 *   not the home's;
 * - whether a bedroom, living or dining room, or a kitchen, bathroom or toilet, is far smaller or
 *   narrower than a home's ever is: its net area as `grid_areas` gives it, its width the widest
 *   circle it holds as `grid_measure` gives it, against Grid's own limits (`homeRoomSmallest` and
 *   the like in the tolerances table), with no place or country needed;
 * - whether a room's name says one use ("Bedroom 2") while its use says another (`living`);
 * - ARE-84: whether the only way into the home, or into a room of it, passes through a bedroom, a
 *   bathroom or a toilet (`homeThroughWays`), as a kitchen behind a bedroom a split left is.
 *
 * Each is a question, never a rule: the figures are Grid's own and cite no document, and nothing
 * here says what a home must have. Pure: a survey in, records out. Nothing here reads a file.
 */
import { buildingKind, limit, planFlats, roomsNamedAsNoHome } from '@ongrid/floorplan/geometry'
import { foldUseWord, ROOM_USES, USE_WORDS, type RoomUse } from '@ongrid/floorplan/types/floorplan'
import { roomUseOfLabel, say } from '@ongrid/floorplan/messages'
import { planAreas } from './areas'
import { measureRoom, OUTSIDE, wayGraph } from './measure'
import type { Survey, SurveyRoom } from './survey'
import { smallMetres } from './units'

/** What a home is asked for. */
export const USUAL_ROOMS = ['bathroom', 'kitchen', 'entrance'] as const
export type UsualRoom = (typeof USUAL_ROOMS)[number]

/** A home of the plan: a flat, or the whole plan (`id` null). */
export interface Home {
  readonly id: string | null
  /** The flat's name, else its id; null for the whole plan. */
  readonly name: string | null
  /** Its rooms, by id: no outdoor space and no void. */
  readonly rooms: readonly string[]
}

export type HomeQuestionKind = 'lacks' | 'small' | 'narrow' | 'name-use' | 'through'

export interface HomeQuestion {
  readonly kind: HomeQuestionKind
  /** The flat it is about, by id; null for the whole plan as one home. */
  readonly home: string | null
  /** The room it is about; null for a room the home lacks, and for `through` the home's own way in. */
  readonly room: string | null
  /** ARE-84, for `through`: the bedrooms, bathrooms and toilets every way in passes through, by id, nearest the way in first. */
  readonly through: readonly string[]
  /** What the home lacks, for `lacks`. */
  readonly lacks: UsualRoom | null
  /** The room's use as stated, for `small`, `narrow` and `name-use`. */
  readonly use: RoomUse | null
  /** The uses the room's name says, for `name-use`. */
  readonly named: readonly RoomUse[]
  /** The size drawn and Grid's limit, for `small` (m²) and `narrow` (m). */
  readonly drawn: number | null
  readonly limit: number | null
  readonly text: string
}

/** The rooms a home lives in, measured against `homeRoomSmallest` and `homeRoomNarrowest`. */
const LIVING_USES: readonly RoomUse[] = ['bedroom', 'living', 'dining']
/** A home's wet rooms, measured against `homeWetRoomSmallest` and `homeWetRoomNarrowest`. */
const WET_USES: readonly RoomUse[] = ['kitchen', 'bathroom', 'toilet']

/** The uses a name is read for in a home: the rooms of a home and the ways between them. */
const HOME_NAME_USES: readonly RoomUse[] = ['bedroom', 'living', 'dining', 'kitchen', 'bathroom', 'toilet', 'utility', 'study', 'office', 'corridor', 'stair', 'storage', 'parking', 'plant']

/**
 * Plain words for the rooms of a home that `USE_WORDS` keeps out, because the figure checks read
 * bedrooms and living rooms only by the use their author chose. Here they only ask a question.
 */
const HOME_WORDS: Readonly<Record<string, RoomUse>> = {
  bed: 'bedroom',
  beds: 'bedroom',
  bedroom: 'bedroom',
  bedrooms: 'bedroom',
  lounge: 'living',
  living: 'living',
  dining: 'dining',
  kitchen: 'kitchen',
  bath: 'bathroom',
  bathroom: 'bathroom',
}

/** Uses near enough that a name saying one and a use saying the other is no question. */
const NEAR: ReadonlyArray<readonly [RoomUse, RoomUse]> = [
  ['bathroom', 'toilet'],
  ['utility', 'storage'],
  ['storage', 'parking'],
  ['study', 'office'],
  ['living', 'dining'],
]
const near = (a: RoomUse, b: RoomUse): boolean => a === b || NEAR.some(([x, y]) => (x === a && y === b) || (x === b && y === a))

function wordUse(word: string): RoomUse | null {
  const lower = word.trim().toLowerCase()
  if (lower === '' || /^\d+$/.test(lower)) return null
  if (Object.hasOwn(HOME_WORDS, lower)) return HOME_WORDS[lower]!
  if ((ROOM_USES as readonly string[]).includes(lower)) return lower as RoomUse
  const labelled = roomUseOfLabel(word)
  if (labelled !== null) return labelled
  const folded = foldUseWord(word)
  if ((ROOM_USES as readonly string[]).includes(folded)) return folded as RoomUse
  return Object.hasOwn(USE_WORDS, folded) ? USE_WORDS[folded]! : null
}

/**
 * The uses a room's name says, of a home's: the whole name, each word and each two words together
 * ("Bedroom 2" bedroom, "Kitchen / dining" kitchen and dining, "Sala de estar" living). Empty when
 * the name says none: "Hall", "Room 3".
 */
export function usesInName(name: string): RoomUse[] {
  const words = name.split(/[^\p{L}\p{N}-]+/u).filter((w) => w !== '')
  const pieces = words.flatMap((w) => (w.includes('-') ? w.split('-').filter((p) => p !== '') : []))
  const candidates = [name, ...words, ...pieces, ...words.slice(1).map((w, i) => `${words[i]} ${w}`), ...words.slice(2).map((w, i) => `${words[i]} ${words[i + 1]} ${w}`)]
  const out: RoomUse[] = []
  for (const candidate of candidates) {
    const use = wordUse(candidate)
    if (use !== null && HOME_NAME_USES.includes(use) && !out.includes(use)) out.push(use)
  }
  return out
}

const indoor = (room: SurveyRoom | undefined): boolean => room !== undefined && room.facts.outdoor === undefined && room.facts.void !== true && room.facts.zoneOf === undefined

/** The plan's homes: its flats, or the whole plan when it says it is a home; none otherwise. */
export function planHomes(survey: Survey): Home[] {
  const flats = planFlats(survey.plan)
  if (flats.length > 0) {
    // ARE-85: a flat holding a room that asks what the building is waits for the answer.
    const asking = new Set(roomsNamedAsNoHome(survey.plan).map((room) => room.id))
    return flats.filter((flat) => !flat.rooms.some((r) => asking.has(r.id))).map((flat) => ({ id: flat.id, name: flat.name, rooms: flat.rooms.map((r) => r.id).filter((id) => indoor(survey.byId.get(id))) })).filter((home) => home.rooms.length > 0)
  }
  if (buildingKind(survey.plan) !== 'home') return []
  const rooms = survey.rooms.filter(indoor).map((r) => r.facts.id)
  return rooms.length === 0 ? [] : [{ id: null, name: null, rooms }]
}

/** Whether a room of the home is used as `use`, or its name says so. */
function hasUse(survey: Survey, home: Home, use: RoomUse): boolean {
  return home.rooms.some((id) => {
    const room = survey.byId.get(id)
    return room !== undefined && (room.facts.use === use || usesInName(room.facts.name).includes(use))
  })
}

/** Whether a way leads out of the home: to the outside, or to a room that is not the home's. */
function hasWayIn(survey: Survey, home: Home, ways: (floor: string) => ReadonlyMap<string, ReadonlyArray<{ readonly room: string }>>): boolean {
  const own = new Set(home.rooms)
  return home.rooms.some((id) => {
    const room = survey.byId.get(id)
    if (room === undefined) return false
    return (ways(room.facts.floor).get(id) ?? []).some((w) => w.room === OUTSIDE || !own.has(w.room))
  })
}

type Ways = (floor: string) => ReadonlyMap<string, ReadonlyArray<{ readonly room: string }>>

/** Each floor's ways (`wayGraph`), worked out once. */
function floorWays(survey: Survey): Ways {
  const graphs = new Map<string, ReadonlyMap<string, ReadonlyArray<{ readonly room: string }>>>()
  return (floor) => {
    let found = graphs.get(floor)
    if (found === undefined) {
      found = wayGraph(survey, floor).next
      graphs.set(floor, found)
    }
    return found
  }
}

/** What a home lacks of a bathroom, a kitchen and a way in. */
export function homeLacks(survey: Survey, home: Home, ways: Ways = floorWays(survey)): UsualRoom[] {
  return USUAL_ROOMS.filter((usual) => (usual === 'entrance' ? !hasWayIn(survey, home, ways) : !hasUse(survey, home, usual)))
}

/** ARE-84: the rooms of a home kept to someone, a way in through which is asked about. */
const PRIVATE_USES: readonly RoomUse[] = ['bedroom', 'bathroom', 'toilet']
/** ARE-84: the rooms usually reached through a bedroom, an en-suite or a wardrobe, never asked about. */
const INNER_USES: readonly RoomUse[] = ['bathroom', 'toilet', 'storage']

/** A room's uses: the one stated, else those its name says. */
const usesOf = (room: SurveyRoom): readonly RoomUse[] => (room.facts.use !== undefined ? [room.facts.use] : usesInName(room.facts.name))
const privateUse = (room: SurveyRoom): RoomUse | null => usesOf(room).find((use) => PRIVATE_USES.includes(use)) ?? null

/**
 * The rooms of `rooms` reached from `from` by the ways between them, each with the number of
 * steps to it, never through `without`.
 */
function reached(rooms: ReadonlySet<string>, from: readonly string[], next: ReadonlyMap<string, ReadonlyArray<{ readonly room: string }>>, without: string | null): Map<string, number> {
  const steps = new Map<string, number>()
  let wave = from.filter((id) => id !== without)
  for (const id of wave) steps.set(id, 0)
  for (let step = 1; wave.length > 0; step++) {
    const after: string[] = []
    for (const id of wave) {
      for (const way of next.get(id) ?? []) {
        if (!rooms.has(way.room) || way.room === without || steps.has(way.room)) continue
        steps.set(way.room, step)
        after.push(way.room)
      }
    }
    wave = after
  }
  return steps
}

/** A home's way into a room, or into the whole home (`room` null), that passes through its bedrooms, bathrooms or toilets. */
export interface ThroughWay {
  readonly room: string | null
  /** Nearest the way in first. */
  readonly through: readonly string[]
}

/**
 * ARE-84: where every way into the home leads into a bedroom, a bathroom or a toilet (while it has
 * another room to be entered by), and each room of it every way to which, from the home's ways in,
 * passes through one. The home's ways in on a floor are its rooms with a way to the outside or to
 * a room not the home's, and its stairs, so an upper floor is read from its stair. A room of no
 * known use, and an en-suite, a toilet or a store, which a bedroom usually leads to, are not asked
 * about. The rooms the home's own way passes are not named again for its rooms.
 */
export function homeThroughWays(survey: Survey, home: Home, ways: Ways = floorWays(survey)): ThroughWay[] {
  const own = new Set(home.rooms)
  const rooms = home.rooms.map((id) => survey.byId.get(id)).filter((room): room is SurveyRoom => room !== undefined)
  const leadsOut = (room: SurveyRoom): boolean => (ways(room.facts.floor).get(room.facts.id) ?? []).some((w) => w.room === OUTSIDE || !own.has(w.room))
  const out: ThroughWay[] = []
  const entries = rooms.filter(leadsOut)
  const homeWay = entries.length > 0 && entries.every((room) => privateUse(room) !== null) && rooms.some((room) => privateUse(room) === null)
  const named = new Set(homeWay ? entries.map((room) => room.facts.id) : [])
  if (homeWay) out.push({ room: null, through: entries.map((room) => room.facts.id) })
  for (const floor of [...new Set(rooms.map((room) => room.facts.floor))]) {
    const onFloor = rooms.filter((room) => room.facts.floor === floor)
    const ids = new Set(onFloor.map((room) => room.facts.id))
    const next = ways(floor)
    const from = onFloor.filter((room) => leadsOut(room) || room.facts.use === 'stair').map((room) => room.facts.id)
    const all = reached(ids, from, next, null)
    const passed = new Map<string, string[]>()
    for (const by of onFloor) {
      if (privateUse(by) === null || named.has(by.facts.id)) continue
      const without = reached(ids, from, next, by.facts.id)
      for (const id of all.keys()) {
        if (id === by.facts.id || without.has(id)) continue
        passed.set(id, [...(passed.get(id) ?? []), by.facts.id])
      }
    }
    for (const room of onFloor) {
      const through = passed.get(room.facts.id)
      const uses = usesOf(room)
      if (through === undefined || uses.length === 0 || uses.every((use) => INNER_USES.includes(use))) continue
      out.push({ room: room.facts.id, through: [...through].sort((a, b) => (all.get(a) ?? 0) - (all.get(b) ?? 0)) })
    }
  }
  return out
}

const q = (text: string): string => JSON.stringify(text)
const homeWords = (home: Home): string => (home.name === null ? say('en', 'home.whole') : say('en', 'home.flat', { home: q(home.name) }))
const roomWords = (room: SurveyRoom): string => q(room.facts.name.trim() === '' ? room.facts.id : room.facts.name.trim())

/** ARE-84: a room a way passes through, with its use: `"Bathroom" (bathroom)`. */
const passedWords = (survey: Survey, id: string): string => {
  const room = survey.byId.get(id)
  return room === undefined ? q(id) : `${roomWords(room)} (${privateUse(room) ?? ''})`
}

/** ARE-84: the questions on ways in through a bedroom, a bathroom or a toilet, of one home. */
function throughOf(survey: Survey, home: Home, ways: Ways): HomeQuestion[] {
  const where = homeWords(home)
  return homeThroughWays(survey, home, ways).map((way) => {
    const blank = { kind: 'through', home: home.id, room: way.room, through: way.through, lacks: null, use: null, named: [], drawn: null, limit: null } as const
    if (way.room === null) return { ...blank, text: say('en', 'home.through.home', { home: where, through: way.through.map((id) => passedWords(survey, id)).join(' or ') }) }
    const room = survey.byId.get(way.room)!
    return { ...blank, use: room.facts.use ?? null, text: say('en', 'home.through.room', { room: roomWords(room), home: where, through: way.through.map((id) => passedWords(survey, id)).join(' and ') }) }
  })
}

/** ARE-84: every question on a way in through a bedroom, a bathroom or a toilet, home by home. */
export function throughQuestions(survey: Survey): HomeQuestion[] {
  const ways = floorWays(survey)
  return planHomes(survey).flatMap((home) => throughOf(survey, home, ways))
}

/** Every question about the plan's homes: what each lacks, then its rooms' sizes and names, in plan order, then its ways in through a bedroom or a bathroom (ARE-84). */
export function homeQuestions(survey: Survey): HomeQuestion[] {
  const homes = planHomes(survey)
  if (homes.length === 0) return []
  const nets = new Map<string, number | null>()
  for (const floor of planAreas(survey).floors) for (const room of floor.rooms) if (!nets.has(room.id)) nets.set(room.id, room.net)
  const out: HomeQuestion[] = []
  const blank = { room: null, through: [], lacks: null, use: null, named: [], drawn: null, limit: null } as const
  const ways = floorWays(survey)
  for (const home of homes) {
    const where = homeWords(home)
    for (const lacks of homeLacks(survey, home, ways)) out.push({ ...blank, kind: 'lacks', home: home.id, lacks, text: say('en', `home.lacks.${lacks}`, { home: where }) })
    for (const id of home.rooms) {
      const room = survey.byId.get(id)
      if (room === undefined) continue
      const use = room.facts.use ?? null
      const name = roomWords(room)
      const said = { room: id, use, named: [] as RoomUse[] }
      const living = use !== null && LIVING_USES.includes(use)
      const wet = use !== null && WET_USES.includes(use)
      if (living || wet) {
        const smallest = limit(living ? 'homeRoomSmallest' : 'homeWetRoomSmallest')
        const narrowest = limit(living ? 'homeRoomNarrowest' : 'homeWetRoomNarrowest')
        const net = nets.get(id) ?? null
        const widest = room.polygon.length >= 3 ? measureRoom(room).widestCircle : null
        if (net !== null && net < smallest) {
          out.push({ ...blank, ...said, kind: 'small', home: home.id, drawn: net, limit: smallest, text: say('en', 'home.small', { room: name, home: where, use: use!, drawn: smallMetres(net), limit: String(smallest) }) })
        } else if (widest !== null && widest < narrowest) {
          out.push({ ...blank, ...said, kind: 'narrow', home: home.id, drawn: widest, limit: narrowest, text: say('en', 'home.narrow', { room: name, home: where, use: use!, drawn: smallMetres(widest), limit: String(narrowest) }) })
        }
      }
      const named = usesInName(room.facts.name)
      if (use !== null && named.length > 0 && !named.some((n) => near(n, use))) {
        out.push({ ...blank, ...said, kind: 'name-use', home: home.id, named, text: say('en', 'home.nameUse', { room: name, home: where, named: named.join(' and '), use }) })
      }
    }
    out.push(...throughOf(survey, home, ways))
  }
  return out
}

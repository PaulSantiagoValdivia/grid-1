/**
 * CMD-101: a figure pack, a plain file of figures read in a document, kept beside the plan in
 * `figure-packs/<pack>.json`, for every plan in that folder.
 *
 *   {
 *     "version": "1",
 *     "title": "Access figures for the Example Street project",
 *     "kind": "access",
 *     "document": "Example Access Guide",
 *     "edition": "2025",
 *     "places": ["US"],
 *     "figures": [
 *       { "id": "door", "measure": "door_clear_width", "value": 850, "unit": "mm", "clause": "4.2",
 *         "appliesTo": "Every door on the way in", "readOn": "2026-12-01", "foundBy": "AI research",
 *         "status": "ai-found", "verifiedBy": [] }
 *     ]
 *   }
 *
 * A figure is a number, the measure it is set against and where it was read: the document, its
 * edition and the clause number. Nothing else of the document: `appliesTo` is in the person's own
 * words. A figure an AI found is `ai-found` until a named person checks it against the document
 * and records it in `verifiedBy`; an AI is never that person (`isConfirmed`, `@ongrid/rules`).
 *
 * A pack runs only in the countries it names (`places`, against the plan's `site.country`). A
 * pack whose document holds only where a local authority adopted it names those areas in
 * `adoptedIn`, and runs only where the plan's address names one (`packRuns`).
 *
 * A refusal names the place in the file and the limit, and never repeats the text (MSG-9).
 */
import { BUILDING_TYPES, ROOM_USES, type BuildingType, type RoomUse } from '@ongrid/floorplan/types/floorplan'
import { countryInText, countryOf } from '@ongrid/floorplan/types/places'
import { CONFIRMED_STATUSES, isConfirmed, VERIFICATION_STATUSES, type Verification, type VerificationStatus } from '@ongrid/rules'
import { quoted } from '../fs/projectFiles'
import { NAME_MAX } from '../command/planText'
import { reasonProblem } from '../seen/marks'

/** What a figure may be set against, each by a measure Grid already has. */
export const PACK_MEASURES = {
  door_clear_width: { about: 'opening', bound: 'least', what: 'door clear width', parts: 'doors and doorless openings', part: 'door or doorless opening' },
  entrance_door_clear_width: { about: 'opening', bound: 'least', what: 'entrance door clear width', parts: 'entrance doors', part: 'entrance door' },
  exit_door_clear_width: { about: 'opening', bound: 'least', what: 'exit door clear width', parts: 'doors out of the building', part: 'door out of the building' },
  exit_door_height: { about: 'opening', bound: 'least', what: 'exit door height', parts: 'doors out of the building', part: 'door out of the building' },
  door_step: { about: 'opening', bound: 'most', what: 'step at a door', parts: 'doors and doorless openings', part: 'door or doorless opening' },
  corridor_width: { about: 'room', bound: 'least', what: 'corridor width', parts: 'corridors', part: 'corridor' },
  turning_circle: { about: 'room', bound: 'least', what: 'turning circle', parts: 'rooms', part: 'room' },
  ceiling_height: { about: 'room', bound: 'least', what: 'ceiling height', parts: 'rooms', part: 'room' },
} as const

export type PackMeasure = keyof typeof PACK_MEASURES
export const PACK_MEASURE_NAMES = Object.keys(PACK_MEASURES) as PackMeasure[]

/** The kinds of pack: figures about access, or about small homes, which hold only where adopted. */
export const PACK_KINDS = ['access', 'small-home'] as const
export type PackKind = (typeof PACK_KINDS)[number]

/** The folder beside the plan the packs are kept in. */
export const PACKS_FOLDER = 'figure-packs'
/** The most packs Grid reads from the folder, the most figures a pack may hold, and its largest file. */
export const PACKS_MAX = 20
export const PACK_FIGURES_MAX = 200
export const PACK_FILE_MAX_BYTES = 1024 * 1024
/** The longest words a pack keeps: what a figure applies to, its document's name. */
export const WORDS_MAX = 300
/** The most countries and areas a pack may name. */
export const PLACES_MAX = 50

export interface PackFigure {
  readonly id: string
  readonly measure: PackMeasure
  /** In metres. */
  readonly value: number
  /** As written in the pack: metres or millimetres. */
  readonly written: 'm' | 'mm'
  readonly clause: string
  /** Who and what the figure is about, in the person's own words. */
  readonly appliesTo: string | null
  /** For a measure about rooms: the room uses it is for; every room when empty. */
  readonly uses: readonly RoomUse[]
  readonly readOn: string
  readonly foundBy: string
  readonly status: VerificationStatus
  readonly verifiedBy: readonly Verification[]
}

export interface FigurePack {
  /** The pack's name: its file's name, without `.json`. */
  readonly pack: string
  readonly title: string
  readonly kind: PackKind
  readonly document: string
  readonly edition: string
  readonly publisher: string | null
  /** The countries it runs in, as two-letter codes from Grid's list. Empty only for a sample. */
  readonly places: readonly string[]
  /** The areas that adopted its document, in the person's words; empty when it holds wherever it is for. */
  readonly adoptedIn: readonly string[]
  /** The kinds of building it is for; every kind when empty. */
  readonly buildings: readonly BuildingType[]
  /** Grid's own sample: invented figures, from no document. */
  readonly sample: boolean
  readonly figures: readonly PackFigure[]
}

/** Why a pack was refused. One line, naming the place, never repeating the text. */
export class PackRefused extends Error {
  override readonly name = 'PackRefused'
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const KEY = /^[A-Za-z0-9._-]{1,64}$/
const DAY = /^\d{4}-\d{2}-\d{2}$/
/** An AI is never the one who checked a figure (AGENTS.md). Written in capitals, as `isConfirmed` reads it, so a person called Ai is not taken for one. */
const AI = /\bAI\b|\bLLM\b|GPT/

function listOf(names: readonly string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

function onlyKeys(value: Record<string, unknown>, keys: readonly string[], where: string): void {
  const unknown = Object.keys(value).filter((key) => !keys.includes(key))
  if (unknown.length === 0) return
  const named = unknown.length === 1 && KEY.test(unknown[0]!) ? ` (${quoted(unknown[0]!)})` : ''
  throw new PackRefused(`${where} holds a field Grid does not know${named}: it may hold only ${listOf(keys)}`)
}

function words(value: unknown, where: string, max: number): string {
  if (typeof value !== 'string') throw new PackRefused(`${where} must be text`)
  const problem = reasonProblem(value, max)
  if (problem !== null) throw new PackRefused(`${where} ${problem}`)
  return value.trim()
}

const optionalWords = (value: unknown, where: string, max: number): string | null => (value === undefined || value === null ? null : words(value, where, max))

function day(value: unknown, where: string): string {
  if (typeof value !== 'string' || !DAY.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) throw new PackRefused(`${where} must be a day written YYYY-MM-DD`)
  return value
}

function list(value: unknown, where: string, max: number, empty: boolean): unknown[] {
  if (value === undefined || value === null) {
    if (empty) return []
    throw new PackRefused(`${where} is missing`)
  }
  if (!Array.isArray(value)) throw new PackRefused(`${where} must be a list`)
  if (!empty && value.length === 0) throw new PackRefused(`${where} holds none: give at least one`)
  if (value.length > max) throw new PackRefused(`${where} holds ${value.length.toLocaleString('en-US')} items; it may hold at most ${max}`)
  return value
}

function known<T extends string>(value: unknown, where: string, names: readonly T[], what: string): T {
  if (names.includes(value as T)) return value as T
  const named = typeof value === 'string' && KEY.test(value) ? ` ${quoted(value)}` : ''
  throw new PackRefused(`${where} names ${what} Grid does not know${named}. The ones it knows: ${listOf([...names])}`)
}

function checks(raw: unknown, where: string): Verification[] {
  return list(raw, where, 10, true).map((item, i) => {
    const at = `${where}[${i}]`
    if (!isObject(item)) throw new PackRefused(`${at} must be an object with by and on: the person who checked the figure against the document, and the day`)
    onlyKeys(item, ['by', 'on'], at)
    const by = words(item['by'], `${at}.by`, NAME_MAX)
    if (AI.test(by)) throw new PackRefused(`${at}.by names an AI: only a named person who checked the figure against the document confirms it, never an AI`)
    return { by, on: day(item['on'], `${at}.on`) }
  })
}

function figure(raw: unknown, where: string, sample: boolean, ids: Set<string>): PackFigure {
  if (!isObject(raw)) throw new PackRefused(`${where} must be an object with id, measure, value, unit, clause, readOn, foundBy, status and verifiedBy`)
  onlyKeys(raw, ['id', 'measure', 'value', 'unit', 'clause', 'appliesTo', 'uses', 'readOn', 'foundBy', 'status', 'verifiedBy'], where)
  const idRaw = raw['id']
  if (typeof idRaw !== 'string' || !KEY.test(idRaw)) throw new PackRefused(`${where}.id must be a short name of letters, digits, dots, dashes or underscores, at most 64`)
  if (ids.has(idRaw)) throw new PackRefused(`${where}.id is the id of another figure in the pack: each needs its own`)
  ids.add(idRaw)
  const measure = known(raw['measure'], `${where}.measure`, PACK_MEASURE_NAMES, 'a measure')
  const unit = raw['unit']
  if (unit !== 'm' && unit !== 'mm') throw new PackRefused(`${where}.unit must be m or mm: every measure here is a length`)
  const value = raw['value']
  const max = unit === 'mm' ? 100_000 : 100
  // A step may be none: a door with no step at all.
  const least = PACK_MEASURES[measure].bound === 'most' ? 0 : Number.MIN_VALUE
  if (typeof value !== 'number' || !Number.isFinite(value) || value < least || value > max) {
    throw new PackRefused(`${where}.value must be a number of ${unit === 'mm' ? 'millimetres' : 'metres'} ${least === 0 ? 'from 0' : 'above 0'} and at most ${max.toLocaleString('en-US')}`)
  }
  const usesRaw = raw['uses']
  if (usesRaw !== undefined && PACK_MEASURES[measure].about !== 'room') throw new PackRefused(`${where}.uses is for a measure about rooms: ${measure} is about doors`)
  const uses = list(usesRaw, `${where}.uses`, ROOM_USES.length, true).map((use, i) => known(use, `${where}.uses[${i}]`, ROOM_USES, 'a room use'))
  const status = known(raw['status'], `${where}.status`, VERIFICATION_STATUSES, 'a status')
  const verifiedBy = checks(raw['verifiedBy'], `${where}.verifiedBy`)
  if (sample && verifiedBy.length > 0) throw new PackRefused(`${where}.verifiedBy holds a check, but the pack is a sample: its figures are invented, so there is no document to check them against`)
  if (CONFIRMED_STATUSES.includes(status)) {
    if (!isConfirmed({ status, verifiedBy })) throw new PackRefused(`${where}.status is ${status}, but verifiedBy names nobody: a figure is checked only once a named person has checked it against the document and is listed there`)
    const people = new Set(verifiedBy.map((v) => v.by.toLowerCase()))
    if (status === 'checked-twice' && people.size < 2) throw new PackRefused(`${where}.status is checked-twice, but verifiedBy names one person: a second, different person makes it checked-twice`)
  } else if (status !== 'disputed' && verifiedBy.length > 0) {
    throw new PackRefused(`${where}.status is ${status}, but verifiedBy names a check: write checked-once (or checked-twice) once a named person has checked it, or take the check out`)
  }
  return {
    id: idRaw,
    measure,
    value: unit === 'mm' ? value / 1000 : value,
    written: unit,
    clause: words(raw['clause'], `${where}.clause`, 60),
    appliesTo: optionalWords(raw['appliesTo'], `${where}.appliesTo`, WORDS_MAX),
    uses,
    readOn: day(raw['readOn'], `${where}.readOn`),
    foundBy: words(raw['foundBy'], `${where}.foundBy`, NAME_MAX),
    status,
    verifiedBy,
  }
}

/** A pack, checked. `name` is its file's name, without `.json`. Refused with the first place that is wrong. */
export function parsePack(raw: unknown, name: string): FigurePack {
  if (!isObject(raw)) throw new PackRefused('it must be a JSON object with version, title, kind, document, edition, places and figures')
  onlyKeys(raw, ['version', 'title', 'kind', 'document', 'edition', 'publisher', 'places', 'adoptedIn', 'buildings', 'sample', 'figures'], 'the pack')
  if (raw['version'] !== '1') throw new PackRefused('version must be "1"')
  const sampleRaw = raw['sample']
  if (sampleRaw !== undefined && typeof sampleRaw !== 'boolean') throw new PackRefused('sample must be true or false')
  const sample = sampleRaw === true
  const kind = known(raw['kind'], 'kind', PACK_KINDS, 'a kind of pack')
  const places = list(raw['places'], 'places', PLACES_MAX, sample).map((place, i) => {
    const country = typeof place === 'string' ? countryOf(place) : null
    if (country === null) throw new PackRefused(`places[${i}] names no place Grid knows: write a country's name or its two- or three-letter code (ISO 3166-1), such as US or Spain`)
    return country.code
  })
  const adoptedIn = list(raw['adoptedIn'], 'adoptedIn', PLACES_MAX, true).map((area, i) => words(area, `adoptedIn[${i}]`, NAME_MAX))
  if (kind === 'small-home' && adoptedIn.length === 0) throw new PackRefused('adoptedIn is missing: a small-home pack holds only where its document was adopted, so name the areas that adopted it')
  const buildings = list(raw['buildings'], 'buildings', BUILDING_TYPES.length, true).map((b, i) => known(b, `buildings[${i}]`, BUILDING_TYPES, 'a kind of building'))
  const ids = new Set<string>()
  const figures = list(raw['figures'], 'figures', PACK_FIGURES_MAX, false).map((item, i) => figure(item, `figures[${i}]`, sample, ids))
  return {
    pack: name,
    title: words(raw['title'], 'title', NAME_MAX),
    kind,
    document: words(raw['document'], 'document', NAME_MAX),
    edition: words(raw['edition'], 'edition', 60),
    publisher: optionalWords(raw['publisher'], 'publisher', NAME_MAX),
    places: [...new Set(places)],
    adoptedIn,
    buildings,
    sample,
    figures,
  }
}

// ---------------------------------------------------------------------------------------------
// What a figure is called, by its status

/** Where a figure was read: "Example Access Guide 2025, clause 4.2". */
export function citationOf(pack: Pick<FigurePack, 'document' | 'edition'>, figure: Pick<PackFigure, 'clause'>): string {
  return `${pack.document} ${pack.edition}, clause ${figure.clause}`
}

/** Whether a named person has checked the figure against its document. */
export const isChecked = (figure: Pick<PackFigure, 'status' | 'verifiedBy'>): boolean => isConfirmed(figure)

/**
 * How a figure is named wherever it is set against the plan: an invented sample, a figure not yet
 * checked, one checked by the people named, or a disputed one, which is never set against it.
 */
export function figureLabel(pack: FigurePack, figure: PackFigure): string {
  if (pack.sample) return `an invented sample figure (${quoted(pack.pack)}, clause ${figure.clause}), from no document and never to be relied on`
  const from = `a figure from ${citationOf(pack, figure)}`
  if (figure.status === 'disputed') return `${from}, disputed`
  if (isChecked(figure)) return `${from}, checked by ${figure.verifiedBy.map((v) => `${v.by} on ${v.on}`).join(' and ')}`
  return `${from}, not yet checked`
}

// ---------------------------------------------------------------------------------------------
// Where a pack runs

export interface PackPlace {
  readonly country?: string | undefined
  readonly address?: string | undefined
  readonly building?: BuildingType | undefined
}

/** Whether the words of `area` stand as whole words in the address, letter case aside. */
function names(address: string, area: string): boolean {
  const fold = (text: string): string => ` ${text.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
  const wanted = fold(area)
  return wanted.trim() !== '' && fold(address).includes(wanted)
}

/**
 * Whether a pack runs on a plan, and why not: the plan must state a country the pack names (a
 * sample names none and runs anywhere), the address must name an area that adopted it when the
 * pack holds only where adopted, and the plan's kind of building must be one it is for, or none.
 */
export function packRuns(pack: FigurePack, where: PackPlace): { readonly runs: true; readonly area: string | null } | { readonly runs: false; readonly why: string } {
  if (pack.places.length > 0) {
    const country = where.country === undefined || where.country.trim() === '' ? null : countryOf(where.country)
    const named = listOf(pack.places.map(countryInText))
    if (country === null) return { runs: false, why: `the plan states no place (site.country), and the pack is for ${named} only` }
    if (!pack.places.includes(country.code)) return { runs: false, why: `the plan is for ${countryInText(country.code)}, and the pack is for ${named} only` }
  }
  let area: string | null = null
  if (pack.adoptedIn.length > 0) {
    const adopted = listOf(pack.adoptedIn.map(quoted))
    const address = where.address?.trim() ?? ''
    if (address === '') return { runs: false, why: `its document holds only where adopted (${adopted}), and the plan states no address to tell (grid_set_plan address)` }
    area = pack.adoptedIn.find((a) => names(address, a)) ?? null
    if (area === null) return { runs: false, why: `its document holds only where adopted (${adopted}), and the plan's address names none of them` }
  }
  if (pack.buildings.length > 0 && where.building !== undefined && !pack.buildings.includes(where.building)) {
    return { runs: false, why: `the plan is for a building of kind ${where.building}, and the pack is for ${listOf([...pack.buildings])} only` }
  }
  return { runs: true, area }
}

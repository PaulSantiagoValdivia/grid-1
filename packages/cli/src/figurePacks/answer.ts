/**
 * CMD-101: `grid_measure what=figures`, in words and data. Each figure of each pack beside the
 * plan, set against the parts it is about, named by where it was read and how far it has been
 * checked: "a figure from <document edition, clause>, not yet checked" until a named person has
 * checked it against the document. No line says a part or the plan meets a rule.
 *
 * Pure: the packs as set against the plan in, lines and data out.
 */
import { countryInText } from '@ongrid/floorplan/types/places'
import type { Survey } from '../quantities/survey'
import { roomCalledById } from '../quantities/survey'
import type { PackProblem } from './read'
import type { FigurePart, PackSet } from './measure'
import { citationOf, figureLabel, PACK_MEASURES } from './pack'
import { SAMPLE_PACK_NAMES } from './samples'

type Length = (metres: number) => string

const q = (text: string): string => JSON.stringify(text)

/** The first line of every answer: numbers, not a finding. */
export const FIGURES_HEAD = 'Figures from packs, set against the plan as numbers, and not a finding about any part or the plan.'

/** Said under every answer. */
export const FIGURES_RULE =
  "A figure pack keeps figures read in a document, each with its edition and clause, in figure-packs/ beside the plan. Each figure is set against the parts it is about by Grid's own measures, as grid_measure what=access gives them, and is called not yet checked until a named person has checked it against the document at its clause and listed themselves and the day in its verifiedBy, with status checked-once; an AI never confirms one. A pack runs only in the countries it names, and one whose document holds only where adopted runs only where the plan's address names an area that adopted it. A disputed figure is never set against the plan."

/** The most parts each figure lists in the text; the data holds every one. */
export const SHORT_LINES_MAX = 10

export interface FiguresAnswer {
  readonly lines: readonly string[]
  readonly data: Record<string, unknown>
}

function partName(survey: Survey, part: FigurePart): string {
  if (part.kind === 'room') return q(roomCalledById(survey, part.id))
  return `${survey.facts.openings.get(part.id)?.type ?? 'door'} ${q(part.id)}`
}

function listOf(names: readonly string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/**
 * The figures of every pack set against the plan. `sample` is the name of the sample pack asked
 * for, when one was; `folder` the packs folder as the project names it.
 */
export function figuresAnswer(survey: Survey, sets: readonly PackSet[], read: { folder: string; problems: readonly PackProblem[]; leftOut: number }, sample: string | null, L: Length): FiguresAnswer {
  const lines: string[] = [FIGURES_HEAD]
  if (sets.length === 0 && read.problems.length === 0) {
    lines.push(`No figure pack beside the plan: ${read.folder}/ holds none. Keep one there as docs/figure-packs.md shows, or set one of Grid's samples against the plan to see how (name=${SAMPLE_PACK_NAMES.join(' or name=')}): their figures are invented.`)
  }
  let unchecked = 0
  let checked = 0
  let samples = 0
  let disputed = 0
  for (const set of sets) {
    const { pack } = set
    const places = pack.places.length === 0 ? 'no place' : listOf(pack.places.map(countryInText))
    const where = pack.sample ? `Grid's sample, its figures invented, from no document, for ${places}` : `${pack.document} ${pack.edition}${pack.publisher === null ? '' : ` (${pack.publisher})`}, for ${places}`
    const adopted = pack.adoptedIn.length === 0 ? '' : `; its document holds only where adopted (${listOf(pack.adoptedIn.map(q))})`
    if (!set.runs) {
      lines.push(`Pack ${q(pack.pack)}, ${q(pack.title)}: ${where}${adopted}. Not set against the plan: ${set.why}.`)
      continue
    }
    const here = set.area === null ? '' : `, and the plan's address names ${q(set.area)}`
    lines.push(`Pack ${q(pack.pack)}, ${q(pack.title)}: ${where}${adopted}${here}.`)
    for (const f of set.figures) {
      const spec = PACK_MEASURES[f.figure.measure]
      const label = figureLabel(pack, f.figure)
      const figure = `${spec.what} ${spec.bound === 'least' ? 'at least' : 'at most'} ${L(f.figure.value)}`
      if (pack.sample) samples += 1
      else if (f.figure.status === 'disputed') disputed += 1
      else if (f.checked) checked += 1
      else unchecked += 1
      if (!f.applied) {
        lines.push(`  ${figure}, ${label}, so not set against the plan.`)
        continue
      }
      const used = f.figure.uses.length === 0 ? '' : ` used as ${listOf([...f.figure.uses])}`
      const scope = `${f.parts.length === 1 ? spec.part : spec.parts}${used}`
      const short = f.parts.filter((p) => p.short)
      const unmeasured = f.unmeasured.length === 0 ? '' : `; Grid cannot tell the height of ${listOf(f.unmeasured.map((id) => q(roomCalledById(survey, id))))}`
      if (f.parts.length === 0) {
        lines.push(`  ${figure}, ${label}: no ${scope} in the plan to set it against${unmeasured}.`)
        continue
      }
      const words = spec.bound === 'least' ? 'under it' : 'over it'
      const said = short.length === 0 ? `none ${words}` : `${short.length} ${words}: ${short.slice(0, SHORT_LINES_MAX).map((p) => `${partName(survey, p)} ${L(p.measured)}`).join(', ')}${short.length > SHORT_LINES_MAX ? `, and ${short.length - SHORT_LINES_MAX} more, in the data` : ''}`
      lines.push(`  ${figure}, ${label}: ${f.parts.length} ${scope} measured, ${said}${unmeasured}.`)
    }
  }
  for (const problem of read.problems) lines.push(`Figure pack ${q(problem.file)} could not be read, so it is not set against the plan: ${problem.problem}.`)
  if (read.leftOut > 0) lines.push(`${read.leftOut} more pack files in ${read.folder}/ are not read: Grid reads the first by name only.`)
  if (unchecked + checked > 0) {
    lines.push(`${unchecked === 0 ? 'No figure is' : unchecked === 1 ? '1 figure is' : `${unchecked} figures are`} not yet checked and ${checked === 0 ? 'none is' : checked === 1 ? '1 is' : `${checked} are`} checked by a named person. Rely only on a checked one; a consultant checks a figure once, in its pack, for every plan in the folder.`)
  }

  const data = {
    folder: read.folder,
    sample,
    packs: sets.map((set) => ({
      pack: set.pack.pack,
      file: set.pack.sample ? null : `${read.folder}/${set.pack.pack}.json`,
      title: set.pack.title,
      kind: set.pack.kind,
      document: set.pack.document,
      edition: set.pack.edition,
      publisher: set.pack.publisher,
      places: set.pack.places,
      adoptedIn: set.pack.adoptedIn,
      buildings: set.pack.buildings,
      sample: set.pack.sample,
      runs: set.runs,
      why: set.why,
      area: set.area,
      figures: set.figures.map((f) => ({
        id: f.figure.id,
        measure: f.figure.measure,
        bound: PACK_MEASURES[f.figure.measure].bound,
        value: f.figure.value,
        unit: 'm',
        clause: f.figure.clause,
        citation: citationOf(set.pack, f.figure),
        appliesTo: f.figure.appliesTo,
        uses: f.figure.uses,
        status: f.figure.status,
        checked: f.checked,
        verifiedBy: f.figure.verifiedBy,
        label: figureLabel(set.pack, f.figure),
        applied: f.applied,
        measured: f.parts.length,
        short: f.parts.filter((p) => p.short).length,
        parts: f.parts,
        unmeasured: f.unmeasured,
      })),
    })),
    problems: read.problems,
    leftOut: read.leftOut,
    counts: { unchecked, checked, samples, disputed },
  }
  return { lines, data }
}


/**
 * CMD-101: Grid's two sample figure packs, to show what a pack does on a plan and to start one
 * from. Their figures are invented: round numbers Grid chose, read in no document, so they cite
 * none, are never confirmed and never to be relied on. A real pack holds the figures a person or
 * an agent read in a document, with its edition and clauses (`docs/figure-packs.md`).
 *
 * Written as a pack file is, and read through the same parser, so a sample is a pack like any.
 */
import { parsePack, type FigurePack } from './pack'

const READ_ON = '2026-12-01'
const FOUND_BY = "Grid's makers, as invented samples"

const fig = (id: string, measure: string, value: number, clause: string, appliesTo: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id, measure, value, unit: 'm', clause, appliesTo, ...extra, readOn: READ_ON, foundBy: FOUND_BY, status: 'ai-found', verifiedBy: [],
})

/** The sample packs as their files would hold them. */
export const SAMPLE_PACK_FILES: Readonly<Record<string, Record<string, unknown>>> = {
  'sample-access': {
    version: '1',
    title: "Grid's sample access figures, invented",
    kind: 'access',
    document: "Grid's sample pack",
    edition: 'invented',
    sample: true,
    figures: [
      fig('entrance-door', 'entrance_door_clear_width', 0.9, 'S1', 'The way in'),
      fig('door', 'door_clear_width', 0.8, 'S2', 'Every door and doorless opening'),
      fig('corridor', 'corridor_width', 1.2, 'S3', 'Every corridor'),
      fig('turning', 'turning_circle', 1.5, 'S4', 'Rooms used for living, sleeping and washing', { uses: ['living', 'bedroom', 'bathroom'] }),
      fig('step', 'door_step', 0.015, 'S5', 'A step at any door'),
    ],
  },
  'sample-small-home': {
    version: '1',
    title: "Grid's sample small-home figures, invented",
    kind: 'small-home',
    document: "Grid's sample pack",
    edition: 'invented',
    sample: true,
    adoptedIn: ['Sampleton'],
    buildings: ['home'],
    figures: [
      fig('ceiling', 'ceiling_height', 2.1, 'H1', 'Rooms people live and sleep in', { uses: ['living', 'bedroom', 'kitchen'] }),
      fig('exit-width', 'exit_door_clear_width', 0.75, 'H2', 'Each door out of the home'),
      fig('exit-height', 'exit_door_height', 1.95, 'H3', 'Each door out of the home'),
    ],
  },
}

export const SAMPLE_PACK_NAMES = Object.keys(SAMPLE_PACK_FILES)

/** A sample pack by its name, or null. */
export function samplePack(name: string): FigurePack | null {
  const raw = Object.hasOwn(SAMPLE_PACK_FILES, name) ? SAMPLE_PACK_FILES[name] : undefined
  return raw === undefined ? null : parsePack(raw, name)
}

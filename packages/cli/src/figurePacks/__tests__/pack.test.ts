/**
 * CMD-101: a figure pack's file, held to its rules: every figure with its clause, an AI never the
 * one who checked it, a checked status only with a named person, and a sample never confirmed;
 * how a figure is named by its status; and where a pack runs.
 */
import { describe, expect, it } from 'vitest'
import { figureLabel, packRuns, PackRefused, parsePack, type FigurePack } from '../pack'
import { SAMPLE_PACK_FILES, SAMPLE_PACK_NAMES, samplePack } from '../samples'

/** An invented pack: no document of this name exists. */
const pack = (over: Record<string, unknown> = {}, figure: Record<string, unknown> = {}): Record<string, unknown> => ({
  version: '1',
  title: 'Our access figures',
  kind: 'access',
  document: 'Example Access Guide',
  edition: '2025',
  places: ['US'],
  figures: [{ id: 'door', measure: 'door_clear_width', value: 850, unit: 'mm', clause: '4.2', appliesTo: 'Every door', readOn: '2026-12-01', foundBy: 'AI research', status: 'ai-found', verifiedBy: [], ...figure }],
  ...over,
})

const refused = (raw: unknown): string => {
  try {
    parsePack(raw, 'ours')
  } catch (error) {
    expect(error).toBeInstanceOf(PackRefused)
    return (error as Error).message
  }
  throw new Error('the pack was read')
}

describe('a figure pack file', () => {
  it('reads a good pack, its figure in metres', () => {
    const read = parsePack(pack(), 'ours')
    expect(read.pack).toBe('ours')
    expect(read.places).toEqual(['US'])
    expect(read.figures[0]).toMatchObject({ id: 'door', measure: 'door_clear_width', value: 0.85, written: 'mm', clause: '4.2', status: 'ai-found' })
  })

  it('refuses a figure with no clause, naming the place', () => {
    expect(refused(pack({}, { clause: undefined }))).toBe('figures[0].clause must be text')
  })

  it('refuses an AI as the one who checked a figure', () => {
    expect(refused(pack({}, { status: 'checked-once', verifiedBy: [{ by: 'AI research', on: '2026-12-01' }] }))).toContain('names an AI')
  })

  it('refuses a checked status with nobody, and checked-twice by one person', () => {
    expect(refused(pack({}, { status: 'checked-once' }))).toContain('verifiedBy names nobody')
    expect(refused(pack({}, { status: 'checked-twice', verifiedBy: [{ by: 'R. Okafor', on: '2026-12-01' }] }))).toContain('a second, different person')
    expect(refused(pack({}, { status: 'ai-found', verifiedBy: [{ by: 'R. Okafor', on: '2026-12-01' }] }))).toContain('write checked-once')
  })

  it('refuses a confirmed figure in a sample: there is no document to check it against', () => {
    expect(refused(pack({ sample: true }, { status: 'checked-once', verifiedBy: [{ by: 'R. Okafor', on: '2026-12-01' }] }))).toContain('the pack is a sample')
  })

  it('refuses a measure Grid does not know, naming the ones it knows, and an unknown field', () => {
    const said = refused(pack({}, { measure: 'ramp_slope' }))
    expect(said).toContain('figures[0].measure names a measure Grid does not know "ramp_slope"')
    expect(said).toContain('ceiling_height')
    expect(refused(pack({ quote: 'x' }))).toContain('a field Grid does not know ("quote")')
  })

  it('refuses a place Grid does not know without repeating it, and a small-home pack that names no area', () => {
    expect(refused(pack({ places: ['Atlantis-on-Sea'] }))).toBe("places[0] names no place Grid knows: write a country's name or its two- or three-letter code (ISO 3166-1), such as US or Spain")
    expect(refused(pack({ kind: 'small-home' }))).toContain('adoptedIn is missing')
  })

  it('reads Grid\'s samples through the same parser, every figure unchecked', () => {
    expect(SAMPLE_PACK_NAMES).toEqual(['sample-access', 'sample-small-home'])
    for (const name of SAMPLE_PACK_NAMES) {
      const sample = samplePack(name)!
      expect(sample.sample).toBe(true)
      expect(sample.figures.every((f) => f.status === 'ai-found' && f.verifiedBy.length === 0)).toBe(true)
      expect(JSON.stringify(SAMPLE_PACK_FILES[name])).toContain('invented')
    }
    expect(samplePack('sample-other')).toBeNull()
  })
})

describe('a figure named by its status', () => {
  const read = (figure: Record<string, unknown> = {}, over: Record<string, unknown> = {}): [FigurePack, FigurePack['figures'][number]] => {
    const p = parsePack(pack(over, figure), 'ours')
    return [p, p.figures[0]!]
  }

  it('is not yet checked until a named person checks it', () => {
    expect(figureLabel(...read())).toBe('a figure from Example Access Guide 2025, clause 4.2, not yet checked')
    expect(figureLabel(...read({ status: 'human-entered' }))).toBe('a figure from Example Access Guide 2025, clause 4.2, not yet checked')
  })

  it('names who checked it and when', () => {
    expect(figureLabel(...read({ status: 'checked-once', verifiedBy: [{ by: 'R. Okafor', on: '2026-12-02' }] }))).toBe('a figure from Example Access Guide 2025, clause 4.2, checked by R. Okafor on 2026-12-02')
  })

  it('says a disputed one is disputed, and a sample is invented', () => {
    expect(figureLabel(...read({ status: 'disputed' }))).toBe('a figure from Example Access Guide 2025, clause 4.2, disputed')
    const sample = samplePack('sample-access')!
    expect(figureLabel(sample, sample.figures[0]!)).toBe('an invented sample figure ("sample-access", clause S1), from no document and never to be relied on')
  })
})

describe('where a pack runs', () => {
  const us = parsePack(pack(), 'ours')
  const small = parsePack(pack({ kind: 'small-home', adoptedIn: ['Example County'], buildings: ['home'] }), 'small')

  it('runs only in the countries it names, and not where no place is stated', () => {
    expect(packRuns(us, { country: 'usa' })).toEqual({ runs: true, area: null })
    expect(packRuns(us, {})).toEqual({ runs: false, why: 'the plan states no place (site.country), and the pack is for the United States only' })
    expect(packRuns(us, { country: 'ES' })).toEqual({ runs: false, why: 'the plan is for Spain, and the pack is for the United States only' })
  })

  it('runs a pack held only where adopted only where the address names an area that adopted it', () => {
    expect(packRuns(small, { country: 'US' })).toMatchObject({ runs: false, why: expect.stringContaining('the plan states no address') })
    expect(packRuns(small, { country: 'US', address: '1 Harbour Road, Other Town' })).toMatchObject({ runs: false, why: expect.stringContaining('names none of them') })
    expect(packRuns(small, { country: 'US', address: '1 Harbour Road, example county' })).toEqual({ runs: true, area: 'Example County' })
    // A word inside another is not the area.
    expect(packRuns(small, { country: 'US', address: '1 Harbour Road, Example Countyside' })).toMatchObject({ runs: false })
  })

  it('runs only for the kinds of building it is for, or a plan that states none', () => {
    const where = { country: 'US', address: 'Example County' }
    expect(packRuns(small, { ...where, building: 'office' })).toMatchObject({ runs: false, why: expect.stringContaining('the pack is for home only') })
    expect(packRuns(small, where)).toMatchObject({ runs: true })
  })

  it('runs a sample anywhere, but a sample held only where adopted only there', () => {
    expect(packRuns(samplePack('sample-access')!, {})).toEqual({ runs: true, area: null })
    expect(packRuns(samplePack('sample-small-home')!, {})).toMatchObject({ runs: false })
    expect(packRuns(samplePack('sample-small-home')!, { address: '3 Mill Lane, Sampleton' })).toEqual({ runs: true, area: 'Sampleton' })
  })
})

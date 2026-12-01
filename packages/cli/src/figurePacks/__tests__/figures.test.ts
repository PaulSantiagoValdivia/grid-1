/**
 * CMD-101: the figure packs beside a plan, set against it by `grid_measure what=figures`: each
 * figure named by where it was read and how far it is checked, a disputed one never set, a pack
 * only where it runs, and a pack file Grid cannot read named while the others still run.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { approvalWords } from '@ongrid/rules'
import { runGrid } from '../../command/main'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { twoBedFlat } from '../../mcp/__tests__/replay/plans'
import { FIGURES_HEAD, FIGURES_RULE } from '../answer'

interface Figure {
  id: string
  measure: string
  value: number
  status: string
  checked: boolean
  label: string
  applied: boolean
  measured: number
  short: number
  parts: Array<{ kind: string; id: string; measured: number; short: boolean }>
}
interface Pack {
  pack: string
  runs: boolean
  why: string | null
  area: string | null
  sample: boolean
  figures: Figure[]
}
interface Answer {
  packs: Pack[]
  problems: Array<{ file: string; problem: string }>
  counts: { unchecked: number; checked: number; samples: number; disputed: number }
}

/** The two-bed flat, built in the place given. Its entrance is a 0.9 m door, the bathroom's 0.7 m and the hall 1.4 m between its walls. */
const flat = (site?: Record<string, unknown>, building?: string): Record<string, unknown> => ({ ...(twoBedFlat() as Record<string, unknown>), ...(site === undefined ? {} : { site }), ...(building === undefined ? {} : { building }) })

/** An invented document's figures, as an agent found them: none of them is from a real document. */
const ACCESS_PACK = {
  version: '1',
  title: 'Access figures for the Example Street flats',
  kind: 'access',
  document: 'Example Access Guide',
  edition: '2025',
  places: ['US'],
  figures: [
    { id: 'door', measure: 'door_clear_width', value: 800, unit: 'mm', clause: '4.2', appliesTo: 'Every door', readOn: '2026-12-01', foundBy: 'AI research', status: 'ai-found', verifiedBy: [] },
    { id: 'corridor', measure: 'corridor_width', value: 1.2, unit: 'm', clause: '5.1', readOn: '2026-12-01', foundBy: 'AI research', status: 'checked-once', verifiedBy: [{ by: 'R. Okafor', on: '2026-12-02' }] },
    { id: 'entrance', measure: 'entrance_door_clear_width', value: 1.5, unit: 'm', clause: '4.1', readOn: '2026-12-01', foundBy: 'AI research', status: 'disputed', verifiedBy: [] },
  ],
}

const SMALL_HOME_PACK = {
  version: '1',
  title: 'Small-home figures',
  kind: 'small-home',
  document: 'Example Small Homes Appendix',
  edition: '2024',
  places: ['US'],
  adoptedIn: ['Example County'],
  buildings: ['home', 'flats'],
  figures: [
    { id: 'ceiling', measure: 'ceiling_height', value: 2.2, unit: 'm', clause: 'Q1', readOn: '2026-12-01', foundBy: 'AI research', status: 'ai-found', verifiedBy: [] },
    { id: 'exit', measure: 'exit_door_height', value: 2.1, unit: 'm', clause: 'Q2', readOn: '2026-12-01', foundBy: 'AI research', status: 'ai-found', verifiedBy: [] },
  ],
}

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

function withPacks(plan: Record<string, unknown>, packs: Record<string, unknown>): Bench {
  b = bench({ 'plan.json': plan })
  mkdirSync(join(b.folder, 'figure-packs'))
  for (const [name, pack] of Object.entries(packs)) writeFileSync(join(b.folder, 'figure-packs', name), typeof pack === 'string' ? pack : JSON.stringify(pack))
  return b
}

async function figures(args: Record<string, unknown> = {}): Promise<{ text: string; data: Answer }> {
  const reply = await b!.call('grid_measure', { plan: 'plan.json', what: 'figures', ...args })
  expect(reply.isError, reply.text).toBe(false)
  const text = reply.text
  expect(text).toContain(FIGURES_HEAD)
  expect(approvalWords(text)).toEqual([])
  return { text, data: (reply.data as { answer: Answer }).answer }
}

describe('figure packs set against the plan (grid_measure what=figures)', () => {
  it('says a found figure is not yet checked, names who checked a confirmed one, and never sets a disputed one', async () => {
    withPacks(flat({ country: 'US' }), { 'access.json': ACCESS_PACK })
    const { text, data } = await figures()
    const pack = data.packs[0]!
    expect(pack).toMatchObject({ pack: 'access', runs: true, sample: false })
    const [door, corridor, entrance] = pack.figures
    // The bathroom's 0.7 m door is under the found 0.8 m figure.
    expect(door).toMatchObject({ status: 'ai-found', checked: false, label: 'a figure from Example Access Guide 2025, clause 4.2, not yet checked', applied: true })
    expect(door!.parts.filter((p) => p.short).map((p) => p.id)).toContain('door-bath')
    expect(text).toContain('door clear width at least 0.80 m, a figure from Example Access Guide 2025, clause 4.2, not yet checked:')
    expect(text).toMatch(/door "door-bath" 0\.\d\d m/)
    // The hall is 1.4 m between its walls: not under the checked 1.2 m.
    expect(corridor).toMatchObject({ checked: true, label: 'a figure from Example Access Guide 2025, clause 5.1, checked by R. Okafor on 2026-12-02', short: 0 })
    expect(corridor!.parts.map((p) => p.id)).toEqual(['hall'])
    expect(text).toContain('1 corridor measured, none under it')
    expect(entrance).toMatchObject({ status: 'disputed', applied: false, parts: [] })
    expect(text).toContain('a figure from Example Access Guide 2025, clause 4.1, disputed, so not set against the plan.')
    expect(data.counts).toEqual({ unchecked: 1, checked: 1, samples: 0, disputed: 1 })
    expect(text).toContain('1 figure is not yet checked and 1 is checked by a named person.')
  })

  it('sets no pack against a plan that states no place, or another country, and says why', async () => {
    withPacks(flat(), { 'access.json': ACCESS_PACK })
    const none = await figures()
    expect(none.data.packs[0]).toMatchObject({ runs: false, figures: [] })
    expect(none.text).toContain('Not set against the plan: the plan states no place (site.country), and the pack is for the United States only.')
    b!.write('plan.json', flat({ country: 'Spain' }))
    expect((await figures()).text).toContain('the plan is for Spain, and the pack is for the United States only')
  })

  it('runs a small-home pack only where adopted, and says the area', async () => {
    withPacks(flat({ country: 'US', address: '12 Harbour Road, Other Town' }), { 'small-home.json': SMALL_HOME_PACK })
    const elsewhere = await figures()
    expect(elsewhere.data.packs[0]).toMatchObject({ runs: false })
    expect(elsewhere.text).toContain('its document holds only where adopted ("Example County")')
    expect(elsewhere.text).toContain("the plan's address names none of them")
    b!.write('plan.json', flat({ country: 'US', address: '12 Harbour Road, Example County' }))
    const here = await figures()
    const pack = here.data.packs[0]!
    expect(pack).toMatchObject({ runs: true, area: 'Example County' })
    expect(here.text).toContain('and the plan\'s address names "Example County".')
    const [ceiling, exit] = pack.figures
    expect(ceiling!.measured).toBeGreaterThan(0)
    expect(exit!.parts.map((p) => p.id)).toEqual(['door-entrance'])
    expect(here.text).toContain('exit door height at least 2.10 m, a figure from Example Small Homes Appendix 2024, clause Q2, not yet checked')
    // An office is not what the pack is for.
    b!.write('plan.json', flat({ country: 'US', address: 'Example County' }, 'office'))
    expect((await figures()).text).toContain('the plan is for a building of kind office, and the pack is for home and flats only')
  })

  it('names a pack file it cannot read, and still sets the others against the plan', async () => {
    withPacks(flat({ country: 'US' }), {
      'access.json': ACCESS_PACK,
      'broken.json': '{ not json',
      'by-ai.json': { ...ACCESS_PACK, figures: [{ ...ACCESS_PACK.figures[0], status: 'checked-once', verifiedBy: [{ by: 'AI research', on: '2026-12-01' }] }] },
    })
    const { text, data } = await figures()
    expect(data.packs.map((p) => p.pack)).toEqual(['access'])
    expect(data.problems).toEqual([
      { file: 'figure-packs/broken.json', problem: 'it is not JSON' },
      { file: 'figure-packs/by-ai.json', problem: expect.stringContaining('figures[0].verifiedBy[0].by names an AI') },
    ])
    expect(text).toContain('Figure pack "figure-packs/broken.json" could not be read, so it is not set against the plan: it is not JSON.')
  })

  it('with no pack beside the plan, says how to keep one and names the samples', async () => {
    b = bench({ 'plan.json': flat({ country: 'US' }) })
    const { text, data } = await figures()
    expect(data.packs).toEqual([])
    expect(text).toContain('No figure pack beside the plan: figure-packs/ holds none.')
    expect(text).toContain('name=sample-access or name=sample-small-home')
  })

  it('sets a sample against the plan as invented figures, never as a document\'s', async () => {
    b = bench({ 'plan.json': flat() })
    const { text, data } = await figures({ name: 'sample-access' })
    expect(data.packs[0]).toMatchObject({ pack: 'sample-access', sample: true, runs: true })
    expect(data.counts).toMatchObject({ samples: 5, unchecked: 0, checked: 0 })
    expect(text).toContain("Grid's sample, its figures invented, from no document")
    expect(text).toContain('an invented sample figure ("sample-access", clause S2), from no document and never to be relied on')
    expect(text.replace(FIGURES_RULE, '')).not.toContain('not yet checked')
    const refused = await b.call('grid_measure', { plan: 'plan.json', what: 'figures', name: 'sample-other' })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('what=figures takes name sample-access or sample-small-home')
  })

  it('writes nothing: the plan and the packs are as they were', async () => {
    withPacks(flat({ country: 'US' }), { 'access.json': ACCESS_PACK })
    const before = [readFileSync(join(b!.folder, 'plan.json'), 'utf8'), readFileSync(join(b!.folder, 'figure-packs', 'access.json'), 'utf8')]
    await figures()
    expect([readFileSync(join(b!.folder, 'plan.json'), 'utf8'), readFileSync(join(b!.folder, 'figure-packs', 'access.json'), 'utf8')]).toEqual(before)
  })

  it('answers grid measure figures on the command line as the tool does', async () => {
    withPacks(flat({ country: 'US' }), { 'access.json': ACCESS_PACK })
    let out = ''
    const code = await runGrid(['measure', 'figures', 'plan.json'], { stdout: (data) => { out += String(data) }, stderr: () => {}, stdoutIsTerminal: false, cwd: b!.folder })
    expect(code).toBe(0)
    expect(out).toContain('a figure from Example Access Guide 2025, clause 4.2, not yet checked')
  })
})

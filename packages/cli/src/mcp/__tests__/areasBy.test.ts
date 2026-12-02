/** ARE-120: grid_areas by kind of building or by zone, with the shared core and plant apart. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'
import { mixedTower } from '../../quantities/__tests__/areasByPlan'

let b: Bench
beforeAll(() => {
  b = bench({ 'tower.json': mixedTower(), 'zoned.json': mixedTower({ zones: true }) })
})
afterAll(() => b.close())

async function ok(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_areas', args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

type Figures = { net: number; grossInternal: number | null; grossExternal: number | null }
type Grouped = { by: string; groups: (Figures & { group: string | null; byUse: Record<string, number>; withCore: Figures; coreShare: Figures })[]; core: Figures & { uses: string[] }; rule: string }

describe('ARE-120: grid_areas by', () => {
  it('gives each kind of building its net by use and its gross, the core apart, and the rule', async () => {
    const reply = await ok({ plan: 'tower.json', by: 'kind', gross: 'both' })
    const data = reply.data as { grouped: Grouped; net: number; grossInternal: number }
    expect(data.grouped.by).toBe('kind')
    expect(data.grouped.groups.map((g) => g.group)).toEqual(['shop', 'hotel', 'flats'])
    expect(data.grouped.core.uses).toEqual(['stair', 'lift', 'plant'])
    const withCore = data.grouped.groups.reduce((sum, g) => sum + g.withCore.grossInternal!, 0)
    expect(withCore).toBeCloseTo(data.grossInternal, 6)
    expect(reply.text).toContain('By kind of building, each floor as it states its kind, else as the plan does:')
    expect(reply.text).toMatch(/ {2}hotel \(1 floor\): net [\d.]+ m² \(bedroom [\d.]+ m², corridor [\d.]+ m²\), gross internal [\d.]+ m², gross external [\d.]+ m²; with its share of the core, net [\d.]+ m², gross internal [\d.]+ m², gross external [\d.]+ m²\./)
    expect(reply.text).toMatch(/ {2}Shared core and plant \(3 floors\): net [\d.]+ m² \(lift [\d.]+ m², stair [\d.]+ m², plant [\d.]+ m²\)/)
    expect(reply.text).toContain('The rooms used as stair, lift, plant are the shared core and plant')
    expect(data.grouped.rule).toContain('by each one\'s net over the floors measured')
  })

  it('groups by each room\'s zone fact, quoted, else its floor\'s', async () => {
    const reply = await ok({ plan: 'zoned.json', by: 'zone' })
    const data = reply.data as { grouped: Grouped }
    expect(data.grouped.groups.map((g) => g.group)).toEqual(['Retail', null, 'Hotel', 'Residences'])
    expect(reply.text).toMatch(/ {2}"Hotel" \(1 floor\): net/)
    expect(reply.text).toMatch(/ {2}no zone stated \(2 floors\): net [\d.]+ m² \(corridor/)
  })

  it('gives no grouping when by is left out, and refuses a grouping it does not know', async () => {
    const reply = await ok({ plan: 'tower.json' })
    expect((reply.data as { grouped?: unknown }).grouped).toBeUndefined()
    expect(reply.text).not.toContain('Shared core and plant')
    const refused = await b.call('grid_areas', { plan: 'tower.json', by: 'wing' })
    expect(refused.isError).toBe(true)
  })

  it('answers in the call\'s language', async () => {
    const reply = await ok({ plan: 'tower.json', by: 'kind', language: 'es' })
    expect(reply.text).toContain('Por tipo de edificio')
    expect(reply.text).toContain('Núcleo e instalaciones comunes')
  })
})

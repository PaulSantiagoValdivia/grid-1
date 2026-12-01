/**
 * ARE-91: the site's named datums through `grid_set_datums`: datums read in the person's own
 * reference, a floor and a building's pad set against one, the ground floor moving the datums
 * under it, every floor said against them in the plan's units, and grid_check's note on a floor
 * below the person's flood level.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const ROOMS = [
  'walls outside 0.3 inside 0.1',
  'floor b "Car park" level -1',
  'room park "Parking" parking 12 x 10 at 0,0',
  'floor g "Lobby" level 0',
  'room lobby "Lobby" reception 12 x 10 at 0,0',
  'floor f1 "First" level 1',
  'room flat "Flat" living 12 x 10 at 0,0',
].join('\n')

let b: Bench
const site = (file: string): Record<string, unknown> => (JSON.parse(readFileSync(join(b.folder, file), 'utf8')) as { site: Record<string, unknown> }).site
const planOf = (file: string): Record<string, unknown> => JSON.parse(readFileSync(join(b.folder, file), 'utf8')) as Record<string, unknown>
async function call(args: Record<string, unknown>, error = false): Promise<Reply> {
  const reply = await b.call('grid_set_datums', args)
  expect(reply.isError, reply.text).toBe(error)
  return reply
}

beforeAll(async () => {
  b = bench({})
  const reply = await b.call('grid_write_rooms', { plan: 'tower.json', rooms: ROOMS })
  expect(reply.isError, reply.text).toBe(false)
})
afterAll(() => b.close())

describe('grid_set_datums', () => {
  it('reads the datums in the person\'s reference and says every floor against them', async () => {
    const reply = await call({ plan: 'tower.json', reference: 'NAVD88', zero: 3, datums: ['crown 1.2 Crown of Collins Ave', 'flood 2.4 Base flood elevation'], out: 'a.json' })
    expect(site('a.json')['datumReference']).toEqual({ name: 'NAVD88', zero: 3 })
    expect(site('a.json')['datums']).toEqual([
      { id: 'street-crown', kind: 'street-crown', level: -1.8, name: 'Crown of Collins Ave' },
      { id: 'flood', kind: 'flood', level: -0.6, name: 'Base flood elevation' },
    ])
    expect(reply.text).toContain('Their levels were read in "NAVD88", where the ground floor\'s finished floor is +3.000 m.')
    expect(reply.text).toContain('"Base flood elevation" (flood level): −0.600 m, +2.400 m "NAVD88"')
    expect(reply.text).toMatch(/"Lobby": ±0\.000 m, \+3\.000 m "NAVD88"; 1\.80 m above "Crown of Collins Ave"; 0\.60 m above "Base flood elevation"/)
    expect(reply.text).toMatch(/"Car park" is \d\.\d\d m below your "Base flood elevation"/)
    const data = reply.data as { datums: { flood: string; belowFlood: { floor: string }[] } }
    expect(data.datums.flood).toBe('flood')
    expect(data.datums.belowFlood.map((f) => f.floor)).toEqual(['b'])
  })

  it('notes in grid_check the floor below the flood level, and none above it', async () => {
    const reply = await b.call('grid_check', { plan: 'a.json', full: true })
    expect(reply.text).toContain('finishes below your own flood level')
    const lines = (reply.data as { lines: { code: string; thing: { id: string } }[] }).lines.filter((l) => l.code === 'floor/below-flood-level')
    expect(lines.map((l) => l.thing.id)).toEqual(['b'])
  })

  it('keeps the ground floor at the plan\'s 0 and moves the datums under it, and sets another floor\'s elevation', async () => {
    const reply = await call({ plan: 'a.json', floors: ['g 1ft above flood', 'f1 3.2548 above flood'], out: 'b.json' })
    const datums = site('b.json')['datums'] as { level: number }[]
    expect(datums.map((d) => d.level)).toEqual([-1.5048, -0.3048])
    expect(site('b.json')['datumReference']).toEqual({ name: 'NAVD88', zero: 2.7048 })
    expect(reply.text).toContain('the datums moved under it by +0.30 m')
    expect((planOf('b.json')['floors'] as { id: string; elevation?: number }[]).find((f) => f.id === 'f1')!.elevation).toBe(2.95)
  })

  it('sets a building\'s pad against a datum', async () => {
    const built = await b.call('grid_set_building', { plan: 'a.json', id: 'tower', name: 'Tower', floors: ['b', 'g', 'f1'], out: 'built.json' })
    expect(built.isError, built.text).toBe(false)
    const reply = await call({ plan: 'built.json', pads: ['tower 0.3 above crown'], out: 'padded.json' })
    expect((planOf('padded.json')['buildings'] as { pad?: number }[])[0]!.pad).toBe(-1.5)
    expect(reply.text).toContain('"Tower"\'s pad set 0.30 m above "Crown of Collins Ave": −1.500 m')
  })

  it('says the levels in feet on a plan shown in feet', async () => {
    const shown = await b.call('grid_set_plan', { plan: 'a.json', units: 'ft-in', out: 'feet.json' })
    expect(shown.isError, shown.text).toBe(false)
    const reply = await b.call('grid_measure', { plan: 'feet.json', what: 'site' })
    expect(reply.text).toMatch(/"Base flood elevation" \(flood level\): −2'-0"/)
    expect(reply.text).not.toMatch(/Base flood elevation[^\n]*\d m/)
  })

  it('refuses an unknown datum, a reference with no zero and nothing to change, writing nothing', async () => {
    expect((await call({ plan: 'a.json', floors: ['g at lake'] }, true)).text).toContain('No datum is called "lake"')
    expect((await call({ plan: 'tower.json', reference: 'NAVD88' }, true)).text).toContain('Give zero with reference')
    expect((await call({ plan: 'tower.json' }, true)).text).toContain('the call changes nothing')
    expect((await call({ plan: 'tower.json', datums: ['moat 2'] }, true)).text).toContain('datums takes each written')
    expect((await call({ plan: 'a.json', floors: ['zz at flood'] }, true)).text).toContain('The plan has no floor "zz"')
  })

  it('takes the datums and the reference out', async () => {
    const reply = await call({ plan: 'a.json', datums: [], reference: 'none', out: 'none.json' })
    expect(site('none.json') ?? {}).not.toHaveProperty('datums')
    expect(reply.text).toContain('The site names no datum now.')
  })
})

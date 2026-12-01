/**
 * ARE-116: for a plan built in Germany, Austria or Switzerland grid_areas gives the gross area to
 * the outside face first and leads with the area table there: gross, construction, net room floor
 * and its usable, technical and circulation parts by room use, with the document whose names it
 * uses named from its record.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { bench, type Bench } from './replay/harness'

let b: Bench | undefined
afterAll(() => b?.close())
const open = (files: Record<string, unknown>): Bench => {
  b?.close()
  b = bench(files)
  return b
}

/** Two floors of three rooms in a row, 6, 2 and 2 m wide and 5 m deep inside, the stair over the stair. */
function house(country: string | null): Record<string, unknown> {
  const raw = compileRoomsText([
    'walls outside 0.3 inside 0.1 height 2.7',
    'floor ground "Ground floor" level 0',
    'room living "Living" living 6 x 5 at 0,0',
    'room stair "Stair" stair 2 x 5 east of living',
    'room plant "Plant" plant 2 x 5 east of stair',
    'floor first "First floor" level 1',
    'room bed "Bedroom" bedroom 6 x 5 at 0,0',
    'room stair-up "Stair" stair 2 x 5 east of bed',
    'room hall "Landing" corridor 2 x 5 east of stair-up',
  ].join('\n')).plan as Record<string, unknown>
  return country === null ? raw : { ...raw, site: { country } }
}

interface Row { gross: number | null; construction: number | null; net: number | null; usable: number; technical: number; circulation: number; notSaid: number }
interface Table { country: string; document: { document: string; edition: string; read: boolean; status: string }; names: Record<string, string>; floors: (Row & { floor: string })[]; total: Row; overStairs: number }

describe('grid_areas in Germany, Austria and Switzerland (ARE-116)', () => {
  it('leads with the area table, its rows adding up per floor and in all', async () => {
    const reply = await open({ 'de.json': house('DE') }).call('grid_areas', { plan: 'de.json' })
    expect(reply.isError, reply.text).not.toBe(true)
    const data = reply.data as { areaTable: Table; gross: { measures: string[]; chosen: string }; grossExternal: number; net: number }
    const table = data.areaTable
    expect(table.country).toBe('DE')
    expect(table.document).toMatchObject({ edition: '2021-08', read: false, status: 'ai-found' })
    expect(table.names).toEqual({ gross: 'BGF', construction: 'KGF', net: 'NRF', usable: 'NUF', technical: 'TF', circulation: 'VF' })
    // Both gross measures, the outside face first.
    expect(data.gross).toMatchObject({ measures: ['grossExternal', 'grossInternal'], chosen: 'country' })
    const [ground, first] = table.floors
    // Outside face: 10 m of rooms, two inner and two outer walls across; 5 m deep with two outer walls.
    expect(ground!.gross).toBeCloseTo((10 + 2 * 0.1 + 2 * 0.3) * 5.6, 6)
    expect(ground!.net).toBeCloseTo(50, 6)
    expect(ground).toMatchObject({ notSaid: 0 })
    expect(ground!.usable).toBeCloseTo(30, 6)
    expect(ground!.technical).toBeCloseTo(10, 6)
    expect(ground!.circulation).toBeCloseTo(10, 6)
    // The stair over the stair is in Grid's net once, and on both floors here.
    expect(first!.net).toBeCloseTo(50, 6)
    expect(first!.circulation).toBeCloseTo(20, 6)
    expect(table.overStairs).toBeCloseTo(10, 6)
    expect(table.total.net! - table.overStairs).toBeCloseTo(data.net, 6)
    for (const row of [...table.floors, table.total]) {
      expect(row.construction! + row.net!).toBeCloseTo(row.gross!, 6)
      expect(row.usable + row.technical + row.circulation + row.notSaid).toBeCloseTo(row.net!, 6)
    }
    expect(table.total.gross).toBeCloseTo(data.grossExternal, 6)
    expect(table.total.construction).toBeCloseTo(ground!.construction! + first!.construction!, 6)

    const lines = reply.text.split('\n')
    const heading = lines.findIndex((l) => l.startsWith('The area table usually quoted in Germany, its rows by the names DIN 277 (2021-08) gives them'))
    expect(heading).toBeGreaterThanOrEqual(0)
    expect(heading).toBeLessThan(lines.findIndex((l) => l.startsWith('Net: ')))
    expect(lines).toContain('  In all: BGF 120.96 m², KGF 20.96 m², NRF 100.00 m² (NUF 60.00 m², TF 10.00 m², VF 30.00 m²).')
    expect(reply.text).toContain('"first": BGF 60.48 m², KGF 10.48 m², NRF 50.00 m² (NUF 30.00 m², TF 0.00 m², VF 20.00 m²).')
    expect(reply.text).toContain('NRF counts it on every floor it is drawn on, 10.00 m² more, in circulation.')
    expect(reply.text).toContain('found by an AI and checked by no person')
    // The gross external line comes before the gross internal one, and the reason says why.
    expect(lines.findIndex((l) => l.startsWith('Gross external'))).toBeLessThan(lines.findIndex((l) => l.startsWith('Gross internal')))
    expect(reply.text).toContain('For DE Grid gives the gross area to the outside face of the walls first, for every kind of building')
    expect(reply.text).not.toMatch(/complies|approved/i)
  })

  it('lists floor whose use is not said apart, and names each place\'s document', async () => {
    const raw = house(null)
    const rooms = (raw['rooms'] as Record<string, unknown>[]).map((room) => {
      if (room['id'] !== 'plant') return room
      const own = { ...room }
      delete own['use']
      return own
    })
    const at = await open({ 'at.json': { ...raw, rooms, site: { country: 'AT' } } }).call('grid_areas', { plan: 'at.json', floor: 'ground' })
    expect(at.isError, at.text).not.toBe(true)
    const table = (at.data as { areaTable: Table }).areaTable
    expect(table.names['net']).toBe('NGF')
    expect(table.total.notSaid).toBeCloseTo(10, 6)
    expect(table.total.technical).toBe(0)
    expect(at.text).toContain('use not said 10.00 m²')
    expect(at.text).toContain('ÖNORM B 1800')
    const ch = await open({ 'ch.json': house('CH') }).call('grid_areas', { plan: 'ch.json' })
    expect((ch.data as { areaTable: Table }).areaTable.names).toMatchObject({ gross: 'GF', construction: 'KF', technical: 'FF' })
    expect(ch.text).toContain('SIA 416 (2003)')
  })

  it('gives no table elsewhere, and the country on the call wins', async () => {
    for (const country of ['GB', 'US', 'FR', null]) {
      const reply = await open({ 'p.json': house(country) }).call('grid_areas', { plan: 'p.json' })
      expect((reply.data as Record<string, unknown>)['areaTable'], String(country)).toBeUndefined()
    }
    const asked = await open({ 'gb.json': house('GB') }).call('grid_areas', { plan: 'gb.json', country: 'ch' })
    expect((asked.data as { areaTable: Table }).areaTable.country).toBe('CH')
    // Asked for one gross measure, it gives that one; the table still leads.
    const one = await open({ 'de.json': house('DE') }).call('grid_areas', { plan: 'de.json', gross: 'internal' })
    expect((one.data as { gross: { measures: string[] } }).gross.measures).toEqual(['grossInternal'])
    expect((one.data as { areaTable?: Table }).areaTable).toBeDefined()
  })
})

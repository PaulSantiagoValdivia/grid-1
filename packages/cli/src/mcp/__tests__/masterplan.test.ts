/**
 * CMD-100: a masterplan of many buildings through `grid_measure what=site` and `grid_areas`. Past
 * the limit `siteBuildingsListed`, the site's text gives each building in one line, and every face
 * is in the data only; `apart` holds each building's nearest.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { limit } from '@ongrid/floorplan/geometry'
import { bench, type Bench, type Reply } from './replay/harness'

/** `count` blocks of massing, two floors each, 12 × 10 m, 25 m apart in rows, on a plot round them all. */
function masterplan(count: number): unknown {
  const across = Math.ceil(Math.sqrt(count))
  const floors: unknown[] = []
  const buildings: unknown[] = []
  for (let i = 0; i < count; i++) {
    const x = (i % across) * 25
    const y = Math.floor(i / across) * 25
    const outline = [[x, y], [x + 12, y], [x + 12, y + 10], [x, y + 10]]
    floors.push({ id: `b${i}g`, name: `B${i} ground`, level: 0, height: 3, outline }, { id: `b${i}1`, name: `B${i} first`, level: 1, height: 3, outline })
    buildings.push({ id: `block-${i}`, name: `Block ${i}`, floors: [`b${i}g`, `b${i}1`] })
  }
  const side = across * 25 + 10
  return { version: '1', units: 'm', floors, buildings, walls: [], rooms: [], openings: [], site: { boundary: [[-10, -10], [side, -10], [side, side], [-10, side]] } }
}

const COUNT = 40
let b: Bench
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
const answerOf = (reply: Reply): Record<string, unknown> => (reply.data as { answer: Record<string, unknown> }).answer

beforeAll(() => {
  b = bench({ 'masterplan.json': masterplan(COUNT), 'pair.json': masterplan(2) })
})
afterAll(() => b.close())

describe('a masterplan of many buildings (CMD-100)', () => {
  it('says each building in one line, past the limit, with no line per face or per pair', async () => {
    expect(COUNT).toBeGreaterThan(limit('siteBuildingsListed'))
    const reply = await ok('grid_measure', { plan: 'masterplan.json', what: 'site', whole: true })
    expect(reply.text).toContain(`Each of the ${COUNT} buildings in one line`)
    expect(reply.text).not.toContain('From each face of each building')
    expect(reply.text).not.toContain('How far the buildings stand apart')
    expect(reply.text).toContain('"Block 0": 120.00 m² seen from above, 10.00 m from the south boundary. 4 faces; the nearest is its south face, 10.00 m to the south boundary. The nearest building: "Block 1", 13.00 m away.')
    expect(reply.text).toContain('"Block 8": 120.00 m² seen from above,')
    expect(reply.text).toMatch(/"Block 8": [^\n]*the nearest is its east face, 13\.00 m to "Block 9"\./)
    expect(reply.text.split('\n').filter((line) => /^ {2}"Block \d+": [^\n]* faces; /.test(line))).toHaveLength(COUNT)
  })

  it('keeps every face in the data, and each building\'s nearest in apart', async () => {
    const answer = answerOf(await ok('grid_measure', { plan: 'masterplan.json', what: 'site', whole: true }))
    expect(answer['faces']).toHaveLength(COUNT * 4)
    const buildings = answer['buildings'] as { id: string; faces: unknown[] }[]
    expect(buildings).toHaveLength(COUNT)
    expect(buildings.every((building) => building.faces.length === 4)).toBe(true)
    expect(answer['apartListed']).toBe('nearest')
    const apart = answer['apart'] as { a: string; b: string; distance: number }[]
    expect(apart.length).toBeLessThanOrEqual(COUNT)
    expect(apart).toContainEqual({ a: 'block-0', b: 'block-1', distance: 13 })
    for (const building of buildings) expect(apart.some((p) => p.a === building.id || p.b === building.id)).toBe(true)
  })

  it('answers a site of a few buildings as before: a line per face and per pair', async () => {
    const reply = await ok('grid_measure', { plan: 'pair.json', what: 'site' })
    expect(reply.text).toContain('From each face of each building')
    expect(reply.text).toContain('"Block 0" and "Block 1": 13.00 m.')
    expect(answerOf(reply)['apartListed']).toBeUndefined()
  })

  it('gives the areas of every building', async () => {
    const reply = await ok('grid_areas', { plan: 'masterplan.json', whole: true })
    expect(reply.text).toContain('"Block 39" (2 floors, 2 storeys): net 0.00 m², gross internal not known, gross external 240.00 m²')
  })
})

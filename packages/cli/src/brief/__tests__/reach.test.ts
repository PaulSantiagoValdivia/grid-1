/**
 * ARE-98: a reach wish, every room of a use or name within a walk of the nearest room of another,
 * or of the nearest way out, measured as grid_measure what=route walks it and said after every change.
 *
 * The hotel floor: twelve bedrooms on one corridor, a way out at each end; the walks to the
 * nearest way out run from about 6.6 m to 16 m.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { briefJson, changeBrief, parseBrief, parseBriefLines } from '../brief'
import { briefLines, type BriefLine } from '../lines'

const raw = JSON.parse(readFileSync(join(__dirname, '../../../../floorplan/fixtures/rooms/hotel.plan.json'), 'utf8')) as unknown
const hotel = parseFloorPlan(raw)

const wish = (to: string, within: number, from = 'bedroom'): Record<string, unknown> => ({ from, to, within, level: 'must', source: 'given', quote: 'every room close to the way out' })
const reachOf = (lines: readonly BriefLine[]): BriefLine[] => lines.filter((l) => l.wish === 'reach')

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

describe('a reach wish (ARE-98)', () => {
  it('is read, written back and changed by its place', () => {
    const brief = parseBrief({ version: '1', reach: [wish('outside', 20)] })
    expect(brief.reach).toEqual([{ from: 'bedroom', to: 'outside', within: 20, level: 'must', source: 'given', quote: 'every room close to the way out' }])
    expect(briefJson(brief)['reach']).toEqual([wish('outside', 20)])
    const changed = changeBrief(brief, { update: { where: 'reach[0]', with: { within: 12 } } })
    expect(changed.brief.reach![0]!.within).toBe(12)
    const added = changeBrief(brief, { add: { reach: wish('Corridor', 5) } })
    expect(added.brief.reach).toHaveLength(2)
    expect(changeBrief(added.brief, { remove: ['reach[1]'] }).brief.reach).toHaveLength(1)
  })

  it('refuses a wish with no walk or a field it does not know, and keeps the others', () => {
    const parts = parseBriefLines({ version: '1', reach: [wish('outside', 20), { from: 'bedroom', to: 'outside', level: 'must', source: 'assumed', far: 1 }] })
    expect(parts.brief.reach).toHaveLength(1)
    expect(parts.refused.map((r) => r.where)).toEqual(['reach[1]'])
    expect(parts.refused[0]!.problem).toContain('within')
  })

  it('is met when every room is within the walk of the nearest way out, and missed with the rooms that are not', () => {
    const met = reachOf(briefLines(hotel, parseBrief({ version: '1', reach: [wish('outside', 20)] })))
    expect(met).toHaveLength(1)
    expect(met[0]!.state).toBe('met')
    expect(met[0]!.where).toBe('reach[0]')
    expect(met[0]!.text).toContain('your figure: all 12 are')
    const missed = reachOf(briefLines(hotel, parseBrief({ version: '1', reach: [wish('outside', 12)] })))
    expect(missed[0]!.state).toBe('missed')
    expect(missed[0]!.text).toMatch(/your figure: \d+ of 12 are not/)
    expect(missed[0]!.text).toContain('"Room 303"')
    expect(Number(missed[0]!.drawn)).toBeGreaterThan(12)
  })

  it('reads a room by name, and says what is not drawn', () => {
    // Walked to the corridor's middle, the middle of its widest circle.
    const corridor = reachOf(briefLines(hotel, parseBrief({ version: '1', reach: [wish('Corridor', 30)] })))
    expect(corridor[0]!.state).toBe('met')
    expect(corridor[0]!.text).toContain('within 30 m walk of "Corridor" asked')
    const none = reachOf(briefLines(hotel, parseBrief({ version: '1', reach: [wish('staff base', 25)] })))
    expect(none[0]!.state).toBe('missed')
    expect(none[0]!.text).toContain('"staff base" is not drawn')
  })

  it('is said after a change, through the tool server', async () => {
    b = bench({ 'hotel.json': raw })
    const written = await b.call('grid_write_brief', { plan: 'hotel.json', brief: { reach: [wish('outside', 12)] } })
    expect(written.isError, written.text).toBe(false)
    const changed = await b.call('grid_set_plan', { plan: 'hotel.json', name: 'Hotel floor' })
    expect(changed.isError, changed.text).toBe(false)
    expect(changed.text).toMatch(/missed \(must\): every "bedroom" within 12 m walk of the nearest way out asked, your figure/)
  })
})

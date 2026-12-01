/**
 * ARE-106: a brief wish keeps one opening out of line with another (avoid), or asks for two in line,
 * measured as grid_measure what=sightline measures it: in line when some of the second is seen
 * straight through the first.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { briefJson, changeBrief, parseBrief, parseBriefLines } from '../brief'
import type { BriefLine } from '../lines'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.2, height: 2.5 })
const door = (id: string, onWall: string, offset: number) => ({ id, wall: onWall, type: 'door', offset, width: 0.9, height: 2.1, sill: 0 })

/** A room 6 x 8 m with a front door in its south wall and a balcony door in its north wall, `balcony` from the north wall's start (x 6). */
const room = (balcony: number) => ({
  version: '1',
  units: 'm',
  walls: [wall('s', [0, 0], [6, 0]), wall('e', [6, 0], [6, 8]), wall('n', [6, 8], [0, 8]), wall('w', [0, 8], [0, 0])],
  rooms: [{ id: 'living', name: 'Living', use: 'living', boundary: ['s', 'e', 'n', 'w'] }],
  openings: [door('front', 's', 2), door('balcony', 'n', balcony)],
})

const WISH = { openings: ['front', 'balcony'], level: 'avoid', source: 'given', quote: 'the front door not straight onto the balcony door' }

async function inLineLines(plan: unknown, wish: Record<string, unknown> = WISH): Promise<BriefLine[]> {
  b = bench({ 'flat.json': plan })
  const reply = await b.call('grid_write_brief', { plan: 'flat.json', brief: { in_line: [wish] } })
  expect(reply.isError, reply.text).toBe(false)
  return (reply.data as { lines: BriefLine[] }).lines.filter((l) => l.wish === 'in_line')
}

describe('ARE-106: openings in line, or kept out of line', () => {
  it('misses a front door kept out of line that sees the balcony door straight through', async () => {
    // The balcony door's hole runs x 2.2 to 3.1: 0.70 m of the front door's 2 to 2.9.
    const [line] = await inLineLines(room(2.9))
    expect(line!.state).toBe('missed')
    expect(line!.text).toBe('missed (avoid): "front" and "balcony" asked out of line, drawn in line: 0.70 m of the second seen straight through the first, 8.00 m apart.')
    expect(line!.where).toBe('in_line[0]')
    expect(line!.parts).toEqual([{ kind: 'opening', id: 'front' }, { kind: 'opening', id: 'balcony' }])
  })

  it('meets it once the balcony door is moved clear of the front door', async () => {
    // Now x 4 to 4.9.
    const [line] = await inLineLines(room(1.1))
    expect(line!.state).toBe('met')
    expect(line!.text).toBe('met (avoid): "front" and "balcony" asked out of line, drawn out of line: 0.00 m of the second overlaps the first square to its line, 0.00 m of it seen straight through.')
    const [wanted] = await inLineLines(room(1.1), { ...WISH, level: 'should', source: 'assumed', quote: undefined })
    expect(wanted!.state).toBe('missed')
  })

  it('says an opening the plan does not hold is not drawn yet', async () => {
    const [line] = await inLineLines(room(2.9), { ...WISH, openings: ['front', 'back'] })
    expect(line!.state).toBe('open')
    expect(line!.text).toContain('"back" is not drawn yet')
  })

  it('is read, written, added and removed by its place, and refuses one opening twice', () => {
    const brief = parseBrief({ version: '1', in_line: [WISH] })
    expect(brief.inLine).toEqual([{ openings: ['front', 'balcony'], level: 'avoid', source: 'given', quote: WISH.quote }])
    expect(briefJson(brief)['in_line']).toEqual([WISH])
    const added = changeBrief(brief, { add: { in_line: [{ openings: ['front', 'w1'], level: 'must', source: 'assumed' }] } })
    expect(added.brief.inLine?.length).toBe(2)
    const removed = changeBrief(added.brief, { remove: ['in_line[0]'], add: { open: [{ quote: 'a view' }] } })
    expect(removed.brief.inLine?.map((w) => w.openings[1])).toEqual(['w1'])
    const twice = parseBriefLines({ in_line: [{ ...WISH, openings: ['front', 'front'] }], open: [{ quote: 'x' }] }, { versionNeeded: false })
    expect(twice.refused.map((r) => r.where)).toEqual(['in_line[0]'])
    expect(parseBrief({ version: '1', touch: [{ rooms: ['A', 'B'], level: 'must', source: 'assumed' }] }).inLine).toBeUndefined()
  })
})

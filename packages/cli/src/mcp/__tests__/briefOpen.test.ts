/**
 * ARE-110: grid_describe and grid_check say a brief is kept beside the plan, with what it leaves
 * open and the lines assumed, so a session that only reads the plan finds them.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { twoFloorHouse } from '@ongrid/floorplan/test-support/plans'
import { bench, type Bench } from './replay/harness'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

const BRIEF = {
  rooms: [{ name: 'Kitchen', area: 12, level: 'should', source: 'assumed' }],
  figures: { door_width: { value: 0.8, level: 'must', source: 'given', quote: 'doors 80 cm clear for my chair' } },
  open: [{ quote: 'somewhere to work from home', about: 'its size, and which room' }],
}

async function benchWith(brief?: unknown): Promise<Bench> {
  b = bench({ 'house.json': twoFloorHouse() as unknown as Record<string, unknown> })
  if (brief !== undefined) {
    const written = await b.call('grid_write_brief', { plan: 'house.json', brief })
    expect(written.isError, written.text).toBe(false)
  }
  return b
}

describe('the brief\'s open and assumed lines in describe and check', () => {
  for (const tool of ['grid_describe', 'grid_check'] as const) {
    it(`${tool} names the open question and the assumed line`, async () => {
      const bench = await benchWith(BRIEF)
      const reply = await bench.call(tool, { plan: 'house.json' })
      expect(reply.isError, reply.text).toBe(false)
      expect(reply.text).toContain('A brief is kept beside the plan')
      expect(reply.text).toContain('1 still open, 1 assumed')
      expect(reply.text).toContain('somewhere to work from home')
      expect(reply.text).toMatch(/Assumed, rooms\[0\]:/)
      const data = reply.data as { brief: { file: string; open: unknown[]; assumed: unknown[] } }
      expect(data.brief.open).toHaveLength(1)
      expect(data.brief.assumed).toHaveLength(1)
    })

    it(`${tool} says nothing of a brief when there is none`, async () => {
      const bench = await benchWith()
      const reply = await bench.call(tool, { plan: 'house.json' })
      expect(reply.text).not.toContain('A brief is kept beside the plan')
      expect((reply.data as Record<string, unknown>)['brief']).toBeUndefined()
    })
  }

  it('a brief with nothing open says so in one line', async () => {
    const bench = await benchWith({ figures: BRIEF.figures })
    const reply = await bench.call('grid_describe', { plan: 'house.json' })
    expect(reply.text).toContain('0 still open, 0 assumed')
  })

  it('the walk and the rooms text are not given the lines', async () => {
    const bench = await benchWith(BRIEF)
    expect((await bench.call('grid_describe', { plan: 'house.json', length: 'walk' })).text).not.toContain('A brief is kept')
    expect((await bench.call('grid_describe', { plan: 'house.json', as: 'rooms' })).text).not.toContain('A brief is kept')
  })
})

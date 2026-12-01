/**
 * ARE-103: two zones kept apart except through a named room: every door between the zones and
 * every way from the one to the other that does not pass the room, one-way doors in their own
 * direction only.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { edit, stairHouse } from '@ongrid/floorplan/test-support/plans'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { separation, separationAnswer } from '../separation'
import { surveyPlan } from '../survey'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

const written = (text: string): FloorPlan => {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

/** A dirty room and a clean room side by side, a decontamination lobby along the north of both. */
const SIDE_BY_SIDE = `room dirty "Dirty" - 4 x 3 at 0,0 facts zone=dirty
room clean "Clean" - 4 x 3 east of dirty facts zone=Clean
room decon "Decontamination" - 8 x 2 north of dirty align west
door d-in between dirty and decon, 0.5 from west, 0.9 wide
door d-out between decon and clean, 0.5 from east, 0.9 wide`

const BYPASS = 'door d-by between dirty and clean, 0.5 from south, 0.9 wide'

/** The plan with the fact `one way` set on a door. */
const oneWay = (plan: FloorPlan, door: string, into: string): FloorPlan =>
  parseFloorPlan({ ...plan, openings: plan.openings.map((o) => (o.id === door ? { ...o, properties: { ...o.properties, 'one way': into } } : o)) })

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

describe('two zones kept apart except through a named room (ARE-103)', () => {
  it('reads the zones from the rooms text facts and finds them kept apart through the lobby', () => {
    const found = separation(surveyPlan(written(SIDE_BY_SIDE)), 'dirty', 'clean', ['decon'])
    expect(found.from).toEqual({ zone: 'dirty', rooms: ['dirty'] })
    expect(found.to).toEqual({ zone: 'Clean', rooms: ['clean'] })
    expect(found.kept).toBe(true)
    expect(found.joined).toBe(true)
    expect(found.doors).toEqual([])
    expect(found.ways).toEqual([])
  })

  it('finds a door between the zones as a door and as a way round the lobby', () => {
    const found = separation(surveyPlan(written(`${SIDE_BY_SIDE}\n${BYPASS}`)), 'dirty', 'clean', ['decon'])
    expect(found.kept).toBe(false)
    expect(found.doors).toEqual([{ via: 'd-by', type: 'door', rooms: ['dirty', 'clean'], passed: 'both' }])
    expect(found.ways.map((w) => [w.rooms, w.steps.map((s) => s.via)])).toEqual([[['dirty', 'clean'], ['d-by']]])
    expect(found.found).toBe(1)
  })

  it('finds a way through a third room, which is no door between the zones', () => {
    const text = `${SIDE_BY_SIDE}
room store "Store" - 8 x 2 south of dirty align west
door s1 between store and dirty, 0.5 from west, 0.9 wide
door s2 between store and clean, 0.5 from east, 0.9 wide`
    const found = separation(surveyPlan(written(text)), 'dirty', 'clean', ['decon'])
    expect(found.doors).toEqual([])
    expect(found.kept).toBe(false)
    expect(found.ways.map((w) => w.rooms)).toEqual([['dirty', 'store', 'clean']])
  })

  it('follows a one-way door: passed only into the room its fact names', () => {
    const plan = written(`${SIDE_BY_SIDE}\n${BYPASS}`)
    const back = separation(surveyPlan(oneWay(plan, 'd-by', 'dirty')), 'dirty', 'clean', ['decon'])
    expect(back.kept).toBe(true)
    expect(back.doors).toEqual([{ via: 'd-by', type: 'door', rooms: ['dirty', 'clean'], passed: 'back' }])
    expect(back.oneWay).toEqual([{ via: 'd-by', into: 'dirty' }])
    const forward = separation(surveyPlan(oneWay(plan, 'd-by', 'clean')), 'dirty', 'clean', ['decon'])
    expect(forward.kept).toBe(false)
    expect(forward.doors[0]!.passed).toBe('forward')
  })

  it('reads a one-way fact naming neither room as passed both ways, and says so', () => {
    const plan = oneWay(written(`${SIDE_BY_SIDE}\n${BYPASS}`), 'd-by', 'kitchen')
    const found = separation(surveyPlan(plan), 'dirty', 'clean', ['decon'])
    expect(found.kept).toBe(false)
    expect(found.unread).toEqual([{ via: 'd-by', value: 'kitchen' }])
    expect(separationAnswer(surveyPlan(plan), 'dirty', 'clean', ['decon']).lines.join('\n')).toContain('Door d-by has the fact one way = "kitchen"')
  })

  it('finds a way out of one door and in by another', () => {
    const text = `${SIDE_BY_SIDE}
door f1 in dirty south, centred, 0.9 wide
door f2 in clean south, centred, 0.9 wide`
    const found = separation(surveyPlan(written(text)), 'dirty', 'clean', ['decon'])
    expect(found.kept).toBe(false)
    expect(found.ways.map((w) => w.steps.map((s) => s.via))).toEqual([['f1', 'f2']])
    expect(separationAnswer(surveyPlan(written(text)), 'dirty', 'clean', ['decon']).data['ways']).toEqual([
      { rooms: ['dirty', 'outside', 'clean'], steps: [{ via: 'f1', type: 'door', into: 'outside' }, { via: 'f2', type: 'door', into: 'clean' }] },
    ])
  })

  it('says the zones are not joined at all when no way leads from one to the other', () => {
    const text = `room dirty "Dirty" - 4 x 3 at 0,0 facts zone=dirty
room clean "Clean" - 4 x 3 east of dirty facts zone=clean
room decon "Decontamination" - 8 x 2 north of dirty align west
door d-in between dirty and decon, 0.5 from west, 0.9 wide`
    const survey = surveyPlan(written(text))
    const found = separation(survey, 'dirty', 'clean', ['decon'])
    expect(found.kept).toBe(true)
    expect(found.joined).toBe(false)
    expect(separationAnswer(survey, 'dirty', 'clean', ['decon']).lines.join('\n')).toContain('No way leads from zone "dirty" to zone "clean" at all')
  })

  it('counts a doorway an item stands in as a way, and names the item', () => {
    type Tuple = [number, number]
    const wall = (id: string, start: Tuple, end: Tuple, kind: string): Record<string, unknown> => ({ id, start, end, thickness: 0.2, height: 2.7, kind })
    const plan = parseFloorPlan({
      version: '1',
      units: 'm',
      walls: [wall('s', [0, 0], [6.4, 0], 'exterior'), wall('e', [6.4, 0], [6.4, 3.2], 'exterior'), wall('n', [6.4, 3.2], [0, 3.2], 'exterior'), wall('w', [0, 3.2], [0, 0], 'exterior'), wall('mid', [3.2, 0], [3.2, 3.2], 'interior')],
      rooms: [
        { id: 'hall', name: 'Hall', boundary: ['s', 'mid', 'n', 'w'], use: 'living', properties: { zone: 'dirty' } },
        { id: 'bed', name: 'Bedroom', boundary: ['s', 'e', 'n', 'mid'], use: 'bedroom', properties: { zone: 'clean' } },
      ],
      openings: [{ id: 'bed-door', wall: 'mid', type: 'door', offset: 1, width: 0.9, sill: 0, height: 2.1 }],
      items: [{ id: 'run', kind: 'kitchen-run', at: [3.7, 1.45], size: [0.6, 2.2], turn: 0, height: 0.9 }],
    })
    const found = separation(surveyPlan(plan), 'dirty', 'clean', [])
    expect(found.blocked).toEqual([{ via: 'bed-door', by: ['run'] }])
    expect(found.kept).toBe(false)
    expect(found.ways.map((w) => w.rooms)).toEqual([['hall', 'bed']])
  })

  it('goes up and down the stairs between floors', () => {
    const plan = edit(stairHouse(), (copy) => {
      copy.rooms = copy.rooms.map((r) => (r.id === 'study' ? { ...r, properties: { zone: 'dirty' } } : r.id === 'bedroom' ? { ...r, properties: { zone: 'clean' } } : r))
    })
    const found = separation(surveyPlan(plan), 'dirty', 'clean', ['landing'])
    expect(found.kept).toBe(true)
    const round = separation(surveyPlan(plan), 'dirty', 'clean', [])
    expect(round.ways[0]!.steps.map((s) => [s.type, s.via])).toEqual([['door', 'd_up'], ['stair', 's1'], ['door', 'd_hb']])
  })

  describe('grid_measure what=separation', () => {
    it('answers kept apart, and lists the door and the way round when there is one', async () => {
      b = bench({ 'kept.json': written(SIDE_BY_SIDE), 'bypass.json': written(`${SIDE_BY_SIDE}\n${BYPASS}`) })
      const kept = await b.call('grid_measure', { plan: 'kept.json', what: 'separation', from: 'dirty', to: 'clean', through: ['decon'] })
      expect(kept.isError).toBe(false)
      expect(kept.text).toContain('Kept apart: every way from zone "dirty" to zone "Clean" passes through "Decontamination".')
      const open = await b.call('grid_measure', { plan: 'bypass.json', what: 'separation', from: 'dirty', to: 'clean', through: ['decon'] })
      expect(open.text).toContain('Between zone "dirty" and zone "Clean": door d-by, "Dirty" to "Clean", passed both ways.')
      expect(open.text).toContain('Not kept apart: one way from zone "dirty" to zone "Clean" does not pass through "Decontamination":')
      expect(open.text).toContain('"Dirty", "Clean", by door d-by.')
      expect((open.data!['answer'] as Record<string, unknown>)['kept']).toBe(false)
    })

    it('refuses a zone no room is in, with the zones the plan has, and a call missing through', async () => {
      b = bench({ 'kept.json': written(SIDE_BY_SIDE) })
      const unknown = await b.call('grid_measure', { plan: 'kept.json', what: 'separation', from: 'dirty', to: 'sterile', through: ['decon'] })
      expect(unknown.isError).toBe(true)
      expect(unknown.text).toContain('No room of this plan is in zone "sterile". Its zones: "Clean", "dirty".')
      const missing = await b.call('grid_measure', { plan: 'kept.json', what: 'separation', from: 'dirty', to: 'clean' })
      expect(missing.isError).toBe(true)
      expect(missing.text).toContain('what=separation takes from and to')
      const stray = await b.call('grid_measure', { plan: 'kept.json', what: 'separation', from: 'dirty', to: 'clean', through: ['decon'], width: 0.9 })
      expect(stray.isError).toBe(true)
      const through = await b.call('grid_measure', { plan: 'kept.json', what: 'route', room: 'dirty', to: 'clean', through: ['decon'] })
      expect(through.isError).toBe(true)
    })
  })
})

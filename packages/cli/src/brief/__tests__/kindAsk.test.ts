/** ARE-85: the check and every change's answer ask what the building is, and no home figure is applied until it is stated. */
import { afterEach, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { inspectPlan } from '@ongrid/rules'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { homeQuestions } from '../../quantities/homes'
import { surveyPlan } from '../../quantities/survey'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

/** Two small rooms used as bedrooms, with no window, off a hall: a home's checks would find much. */
function text(first = 'Bed bay 1', second = 'Isolation room', more: readonly string[] = []): string {
  return [
    ...more,
    'walls outside 0.3 inside 0.1 height 2.6',
    'room hall "Hall" corridor 5 x 2',
    `room one "${first}" bedroom 2 x 2.5 north of hall`,
    `room two "${second}" bedroom 2 x 2.5 east of one`,
    'door d-in in hall south, centred, 0.9 wide',
    'door d-one between hall and one, centred, 0.9 wide',
    'door d-two between hall and two, centred, 0.9 wide',
    '',
  ].join('\n')
}

function plan(source: string, country?: string): FloorPlan {
  const compiled = compileRoomsText(source)
  expect(compiled.problems).toEqual([])
  const made = compiled.plan as unknown as FloorPlan
  return country === undefined ? made : ({ ...made, site: { ...made.site, country } } as FloorPlan)
}

const ASK = 'What is this building? 2 rooms are written as a home\'s but named as no home\'s room is, such as "Bed bay 1" and "Isolation room"'
const HOME_CODES = ['room/too-small', 'room/no-escape-opening', 'room/escape-window-too-small', 'room/escape-window-too-high']

describe('ARE-85: the check', () => {
  it('asks, and applies no home figure where a place is stated', () => {
    const result = inspectPlan(plan(text(), 'US'))
    const asked = result.lines.filter((l) => l.code === 'plan/not-checked-building-kind')
    expect(asked).toHaveLength(1)
    expect(asked[0]!.kind).toBe('not-checked')
    expect(asked[0]!.message).toContain(ASK)
    expect(asked[0]!.also).toEqual(['one', 'two'])
    expect(asked[0]!.fix).toContain('health')
    expect(result.lines.filter((l) => HOME_CODES.includes(l.code))).toEqual([])
    for (const ruleId of ['habitable-room-area', 'escape-opening']) {
      const check = result.coverage.find((c) => c.ruleId === ruleId)!
      expect(check.lookedAtCount, ruleId).toBe(0)
      expect(check.skipped.map((s) => s.reason), ruleId).toEqual(['kind_not_said'])
    }
  })

  it('asks with no place too, and counts no line the US figures would have given', () => {
    const result = inspectPlan(plan(text()))
    expect(result.lines.map((l) => l.code)).toContain('plan/not-checked-building-kind')
    expect(result.withoutPlace).toEqual({ usLines: 0 })
  })

  it('applies the figures again once the plan says it is a home, and says nothing of them for a health building', () => {
    const home = inspectPlan(plan(text('Bed bay 1', 'Isolation room', ['building home']), 'US'))
    expect(home.lines.map((l) => l.code)).not.toContain('plan/not-checked-building-kind')
    expect(home.lines.some((l) => HOME_CODES.includes(l.code))).toBe(true)
    const health = inspectPlan(plan(text('Bed bay 1', 'Isolation room', ['building health']), 'US'))
    expect(health.lines.map((l) => l.code)).not.toContain('plan/not-checked-building-kind')
    expect(health.lines.map((l) => l.code)).toContain('plan/not-checked-escapes-for-building')
  })

  it('asks nothing of a home with ordinary names', () => {
    const result = inspectPlan(plan(text('Bedroom 1', 'Bedroom 2'), 'US'))
    expect(result.lines.map((l) => l.code)).not.toContain('plan/not-checked-building-kind')
    expect(result.lines.some((l) => HOME_CODES.includes(l.code))).toBe(true)
  })

  it('asks about no home until the kind is stated', () => {
    expect(homeQuestions(surveyPlan(plan(text())))).toEqual([])
    expect(homeQuestions(surveyPlan(plan(text('Bedroom 1', 'Bedroom 2')))).length).toBeGreaterThan(0)
  })
})

describe('ARE-85: the answers', () => {
  it('asks in the answer to a write and to an edit, and in grid_check, until the kind is written', async () => {
    b = bench({})
    const wrote = await b.call('grid_write_rooms', { plan: 'p.json', rooms: text() })
    expect(wrote.isError, wrote.text).toBe(false)
    expect(wrote.text).toContain(ASK)
    const edited = await b.call('grid_rename_room', { plan: 'p.json', room: 'hall', name: 'Staff base' })
    expect(edited.isError, edited.text).toBe(false)
    expect(edited.text).toContain(ASK)
    const check = await b.call('grid_check', { plan: 'p.json', country: 'US' })
    expect(check.text).toContain(ASK)
    expect(check.text).toContain('no figure was applied: the plan has yet to say what kind of building it is')
    expect(check.text).not.toContain('in the homes')
    const stated = await b.call('grid_write_rooms', { plan: 'p.json', rooms: text('Bed bay 1', 'Isolation room', ['building health']), replace: true })
    expect(stated.isError, stated.text).toBe(false)
    expect(stated.text).not.toContain('What is this building?')
  })
})

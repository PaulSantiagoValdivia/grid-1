/**
 * ARE-108: a hotel's keys and its staff rooms. A resort of three villas and a suite with a lock-off
 * room counts one key per villa and the suite's type's own two, each type with its net and outdoor
 * area; a staff room used as a bedroom is in no count of bedrooms, in the schedule or on the
 * sheet's cover; grid_set states a type's keys and rooms text written again keeps them.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { guestBedroom, keysShown, planKeys, staffRoom } from '../../quantities/keys'
import { flatSchedule } from '../../quantities/schedule'
import { surveyPlan } from '../../quantities/survey'
import { sheetPages } from '../../sheet/pages'
import { bench, type Bench } from './replay/harness'

const RESORT = (building: string) => [
  'plan "Palm Cove"',
  `building ${building}`,
  'walls outside 0.3 inside 0.15 height 3',
  'unit villa flat "Garden villa" "Villa {n}"',
  '  room bed     "Villa {n} Bedroom" bedroom 5 x 4',
  'end',
  'unit suite flat "Suite with lock-off" "Suite {n}"',
  '  room bed  "Suite {n} Bedroom"         bedroom 5 x 4',
  '  room lock "Suite {n} Lock-off bedroom" bedroom 4 x 4 east of bed',
  'end',
  'repeat villa 3 east as V at 0,0',
  'repeat suite 1 east as S at 15.45,0',
  'room staff "Staff accommodation" bedroom 10 x 4 at 24.75,0',
  'room t1 "Villa 1 Terrace" - 5 x 3 north of bed-V1 outdoor terrace unroofed',
  'room t2 "Villa 2 Terrace" - 5 x 3 north of bed-V2 outdoor terrace unroofed',
  'room t3 "Villa 3 Terrace" - 5 x 3 north of bed-V3 outdoor terrace unroofed',
].join('\n')

const date = new Date('2026-12-01T12:00:00Z')

function loaded(text: string, edit: (raw: Record<string, unknown>) => void = () => {}) {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  const raw = structuredClone(result.plan) as unknown as Record<string, unknown>
  edit(raw)
  const plan = parseFloorPlan(raw)
  const { issues, broken } = validatePlan(plan)
  return { file: 'resort', plan, issues, broken }
}

/** Each villa's terrace in its flat, and the suite's type two keys. */
const withSuiteKeys = (raw: Record<string, unknown>): void => {
  raw['flatTypes'] = (raw['flatTypes'] as { id: string }[]).map((t) => (t.id === 'suite' ? { ...t, keys: 2 } : t))
  raw['flats'] = (raw['flats'] as { id: string; rooms: string[] }[]).map((f) => (f.id.startsWith('V') ? { ...f, rooms: [...f.rooms, `t${f.id.slice(1)}`] } : f))
}

describe('ARE-108: staff rooms', () => {
  it('reads a staff or back-of-house room from its use, its name or its room type, as whole words', () => {
    expect(staffRoom({ name: 'Staff accommodation', use: 'bedroom' })).toBe(true)
    expect(staffRoom({ name: 'BOH dormitory', use: 'bedroom' })).toBe(true)
    expect(staffRoom({ name: 'Back-of-house rooms', use: 'bedroom' })).toBe(true)
    expect(staffRoom({ name: 'Room 12', use: 'bedroom', roomType: 'Crew cabin' })).toBe(true)
    expect(staffRoom({ name: 'Mess', use: 'staff' })).toBe(true)
    expect(staffRoom({ name: 'Staffordshire suite', use: 'bedroom' })).toBe(false)
    expect(staffRoom({ name: 'Back garden room', use: 'bedroom' })).toBe(false)
    expect(guestBedroom({ name: 'Staff accommodation', use: 'bedroom' })).toBe(false)
    expect(guestBedroom({ name: 'Villa 1 Bedroom', use: 'bedroom' })).toBe(true)
  })
})

describe('ARE-108: keys', () => {
  it('counts one key per flat unless its type states another, with each type\'s net and outdoor area', () => {
    const survey = surveyPlan(loaded(RESORT('hotel'), withSuiteKeys).plan)
    const keys = planKeys(survey)
    expect([keys.total, keys.flats, keys.stated]).toEqual([5, 4, true])
    expect(keys.byType.map((t) => [t.type, t.flats, t.each, t.stated, t.keys])).toEqual([
      ['villa', 3, 1, false, 3],
      ['suite', 1, 2, true, 2],
    ])
    const villa = keys.byType[0]!
    expect(villa.net).toBeGreaterThan(0)
    expect(villa.outdoor).toBeGreaterThan(0)
    expect(keys.byType[1]!.outdoor).toBe(0)
    expect(keys.staffBedrooms).toEqual(['staff'])
  })

  it('says the keys on a hotel, and on a block of flats only where a type states them', () => {
    expect(keysShown(loaded(RESORT('hotel')).plan)).toBe(true)
    expect(keysShown(loaded(RESORT('flats')).plan)).toBe(false)
    expect(keysShown(loaded(RESORT('flats'), withSuiteKeys).plan)).toBe(true)
  })

  it('leaves the staff room out of the flats\' bedrooms', () => {
    const survey = surveyPlan(loaded(RESORT('hotel'), (raw) => {
      // The staff room put in a flat of its own: still no guest's bedroom.
      ;(raw['flats'] as unknown[]).push({ id: 'X', name: 'Staff block', rooms: ['staff'] })
    }).plan)
    const rows = flatSchedule(survey).rows
    expect(rows.find((r) => r.id === 'X')!.bedrooms).toBe(0)
    expect(rows.find((r) => r.id === 'S')!.bedrooms).toBe(2)
  })

  it('leads a hotel\'s cover with its keys, and leaves the staff room out of its guest rooms', () => {
    const page = sheetPages(loaded(RESORT('hotel'), withSuiteKeys), null, 'client', { name: 'resort', date }).pages[0]!
    const figure = (label: string): string | undefined => page.figures.find((f) => f.label === label)?.value
    expect(figure('keys')).toBe('5')
    expect(figure('guest rooms')).toBe('5')
    const labels = page.figures.map((f) => f.label)
    expect(labels.indexOf('keys')).toBeLessThan(labels.indexOf('guest rooms'))
    // A plan of no stated kind gives its bedrooms without the staff room's, and no keys.
    const plain = sheetPages(loaded(RESORT('hotel').replace('building hotel\n', '')), null, 'client', { name: 'resort', date }).pages[0]!
    expect(plain.figures.find((f) => f.label === 'bedrooms')?.value).toBe('5')
    expect(plain.figures.some((f) => f.label === 'keys')).toBe(false)
  })
})

describe('ARE-108: keys in the tool server', () => {
  let b: Bench
  beforeAll(async () => {
    b = bench({})
    const wrote = await b.call('grid_write_rooms', { plan: 'resort.json', rooms: RESORT('hotel') })
    expect(wrote.isError, wrote.text).toBe(false)
  })
  afterAll(() => b.close())

  it('gives the keys by type in grid_schedule of=flats, and names the staff room it left out', async () => {
    const reply = await b.call('grid_schedule', { plan: 'resort.json', of: 'flats' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('Keys: 4 keys in 4 flats, one per flat unless its type states its keys:')
    expect(reply.text).toMatch(/ {2}"Garden villa": 3 keys, 3 flats of 1 key each, [\d.]+ m² net, 0\.00 m² outdoor/)
    expect(reply.text).toContain('Not counted as bedrooms, as staff or back-of-house rooms: "Staff accommodation".')
    expect((reply.data!['keys'] as { total: number }).total).toBe(4)
  })

  it('states a type\'s keys with grid_set kind=flatType, refuses none, and keeps them when rooms text is written again', async () => {
    const set = await b.call('grid_set', { plan: 'resort.json', parts: ['suite'], kind: 'flatType', set: { keys: 2 } })
    expect(set.isError, set.text).toBe(false)
    expect((await b.call('grid_schedule', { plan: 'resort.json', of: 'flats' })).text).toContain('Keys: 5 keys in 4 flats')
    const zero = await b.call('grid_set', { plan: 'resort.json', parts: ['suite'], kind: 'flatType', set: { keys: 0 } })
    expect(zero.isError).toBe(true)
    const again = await b.call('grid_write_rooms', { plan: 'resort.json', rooms: RESORT('hotel') })
    expect(again.isError, again.text).toBe(false)
    expect((await b.call('grid_schedule', { plan: 'resort.json', of: 'flats' })).text).toContain('Keys: 5 keys in 4 flats')
  })
})

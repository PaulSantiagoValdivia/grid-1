/**
 * ARE-100: a height limit says what it is measured from (`datum`), read, refused when it is
 * wrong and written back as it was given; every building is a line of the brief of its own.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { parseBrief, briefJson, BriefRefused } from '../brief'
import { briefLines } from '../lines'

const said = { level: 'must', source: 'given', quote: 'fifty feet at most, from the road' } as const

describe('a height limit\'s datum', () => {
  it('reads the road crown at a level and writes it back', () => {
    const brief = parseBrief({ figures: { building_height: { value: 15.24, datum: { from: 'road', level: -0.4 }, ...said } } }, { versionNeeded: false })
    expect(brief.figures[0]!.datum).toEqual({ from: 'road', level: -0.4 })
    expect((briefJson(brief)['figures'] as Record<string, unknown>)['building_height']).toMatchObject({ value: 15.24, datum: { from: 'road', level: -0.4 } })
    const grade = parseBrief({ figures: { building_height: { value: 9, datum: { from: 'grade' }, ...said } } }, { versionNeeded: false })
    expect(grade.figures[0]!.datum).toEqual({ from: 'grade', level: null })
  })

  it('leaves the datum out when none is given, and the brief reads as before', () => {
    const brief = parseBrief({ figures: { building_height: { value: 9, ...said } } }, { versionNeeded: false })
    expect(brief.figures[0]!.datum).toBeUndefined()
    expect((briefJson(brief)['figures'] as Record<string, unknown>)['building_height']).not.toHaveProperty('datum')
  })

  it('refuses a level missing, a level where none is taken, a datum it does not know, and a datum on another figure', () => {
    const parse = (figures: unknown): unknown => parseBrief({ figures }, { versionNeeded: false })
    expect(() => parse({ building_height: { value: 9, datum: { from: 'road' }, ...said } })).toThrow(/figures\.building_height\.datum\.level must be a number of metres/)
    expect(() => parse({ building_height: { value: 9, datum: { from: 'grade', level: 2 }, ...said } })).toThrow(/datum\.level is only for level or road/)
    expect(() => parse({ building_height: { value: 9, datum: { from: 'sea' }, ...said } })).toThrow(/datum\.from must be ground, level, road or grade/)
    expect(() => parse({ plot_coverage: { value: 40, datum: { from: 'grade' }, ...said } })).toThrow(BriefRefused)
  })

  it('gives one line of the brief to each building, each over named', () => {
    const square = (x: number): [number, number][] => [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]]
    const plan = {
      version: '1', units: 'm', walls: [], rooms: [], openings: [],
      floors: [
        { id: 'a0', level: 0, height: 3, outline: square(0) },
        { id: 'b0', level: 0, height: 3, outline: square(20) },
        { id: 'b1', level: 1, height: 3, outline: square(20) },
        { id: 'c0', level: 0, height: 3, outline: square(40) },
        { id: 'c1', level: 1, height: 3, outline: square(40) },
      ],
      buildings: [{ id: 'A', name: 'Block A', floors: ['a0'] }, { id: 'B', name: 'Block B', floors: ['b0', 'b1'] }, { id: 'C', name: 'Block C', floors: ['c0', 'c1'] }],
    } as unknown as FloorPlan
    const brief = parseBrief({ figures: { building_height: { value: 6, ...said } } }, { versionNeeded: false })
    const lines = briefLines(plan, brief).filter((l) => l.wish === 'building_height')
    expect(lines.map((l) => [l.state, /Building height of "[^"]+"/.exec(l.text)?.[0]])).toEqual([
      ['met', 'Building height of "Block A"'],
      ['missed', 'Building height of "Block B"'],
      ['missed', 'Building height of "Block C"'],
    ])
    expect(lines[2]!.text).toContain('not met, 0.50 m over')
  })
})

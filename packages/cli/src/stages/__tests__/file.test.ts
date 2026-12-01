/**
 * CMD-82: the stage file beside the plan, written and read back through the project folder.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { openProject } from '../../fs/projectFiles'
import { isDay, readStages, stagesFileOf, writeStages } from '../file'
import { StagesRefused } from '../model'

const folder = mkdtempSync(join(tmpdir(), 'grid-stages-'))
const project = openProject(folder, folder, 'project')
afterAll(() => rmSync(folder, { recursive: true, force: true }))

describe('the stage file (CMD-82)', () => {
  it('sits beside the plan', () => {
    expect(stagesFileOf('plan.json')).toBe('plan.stages.json')
    expect(stagesFileOf(join('a', 'Option.JSON'))).toBe(join('a', 'Option.stages.json'))
  })

  it('is none until written, then reads back as written', () => {
    expect(readStages(project, 'plan.json')).toBeNull()
    const written = writeStages(project, 'plan.json', [
      { id: 'one', name: 'Phase 1', start: '2027-03-01', end: '2027-06-30', builds: ['w1'], removes: [] },
      { id: 'two', name: 'Phase 2', builds: [], removes: ['w2'] },
    ])
    expect(written).toBe('plan.stages.json')
    const read = readStages(project, 'plan.json')!
    expect(read.stages.map((s) => s.id)).toEqual(['one', 'two'])
    expect(read.stages[0]).toEqual({ id: 'one', name: 'Phase 1', start: '2027-03-01', end: '2027-06-30', builds: ['w1'], removes: [] })
    expect(JSON.parse(readFileSync(join(folder, 'plan.stages.json'), 'utf8')).version).toBe('1')
  })

  it('refuses stages it cannot keep, and a file it cannot read', () => {
    expect(() => writeStages(project, 'plan.json', [{ id: 'one', name: 'A', builds: [], removes: [] }, { id: 'one', name: 'B', builds: [], removes: [] }])).toThrow(/twice/)
    expect(() => writeStages(project, 'plan.json', [{ id: 'one', name: 'A', start: '2027-06-30', end: '2027-03-01', builds: [], removes: [] }])).toThrow(/ends/)
    expect(() => writeStages(project, 'plan.json', [{ id: 'one', name: 'A', start: '2027-02-30', builds: [], removes: [] }])).toThrow(StagesRefused)
    writeFileSync(join(folder, 'broken.stages.json'), '{"version":"2","stages":[]}')
    expect(() => readStages(project, 'broken.json')).toThrow(/version/)
    writeFileSync(join(folder, 'junk.stages.json'), 'not json')
    expect(() => readStages(project, 'junk.json')).toThrow(/not JSON/)
  })

  it('reads a day only as one', () => {
    expect(isDay('2027-03-01')).toBe(true)
    expect(isDay('2027-02-29')).toBe(false)
    expect(isDay('2027-3-1')).toBe(false)
  })
})

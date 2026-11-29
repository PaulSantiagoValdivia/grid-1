/**
 * CMD-60: grid_copy_plan starts an option file from a plan, which the edits then change while the
 * plan stays as it is.
 */
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'
import { twoBedFlat } from './replay/plans'

let b: Bench | undefined
afterEach(() => b?.close())

const call = (name: string, args: Record<string, unknown> = {}): ReturnType<Bench['call']> => b!.call(name, args)
const text = (file: string): string => readFileSync(join(b!.folder, file), 'utf8')
const there = (file: string): boolean => existsSync(join(b!.folder, file))

const BRIEF = { rooms: [{ use: 'bedroom', count: 2, level: 'must', source: 'given', quote: 'two bedrooms' }] }

describe('grid_copy_plan (CMD-60)', () => {
  it('writes the plan file as written to a new file, which an edit then changes alone', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    const plan = text('plan.json')
    const copied = await call('grid_copy_plan', { out: 'option-b.json' })
    expect(copied.isError, copied.text).toBe(false)
    expect(copied.text).toContain('Copied "plan.json" to "option-b.json": 6 rooms on 1 floor.')
    expect(copied.data).toMatchObject({ written: 'option-b.json', from: 'plan.json', name: null, rooms: 6, brief: null })
    expect(text('option-b.json')).toBe(plan)
    const renamed = await call('grid_rename_room', { plan: 'option-b.json', room: 'bed2', name: 'Study' })
    expect(renamed.isError, renamed.text).toBe(false)
    expect(text('plan.json')).toBe(plan)
    expect(text('option-b.json')).toContain('"Study"')
    const compared = await call('grid_compare', { plans: ['plan.json', 'option-b.json'] })
    expect(compared.isError, compared.text).toBe(false)
  })

  it('names the copy with name and changes nothing else', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    const done = await call('grid_copy_plan', { out: 'options/b.json', name: 'Option B' })
    expect(done.isError, done.text).toBe(false)
    expect(done.text).toContain(', named "Option B".')
    const copy = JSON.parse(text('options/b.json')) as Record<string, unknown>
    const plan = JSON.parse(text('plan.json')) as Record<string, unknown>
    expect(copy['name']).toBe('Option B')
    expect({ ...copy, name: plan['name'] }).toEqual(plan)
  })

  it('copies the brief beside the plan, and starts the copy\'s change log with the copy', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    expect((await call('grid_write_brief', { brief: BRIEF })).isError).toBe(false)
    const done = await call('grid_copy_plan', { out: 'option-b.json' })
    expect(done.isError, done.text).toBe(false)
    expect(done.data!['brief']).toBe('option-b.brief.json')
    expect(text('option-b.brief.json')).toBe(text('plan.brief.json'))
    const log = text('option-b.history.jsonl').trim().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>)
    expect(log).toHaveLength(1)
    expect(log[0]).toMatchObject({ tool: 'grid_copy_plan', before: null })
    // The plan's own log is not the copy's.
    expect(there('plan.history.jsonl')).toBe(false)
  })

  it('writes over an earlier copy only with replace, which grid_undo takes back', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    expect((await call('grid_copy_plan', { out: 'option-b.json' })).isError).toBe(false)
    expect((await call('grid_rename_room', { plan: 'option-b.json', room: 'bed2', name: 'Study' })).isError).toBe(false)
    const changed = text('option-b.json')
    const refused = await call('grid_copy_plan', { out: 'option-b.json' })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('"option-b.json" holds a plan already: pass replace=true')
    expect(text('option-b.json')).toBe(changed)
    expect((await call('grid_copy_plan', { out: 'option-b.json', replace: true })).isError).toBe(false)
    expect(text('option-b.json')).toBe(text('plan.json'))
    const undone = await call('grid_undo', { plan: 'option-b.json' })
    expect(undone.isError, undone.text).toBe(false)
    expect(text('option-b.json')).toBe(changed)
  })

  it('refuses the plan itself, a file that is not .json, one of Grid\'s own files and a file that holds no plan, writing nothing', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    writeFileSync(join(b.folder, 'tsconfig.json'), '{"compilerOptions":{}}\n')
    const plan = text('plan.json')
    for (const [out, says] of [
      ['plan.json', 'out is the plan itself'],
      ['option-b.txt', 'out must name a .json file'],
      ['grid.json', ''],
      ['plan.brief.json', ''],
      ['tsconfig.json', ''],
    ] as const) {
      const refused = await call('grid_copy_plan', { out, replace: true })
      expect(refused.isError, out).toBe(true)
      expect(refused.text, out).toContain(says)
      expect(refused.text, out).toMatch(/[Nn]othing (was|is) written/)
    }
    expect(text('plan.json')).toBe(plan)
    expect(text('tsconfig.json')).toBe('{"compilerOptions":{}}\n')
    expect(there('option-b.txt')).toBe(false)
    expect(there('plan.brief.json')).toBe(false)
    const missing = await call('grid_copy_plan', { plan: 'none.json', out: 'b.json' })
    expect(missing.isError).toBe(true)
    expect(there('b.json')).toBe(false)
  })
})

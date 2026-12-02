import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { Readable } from 'stream'
import { afterAll, describe, expect, it } from 'vitest'
import { runGrid } from '../main'

/** `grid batch` (CMD-98): tool calls read from standard input, one JSON line each. */

const flat = resolve(__dirname, '../../../../floorplan/fixtures/edits/flat-v00.json')
const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-batch-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, 'plan.json'), readFileSync(flat))
  return dir
}

async function batch(dir: string, input: string | undefined, ...args: string[]): Promise<{ status: number; answers: Array<Record<string, unknown>>; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(['batch', ...args], {
    stdout: (data) => (out += typeof data === 'string' ? data : Buffer.from(data).toString('utf8')),
    stderr: (text) => (err += text),
    stdoutIsTerminal: false,
    cwd: dir,
    ...(input === undefined ? {} : { stdin: Readable.from([input]) }),
  })
  return { status, answers: out.split('\n').filter((line) => line !== '').map((line) => JSON.parse(line) as Record<string, unknown>), err }
}

describe('grid batch', () => {
  it('answers each call on a line of its own, in order, with the id given', async () => {
    const dir = project()
    const input = [
      JSON.stringify({ tool: 'grid_areas', id: 'first' }),
      '',
      JSON.stringify({ tool: 'grid_describe', arguments: {}, id: 2 }),
    ].join('\n')
    const ran = await batch(dir, input)
    expect(ran.status).toBe(0)
    expect(ran.answers.map((a) => [a['line'], a['id'], a['tool'], a['ok']])).toEqual([[1, 'first', 'grid_areas', true], [2, 2, 'grid_describe', true]])
    expect(String(ran.answers[0]!['text'])).not.toBe('')
  })

  it('goes on after a call that is refused or a line that is no call, and exits 1', async () => {
    const dir = project()
    const input = ['not json', '[1]', JSON.stringify({ tool: 'grid_nothing' }), JSON.stringify({ tool: 'grid_areas' })].join('\n')
    const ran = await batch(dir, input)
    expect(ran.status).toBe(1)
    expect(ran.answers.map((a) => a['ok'])).toEqual([false, false, false, true])
    expect(ran.answers.map((a) => a['line'])).toEqual([1, 2, 3, 4])
  })

  it('lets a later line see what an earlier one changed', async () => {
    const dir = project()
    const before = readFileSync(join(dir, 'plan.json'), 'utf8')
    const input = [JSON.stringify({ tool: 'grid_copy_plan', arguments: { out: 'option-b.json' } }), JSON.stringify({ tool: 'grid_areas', arguments: { plan: 'option-b.json' } })].join('\n')
    const ran = await batch(dir, input)
    expect(ran.answers.map((a) => a['ok'])).toEqual([true, true])
    expect(readFileSync(join(dir, 'option-b.json'), 'utf8')).toBe(before)
  })

  it('takes only the tool groups --tools names', async () => {
    const dir = project()
    const ran = await batch(dir, JSON.stringify({ tool: 'grid_copy_plan', arguments: { out: 'x.json' } }), '--tools', 'areas')
    expect(ran.answers[0]!['ok']).toBe(false)
  })

  it('refuses a command line with no standard input or with arguments', async () => {
    const dir = project()
    expect((await batch(dir, undefined)).status).toBe(2)
    const extra = await batch(dir, '', 'plan.json')
    expect(extra.status).toBe(2)
    expect(extra.err).toContain('batch takes no arguments')
  })
})

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { runGrid } from '../main'

/** `grid copy` (CMD-60): the tool server's grid_copy_plan as a command, run through `runGrid`. */

const flat = resolve(__dirname, '../../../../floorplan/fixtures/edits/flat-v00.json')
const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-copy-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, 'plan.json'), readFileSync(flat))
  return dir
}

async function grid(dir: string, ...args: string[]): Promise<{ status: number; out: string; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(args, {
    stdout: (data) => (out += typeof data === 'string' ? data : Buffer.from(data).toString('utf8')),
    stderr: (text) => (err += text),
    stdoutIsTerminal: false,
    cwd: dir,
  })
  return { status, out, err }
}

describe('grid copy', () => {
  it('copies the project\'s plan to --out, which grid edit then changes alone', async () => {
    const dir = project()
    const plan = readFileSync(join(dir, 'plan.json'), 'utf8')
    const ran = await grid(dir, 'copy', '--out', 'option-b.json')
    expect(ran.err).toBe('')
    expect(ran.status).toBe(0)
    expect(ran.out).toMatch(/^Copied "plan\.json" to "option-b\.json": \d+ rooms on 1 floor\./)
    expect(readFileSync(join(dir, 'option-b.json'), 'utf8')).toBe(plan)
    const edited = await grid(dir, 'edit', 'rename', 'option-b.json', '--room', 'bed2', '--name', 'Study')
    expect(edited.status, edited.err).toBe(0)
    expect(readFileSync(join(dir, 'plan.json'), 'utf8')).toBe(plan)
  })

  it('refuses a plan already at --out unless --replace, and is grid edit copy too', async () => {
    const dir = project()
    expect((await grid(dir, 'copy', 'plan.json', '--out', 'b.json')).status).toBe(0)
    const again = await grid(dir, 'copy', '--out', 'b.json')
    expect(again.status).toBe(1)
    expect(again.err).toContain('pass replace=true')
    const json = await grid(dir, 'edit', 'copy', '--out', 'b.json', '--replace', '--name', 'Option B', '--json')
    expect(json.status, json.err).toBe(0)
    expect(JSON.parse(json.out)).toMatchObject({ written: 'b.json', from: 'plan.json', name: 'Option B' })
  })

  it('needs --out, and says its usage with --help', async () => {
    const dir = project()
    const help = await grid(dir, 'copy', '--help')
    expect(help.status).toBe(0)
    expect(help.out).toContain('grid copy [<plan.json>] [options]')
    expect(help.out).toContain('--out')
    const none = await grid(dir, 'copy')
    expect(none.status).toBe(2)
    expect(none.err).toContain('out')
    expect(existsSync(join(dir, 'plan.history.jsonl'))).toBe(false)
  })
})

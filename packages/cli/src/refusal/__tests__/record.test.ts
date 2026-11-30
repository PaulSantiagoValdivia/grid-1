/**
 * MSG-40: every refusal carries a record a program reads without parsing the sentence:
 * `{ code, message, line, ids, fix, retryable }`, as `structuredContent.error` from the tool
 * server and as `{ "error": ... }` on standard output from a command run with `--json`.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runGrid } from '../../command/main'
import { UsageError } from '../../command/options'
import { PlanRefused } from '../../command/plan'
import { RoomsRefused } from '../../command/write'
import { EditRefused } from '../../edit/refused'
import { PlanBusy } from '../../edit/revision'
import { RevisionRefused } from '../../mcp/revisions'
import { ToolRefusal } from '../../mcp/toolkit'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { REFUSAL_CODES, refusalRecord, type RefusalRecord } from '../record'

const ROOMS = ['room living "Living room" living 4.4 x 4.2', 'room kitchen "Kitchen" kitchen 4.4 x 3.0 north of living', 'door d1 between kitchen and living, centred, 0.8 wide'].join('\n')

describe('the record of a refusal', () => {
  it('gives a refusal with no code of its own the code of its kind', () => {
    expect(refusalRecord(new UsageError('x'), 'x').code).toBe('call/usage')
    expect(refusalRecord(new PlanRefused('x'), 'x').code).toBe('call/plan-not-read')
    expect(refusalRecord(new ToolRefusal('x'), 'x').code).toBe('call/refused')
    expect(refusalRecord(new ToolRefusal('x'), 'x', 'call/arguments').code).toBe('call/arguments')
    expect(refusalRecord(new RevisionRefused('x'), 'x').code).toBe('call/revision')
  })

  it('keeps a code the refusal carries, and the code of the refusal it was made from', () => {
    expect(refusalRecord(new RoomsRefused('rooms/syntax', 'x'), 'x').code).toBe('rooms/syntax')
    const edit = new ToolRefusal('Room "k1" has no wall on its north side. Nothing was written.', { cause: new EditRefused('Room "k1" has no wall on its north side.') })
    expect(refusalRecord(edit, edit.message)).toMatchObject({ code: 'edit/refused', ids: ['k1'], retryable: false })
  })

  it('says a plan busy with another change may be sent again, and nothing else', () => {
    const busy = new RevisionRefused('busy', { cause: new PlanBusy('busy') })
    expect(refusalRecord(busy, 'busy')).toMatchObject({ code: 'call/busy', retryable: true })
    const retryable = Object.entries(REFUSAL_CODES).filter(([, code]) => code.retryable).map(([name]) => name)
    expect(retryable).toEqual(['call/busy'])
  })

  it('takes the line a refusal carries, else the one its message names', () => {
    expect(refusalRecord(new RoomsRefused('rooms/syntax', 'x', [], 4), 'x').line).toBe(4)
    expect(refusalRecord(new ToolRefusal('x'), 'This IFC file cannot be read at line 12: no end.').line).toBe(12)
    expect(refusalRecord(new ToolRefusal('x'), 'x').line).toBeNull()
  })

  it('names the ids after a part\'s word, never a note in brackets or free text', () => {
    const message = 'The room named is not a room of this plan. Its nearest rooms: "living" ("Living room"), "kitchen" ("Kitchen") and 2 more. levels takes two levels, "low high".'
    expect(refusalRecord(new ToolRefusal(message), message).ids).toEqual(['living', 'kitchen'])
    expect(refusalRecord(new ToolRefusal('x'), 'The wall named is not in this plan. The nearest known id is "w3".').ids).toEqual(['w3'])
  })

  it('gives the message\'s own instruction as the fix, else its code\'s', () => {
    expect(refusalRecord(new ToolRefusal('x'), 'labels needs one name per plan. Pass one for each.').fix).toBe('Pass one for each.')
    const plain = refusalRecord(new PlanRefused('x'), 'There is no file "a.json".')
    expect(plain.fix).toMatch(/^Run grid_check/)
  })
})

describe('through the tool server', () => {
  let b: Bench
  beforeEach(() => {
    b = bench({})
  })
  afterEach(() => b.close())

  const recordOf = (reply: { isError: boolean; text: string; data?: Record<string, unknown> }): RefusalRecord => {
    expect(reply.isError, reply.text).toBe(true)
    const record = reply.data?.['error'] as RefusalRecord
    expect(record.message).toBe(reply.text)
    expect(Object.keys(record).sort()).toEqual(['code', 'fix', 'ids', 'line', 'message', 'retryable'])
    return record
  }

  it('codes an argument the tool does not take', async () => {
    expect(recordOf(await b.call('grid_check', { plan: 'plan.json', colour: 'red' }))).toMatchObject({ code: 'call/arguments', line: null, retryable: false })
  })

  it('codes a plan that is not there', async () => {
    expect(recordOf(await b.call('grid_check', { plan: 'missing.json' })).code).toBe('call/plan-not-read')
  })

  it('keeps the rooms text\'s code and the line it is about', async () => {
    const record = recordOf(await b.call('grid_write_rooms', { plan: 'home.json', rooms: `${ROOMS}\nroom attic "Attic" storage 3 x` }))
    expect(record.code).toMatch(/^rooms\//)
    expect(record.line).toBe(4)
  })

  it('codes a room the plan does not have, naming the nearest', async () => {
    expect((await b.call('grid_write_rooms', { plan: 'home.json', rooms: ROOMS })).isError).toBe(false)
    const record = recordOf(await b.call('grid_rename_room', { plan: 'home.json', room: 'kitchn', name: 'Cook' }))
    expect(record).toMatchObject({ code: 'call/not-in-plan', retryable: false })
    expect(record.ids).toContain('kitchen')
  })
})

describe('through the command, with --json', () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'grid-refusal-'))
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  async function run(argv: string[]): Promise<{ code: number; out: string; err: string }> {
    let out = ''
    let err = ''
    const code = await runGrid(argv, { stdout: (data) => { out += String(data) }, stderr: (text) => { err += text }, stdoutIsTerminal: false, cwd: dir })
    return { code, out, err }
  }

  it('prints a refusal\'s record on standard output, and keeps its line on standard error', async () => {
    const done = await run(['check', 'missing.json', '--json'])
    expect(done.code).toBe(1)
    expect(done.err).toMatch(/^grid: /)
    const record = (JSON.parse(done.out) as { error: RefusalRecord }).error
    expect(record).toMatchObject({ code: 'call/plan-not-read', line: null, retryable: false })
    expect(`grid: ${record.message}\n`).toBe(done.err)
  })

  it('codes a command line it does not take', async () => {
    writeFileSync(join(dir, 'plan.json'), '{}')
    const done = await run(['check', 'plan.json', '--json', '--colour', 'red'])
    expect(done.code).toBe(2)
    expect((JSON.parse(done.out) as { error: RefusalRecord }).error.code).toBe('call/usage')
  })

  it('prints nothing on standard output without --json', async () => {
    const done = await run(['check', 'missing.json'])
    expect(done.code).toBe(1)
    expect(done.out).toBe('')
  })
})

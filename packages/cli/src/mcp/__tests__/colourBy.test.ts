import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { openProject } from '../../fs/projectFiles'
import { GRID_TOOLS } from '../serveTools'
import { readArgs } from '../toolkit'

/** VEW-99: colour by a fact takes the person's colours. */

const sample = resolve(__dirname, '../../../fixtures/two-bed-flat.json')
const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

function context() {
  const dir = mkdtempSync(join(tmpdir(), 'grid-colour-by-'))
  made.push(dir)
  const plan = JSON.parse(readFileSync(sample, 'utf8'))
  const rooms = plan.rooms as { properties?: Record<string, unknown> }[]
  rooms.forEach((room, i) => {
    room.properties = { availability: ['available', 'Reserved', 'sold'][i % 3] }
  })
  writeFileSync(join(dir, 'plan.json'), JSON.stringify(plan))
  return { project: openProject(dir, dir) }
}

const view = GRID_TOOLS.find((t) => t.name === 'grid_view')!
const run = async (args: Record<string, unknown>) => (await view.run(readArgs(view, { kind: 'plan', format: 'svg', ...args }), context() as never)) as { text: string }

describe('grid_view colours', () => {
  it('draws and keys each value in the colour given, whatever its letter case', async () => {
    const answer = await run({ colour: 'availability', colours: { available: 'green', reserved: 'amber', sold: '#d00' } })
    expect(answer.text).toContain('#2e9e4f')
    expect(answer.text).toContain('#f2a900')
    expect(answer.text).toContain('#dd0000')
    expect(answer.text).toContain('Your colours were used')
    expect(answer.text).not.toContain('Left to Grid')
  })

  it('says which values keep Grid\'s own colour and which asked values no part has', async () => {
    const answer = await run({ colour: 'availability', colours: { available: 'green', void: 'red' } })
    expect(answer.text).toContain('Left to Grid\'s own colours')
    expect(answer.text).toContain('"void"')
  })

  it('refuses a colour it does not know, and colours with no fact to colour by', async () => {
    await expect(run({ colour: 'availability', colours: { sold: 'mauve-ish' } })).rejects.toThrow(/not a colour Grid knows/)
    await expect(run({ colours: { sold: 'red' } })).rejects.toThrow(/colours goes with colour/)
  })
})

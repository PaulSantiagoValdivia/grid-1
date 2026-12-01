import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runGrid } from '../main'

/** VEW-111: grid draw --3d takes --from, --tilt and --distance. */

const sample = resolve(__dirname, '../../../fixtures/two-floor-house.json')
let dir: string
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'grid-draw-camera-'))
  writeFileSync(join(dir, 'house.json'), readFileSync(sample))
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

async function grid(...args: string[]): Promise<{ status: number; err: string }> {
  let err = ''
  const status = await runGrid(args, { stdout: () => undefined, stderr: (text) => (err += text), stdoutIsTerminal: true, cwd: dir })
  return { status, err }
}
const bytes = (name: string): Buffer => readFileSync(join(dir, name))

describe('grid draw --3d: the camera options', () => {
  it('draws a different picture for each option', async () => {
    const runs: [string, string[]][] = [
      ['base.png', []],
      ['above.png', ['--from', 'above']],
      ['west.png', ['--from', 'west']],
      ['tilt.png', ['--tilt', '60']],
      ['far.png', ['--distance', '40']],
    ]
    for (const [name, extra] of runs) expect((await grid('draw', 'house.json', '--3d', ...extra, '--out', name)).status).toBe(0)
    const seen = new Set(runs.map(([name]) => bytes(name).toString('base64')))
    expect(seen.size).toBe(runs.length)
  })

  it('takes the floor cut away with a camera', async () => {
    const run = await grid('draw', 'house.json', '--3d', '--from', 'above', '--floor', 'ground', '--out', 'cut.png')
    expect(run.status).toBe(0)
    expect(bytes('cut.png').subarray(1, 4).toString('latin1')).toBe('PNG')
  })

  it('refuses a side that is not one, naming it', async () => {
    const run = await grid('draw', 'house.json', '--3d', '--from', 'sideways', '--out', 'x.png')
    expect(run.status).toBe(2)
    expect(run.err).toContain('--from')
    expect(run.err).toContain('above')
  })

  it('refuses a tilt that is not a number and a distance of 0 or less', async () => {
    expect((await grid('draw', 'house.json', '--3d', '--tilt', 'steep', '--out', 'x.png')).err).toContain('--tilt takes a number')
    expect((await grid('draw', 'house.json', '--3d', '--distance', '0', '--out', 'x.png')).err).toContain('--distance takes metres above 0')
  })

  it('refuses a tilt past what a camera may, as grid_view does', async () => {
    const run = await grid('draw', 'house.json', '--3d', '--tilt', '120', '--out', 'x.png')
    expect(run.status).toBe(2)
    expect(run.err).toContain('tilts the camera')
  })

  it('refuses the options without --3d and with --view', async () => {
    const plain = await grid('draw', 'house.json', '--from', 'above', '--out', 'x.svg')
    expect(plain.status).toBe(2)
    expect(plain.err).toContain('add --3d')
    const view = await grid('draw', 'house.json', '--view', 'front', '--tilt', '20', '--out', 'x.png')
    expect(view.status).toBe(2)
    expect(view.err).toContain('--view')
  })
})

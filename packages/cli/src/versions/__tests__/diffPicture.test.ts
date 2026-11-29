import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { openProject } from '../../fs/projectFiles'
import { bench } from '../../mcp/__tests__/replay/harness'
import { diffPictureTold, diffSince, diffText } from '../diff'
import { setMarker } from '../markers'

/**
 * CMD-61: the diff picture is told what the answer says: what it was compared with and when, the
 * changes and the issues by the numbers the answer gives them, and the plan's turn; a plan only
 * mirrored is drawn.
 */
const FIXTURES = resolve(__dirname, '../../../../floorplan/fixtures')
const flat = readFileSync(join(FIXTURES, 'two-bed-flat.json'), 'utf8')
const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-diff-picture-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, 'plan.json'), flat)
  return dir
}

describe('what the diff picture is told (CMD-61)', () => {
  it('numbers the changes and the issues as the answer does, and names the marker and when it was set', () => {
    const dir = project()
    const p = openProject(dir, dir)
    setMarker(p, 'plan.json', 'start', flat, '2026-11-26T10:00:00Z')
    const plan = JSON.parse(flat) as { rooms: { id: string; name: string }[]; openings: { id: string; width: number }[] }
    plan.rooms.find((r) => r.id === 'bed2')!.name = 'Study'
    plan.openings.find((o) => o.id === 'door-bed1')!.width = 0.9
    writeFileSync(join(dir, 'plan.json'), JSON.stringify(plan))
    const run = diffSince(p, 'plan.json', 'start')
    const told = diffPictureTold(run, undefined, 'ground')
    expect(told.heading).toEqual({ since: { kind: 'marker', name: 'start', at: '2026-11-26 10:00 UTC' }, to: null })
    expect(told.turn).toBeNull()
    const text = diffText(run, 'all')
    const changes = told.changes!.lines
    expect(changes.length).toBeGreaterThan(0)
    // Each line by the number the answer gives it.
    for (const line of changes) expect(text).toContain(`  ${line.number}. ${line.text}`)
    expect(changes.some((line) => line.text.includes('"Study"') && line.entities.some((e) => e.type === 'room' && e.id === 'bed2'))).toBe(true)
    for (const issue of told.issues!.lines) expect(text).toContain(`  ${issue.number}. ${issue.text}`)
  })

  it('draws a plan only mirrored, with the mirror said, where it drew nothing before', async () => {
    const b = bench({ 'plan.json': JSON.parse(flat) as unknown })
    try {
      expect((await b.call('grid_mark_start', {})).isError).toBe(false)
      expect((await b.call('grid_mirror', { how: 'left-right' })).isError).toBe(false)
      const reply = await b.call('grid_diff', {})
      expect(reply.isError, reply.text).toBe(false)
      expect(reply.text).toContain('Changes: none.')
      expect(reply.image).toBe(true)
      expect(reply.text).toContain('titled with the plan, the floor and the version compared with')
      expect(reply.data).toMatchObject({ turn: { id: 'mirror-left-right' }, picture: { floor: 'ground' } })
    } finally {
      b.close()
    }
  })
})

/**
 * VEW-110: the preview page with its 3D drawn in the page (jsdom, with a stand-in for WebGL), over
 * the real tools: it asks for the model, draws it with no picture, turns it with no call for a
 * drawing, selects by the plan id a click on the model meets, cuts at a floor, and writes the
 * camera the person left it at, which the agent reads.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { JSDOM } from 'jsdom'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { previewPageHtml, previewPageMain, type PreviewCallResult, type PreviewPageHandle } from '@ongrid/viewer/src/page/previewPage'
import { live3dMain } from '@ongrid/viewer/src/page/live3d'
import { fakeWebgl, idColour, type FakeWebgl } from '@ongrid/viewer/src/page/__tests__/fakeWebgl'
import { twoFloorHouse } from '@ongrid/floorplan/test-support/plans'
import { openProject } from '../../fs/projectFiles'
import { handleLine } from '../../mcp/protocol'
import { projectTools } from '../../mcp/serveTools'

let folder: string
let page: JSDOM
let handle: PreviewPageHandle
let fake: FakeWebgl
const asked: Array<{ args: Record<string, unknown>; result: PreviewCallResult }> = []

async function tool(name: string, args: Record<string, unknown>): Promise<PreviewCallResult> {
  const line = await handleLine(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }), projectTools(openProject(folder, folder, 'project')))
  return (JSON.parse(line as string) as { result: PreviewCallResult }).result
}

async function until(what: string, test: () => boolean, limit = 8000): Promise<void> {
  const start = Date.now()
  while (!test()) {
    if (Date.now() - start > limit) throw new Error(`The page did not reach this in ${limit} ms: ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

const $ = (id: string): HTMLElement => page.window.document.getElementById(id)!
const pointer = (type: string, x: number, y: number): void => {
  $('plan3dlive').dispatchEvent(new page.window.MouseEvent(type, { clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1, bubbles: true }))
}
const model = (): { parts: Array<{ id: string | null; kind: string }> } => {
  const answer = asked.map((a) => a.result.structuredContent?.['drawing'] as { model?: { parts: Array<{ id: string | null; kind: string }> } } | null | undefined).find((d) => d?.model)
  return answer!.model!
}

beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'grid-live-'))
  writeFileSync(join(folder, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(folder, 'plan.json'), JSON.stringify(twoFloorHouse()))
  page = new JSDOM(previewPageHtml(), { runScripts: 'outside-only', pretendToBeVisual: true })
  fake = fakeWebgl()
  Object.assign(page.window, { WebGLRenderingContext: function WebGLRenderingContext() {} })
  page.window.HTMLCanvasElement.prototype.getContext = (() => fake.gl) as unknown as HTMLCanvasElement['getContext']
  page.window.document.body.setAttribute('data-grid-plan', 'plan.json')
  handle = previewPageMain(page.window as unknown as Window & typeof globalThis, async (name, args) => {
    const result = await tool(name, { plan: 'plan.json', ...args })
    asked.push({ args, result })
    return result
  }, live3dMain)
  await until('the 2D drawing', () => page.window.document.querySelector('#plan2d svg') !== null)
}, 30_000)

afterAll(() => {
  handle?.stop()
  page?.window.close()
  rmSync(folder, { recursive: true, force: true })
})

describe('the preview page drawing the model itself (VEW-110)', { timeout: 20_000 }, () => {
  it('asks for the model, and draws it in the page with no picture', async () => {
    expect(asked[0]!.args['model']).toBe(true)
    $('view-3d').click()
    await until('the model drawn', () => !$('plan3dlive').hidden)
    const answer = asked.at(-1)!.result
    expect(answer.content?.some((c) => c.type === 'image')).toBe(false)
    expect($('plan3d').hidden).toBe(true)
    expect($('walk').hidden).toBe(false)
    // Every floor, uncut, heads the floor list.
    const options = [...(page.window.document.getElementById('floor') as HTMLSelectElement).options].map((o) => o.textContent)
    expect(options[0]).toBe('All floors')
    // Drawn on the next frame.
    await until('a frame drawn', () => fake.draws() > 0)
  })

  it('selects the part a click on the model meets, by its plan id, and the agent reads it', async () => {
    fake.pixel = idColour(model().parts.findIndex((p) => p.id === 'study'))
    pointer('pointerdown', 30, 30)
    pointer('pointerup', 30, 30)
    await until('the selection written', () => asked.some((a) => a.args['select'] === 'study'))
    const written = asked.find((a) => a.args['select'] === 'study')!
    expect(written.result.structuredContent!['drawing']).toBeNull()
    const read = await tool('grid_preview', { plan: 'plan.json' })
    expect(read.structuredContent!['selected']).toMatchObject({ id: 'study', kind: 'room' })
  })

  it('turns the model in the page and writes the camera, drawing nothing again on the server', async () => {
    const before = (await tool('grid_preview', { plan: 'plan.json' })).structuredContent!['camera'] as { bearing: number }
    const calls = asked.length
    pointer('pointerdown', 100, 100)
    pointer('pointermove', 160, 100)
    pointer('pointerup', 160, 100)
    await until('the camera written', () => asked.slice(calls).some((a) => a.args['camera'] !== undefined))
    const written = asked.slice(calls).find((a) => a.args['camera'] !== undefined)!
    expect(written.result.structuredContent!['drawing']).toBeNull()
    expect(written.result.content?.some((c) => c.type === 'image')).toBe(false)
    const after = (await tool('grid_preview', { plan: 'plan.json' })).structuredContent!['camera'] as { bearing: number }
    expect(((after.bearing - before.bearing + 540) % 360) - 180).toBeCloseTo(-24, 3)
  })

  it('cuts the model at the floor chosen, and shows every floor again', async () => {
    const pick = page.window.document.getElementById('floor') as HTMLSelectElement
    const count = (): number => {
      fake.clear()
      pointer('pointerdown', 5, 5)
      pointer('pointerup', 5, 5)
      return fake.draws()
    }
    fake.pixel = [0, 0, 0, 0]
    pick.value = 'ground'
    pick.dispatchEvent(new page.window.Event('change'))
    await until('the floor written', () => asked.some((a) => a.args['floor'] === 'ground'))
    await handle.synced()
    const cut = count()
    pick.value = ''
    pick.dispatchEvent(new page.window.Event('change'))
    const whole = count()
    expect(cut).toBeLessThan(whole)
    expect(whole).toBe(model().parts.length)
  })
})

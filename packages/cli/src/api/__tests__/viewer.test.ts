/**
 * VEW-110: `planViewer`, the plan as one page a developer embeds: every floor's drawing with its
 * `data-id`s and the model the page draws in 3D, in the page's own `static` mode, which answers
 * its calls itself and posts each selection to the page it is in.
 */
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import { twoFloorHouse } from '@ongrid/floorplan/test-support/plans'
import { planViewer } from '../index'

const dataOf = (html: string): Record<string, unknown> => {
  const dom = new JSDOM(html)
  const data = JSON.parse(dom.window.document.getElementById('grid-viewer-data')!.textContent!) as Record<string, unknown>
  dom.window.close()
  return data
}

async function until(what: string, test: () => boolean, limit = 5000): Promise<void> {
  const start = Date.now()
  while (!test()) {
    if (Date.now() - start > limit) throw new Error(`The page did not reach this in ${limit} ms: ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

describe('planViewer (VEW-110)', () => {
  it('writes the plan as one page: each floor\'s drawing with data-ids, the model and its camera, calling nothing', () => {
    const result = planViewer(twoFloorHouse(), { floor: 'first', title: 'House <A>' })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.html).toContain('data-grid-mode="static"')
    expect(result.html).toContain('<title>House &lt;A&gt;</title>')
    expect(result.html).not.toMatch(/<script[^>]+src=|<link[^>]+href=/)
    const data = dataOf(result.html)
    expect((data['floors'] as Array<{ id: string }>).map((f) => f.id)).toEqual(['first', 'ground'])
    const drawings = data['drawings'] as Record<string, { svg: string }>
    expect(drawings['first']!.svg).toContain('data-id="study"')
    expect(drawings['ground']!.svg).toContain('data-id="kitchen"')
    const model = data['model'] as { parts: Array<{ id: string | null }> }
    expect(model.parts.some((p) => p.id === 'study')).toBe(true)
    expect(data['camera']).toMatchObject({ distance: expect.any(Number) })
  })

  it('selects a part clicked on the drawing and posts the selection to the page it is in', async () => {
    const result = planViewer(twoFloorHouse())
    if (!result.ok) throw new Error('not written')
    const posted: unknown[] = []
    const dom = new JSDOM(result.html, {
      runScripts: 'dangerously',
      pretendToBeVisual: true,
      beforeParse(window) {
        Object.defineProperty(window, 'parent', { value: { postMessage: (message: unknown) => posted.push(message) } })
      },
    })
    try {
      const doc = dom.window.document
      await until('the drawing', () => doc.querySelector('#plan2d svg') !== null)
      doc.querySelector('#plan2d [data-part="room"][data-id="kitchen"]')!.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
      await until('the selection posted', () => posted.length > 0)
      expect(posted[0]).toEqual({ type: 'grid-viewer/selection', selection: [{ id: 'kitchen', kind: 'room', name: 'Kitchen', floor: 'ground' }] })
      await until('the selection drawn', () => doc.querySelector('#plan2d [data-part="room"][data-id="kitchen"]')!.classList.contains('grid-sel'))
      // Another floor's drawing comes from the page itself.
      const pick = doc.getElementById('floor') as HTMLSelectElement
      pick.value = 'first'
      pick.dispatchEvent(new dom.window.Event('change'))
      await until('the first floor', () => doc.querySelector('#plan2d [data-id="study"]') !== null)
      // jsdom has no WebGL: the 3D view is not offered.
      expect(doc.getElementById('view-3d')!.hidden).toBe(true)
    } finally {
      dom.window.close()
    }
  })

  it('returns a plan it cannot read as the refusal record', () => {
    const result = planViewer('{"rooms": 3}')
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toMatch(/^call\//)
  })
})

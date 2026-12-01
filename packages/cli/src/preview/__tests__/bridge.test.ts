/**
 * VEW-110: the documented bridge for hosting the preview page ("Hosting the preview page yourself"
 * in docs/tool-server.md) names every message the page sends and reads, and none it does not.
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { previewPageMain } from '@ongrid/viewer/src/page/previewPage'

const repo = resolve(__dirname, '../../../../..')
const page = readFileSync(join(repo, 'docs', 'tool-server.md'), 'utf8')
const start = page.indexOf('\n### Hosting the preview page yourself\n')
const section = page.slice(start, page.indexOf('\n## ', start + 4))
const script = previewPageMain.toString()

/** The messages of the bridge, `ui/...` and the standard's own, as quoted in a text. */
const messages = (text: string, quote: string): Set<string> => new Set([...text.matchAll(new RegExp(`${quote}((?:ui/[a-z/-]+)|tools/call|ping)${quote}`, 'g'))].map((m) => m[1]!))

describe('the bridge for hosting the preview page (VEW-110)', () => {
  it('is documented', () => {
    expect(start).toBeGreaterThan(0)
  })

  it('names exactly the messages the page sends and reads', () => {
    const documented = messages(section, '`')
    // The script's quotes are whatever its build left: either kind.
    const used = messages(script, '[\'"`]')
    expect([...documented].sort()).toEqual([...used].sort())
  })
})

import { describe, expect, it } from 'vitest'
import { flat } from '@ongrid/floorplan/test-support/plans'
import { routeHead } from '@ongrid/floorplan/rooms'
import type { FloorPlan, SketchItem } from '@ongrid/floorplan/types/floorplan'
import { planToSvg } from '../planSvg'
import { flowLook } from '../writing'

/**
 * CMD-99: a named flow (a route whose category is `flow-<kind>`) is drawn in its kind's own line,
 * colour and dash, with its arrowhead, and keyed by its kind; any other route stays a soft sketch
 * line.
 */
const tags = (svg: string, part: string): string[] =>
  [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])

function route(id: string, category: string, shaft: [number, number][]): SketchItem {
  return { id, kind: 'line', category, points: [...shaft, ...routeHead(shaft)!.map((p): [number, number] => [p[0], p[1]])] }
}

function withFlows(): FloorPlan {
  return {
    ...flat(),
    sketch: [
      route('clean-in', 'flow-clean', [[1, 1], [5, 1], [5, 3]]),
      route('dirty-out', 'flow-dirty', [[5, 3.5], [1, 3.5]]),
      route('exit', 'route', [[2, 2], [2, -1]]),
    ],
  }
}

describe('named flows on the 2D picture', () => {
  it('draws each flow in its kind\'s colour and dash, and any other route as a sketch line', () => {
    const svg = planToSvg(withFlows())
    const flows = tags(svg, 'flow')
    expect(flows).toHaveLength(2)
    expect(flows[0]).toContain(`stroke="${flowLook('clean').colour}"`)
    expect(flows[0]).not.toContain('stroke-dasharray')
    expect(flows[1]).toContain(`stroke="${flowLook('dirty').colour}"`)
    expect(flows[1]).toContain('stroke-dasharray')
    expect(flowLook('clean').colour).not.toBe(flowLook('dirty').colour)
    expect(tags(svg, 'sketch')).toHaveLength(1)
  })

  it('keys each kind of flow by its kind', () => {
    const svg = planToSvg(withFlows())
    expect(svg).toContain('>clean flow<')
    expect(svg).toContain('>dirty flow<')
    expect(svg).not.toContain('>flow-clean<')
  })

  it('gives a kind of its own a look of its own', () => {
    expect(flowLook('decontamination')).toEqual(flowLook('anything'))
    expect(flowLook('decontamination').dash.length).toBeGreaterThan(0)
  })
})

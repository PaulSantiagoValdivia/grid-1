/**
 * CNT-67: the set-out marks on a floor plan: each fixture's centre line and its dimensions from the
 * wall faces, as the core sets them out; furniture has none.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { pictureToSvg, planPicture } from '../planSvg'

type Raw = Record<string, unknown>
const wall = (id: string, start: number[], end: number[]): Raw => ({ id, start, end, thickness: 0.2, kind: 'exterior', height: 2.6 })

/** A bathroom whose inside faces run from 0.1,0.1 to 2.9,2.4, with a WC against its south face and a chair. */
const bathroom = (): FloorPlan =>
  parseFloorPlan({
    walls: [wall('s', [0, 0], [3, 0]), wall('e', [3, 0], [3, 2.5]), wall('n', [3, 2.5], [0, 2.5]), wall('w', [0, 2.5], [0, 0])],
    rooms: [{ id: 'bath', name: 'Bathroom', boundary: ['s', 'e', 'n', 'w'] }],
    items: [
      { id: 'wc', kind: 'toilet', at: [0.6, 0.425], size: [0.4, 0.65], height: 0.8 },
      { id: 'seat', kind: 'chair', at: [2.2, 1.5], size: [0.45, 0.5], height: 0.9 },
    ],
  })

describe('set-out marks', () => {
  it('draws a fixture\'s centre line and its two dimensions from the wall faces, and none for furniture', () => {
    const svg = pictureToSvg(planPicture(bathroom(), { marks: { setOut: true } }))
    expect(svg).toContain('data-part="setout-mark" data-id="wc"')
    expect(svg).not.toContain('data-id="seat" pointer-events')
    expect(svg).toContain('data-part="setout-centre-line"')
    expect(svg).toMatch(/data-part="setout-dimension" data-measures="centre" data-wall="w" data-value="0\.5"/)
    expect(svg).toMatch(/data-part="setout-dimension" data-measures="front" data-wall="s" data-value="0\.65"/)
  })

  it('draws none when the set-out is not asked for', () => {
    expect(pictureToSvg(planPicture(bathroom()))).not.toContain('setout-mark')
  })
})

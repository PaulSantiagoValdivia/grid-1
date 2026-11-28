/**
 * VEW-90: columns in the section and elevation pictures. The section paints a column the line
 * cuts inside the solid cut and a column beyond as a seen face; the elevation paints a column that
 * stands clear of the walls as a face of its own, named by its column.
 */
import { describe, expect, it } from 'vitest'
import { openOffice } from '@ongrid/floorplan/test-support/columns'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SectionLine } from '@ongrid/floorplan/geometry'
import { facadeToSvg } from '../facade'
import { pictureToSvg } from '../planSvg'
import { sectionPicture } from '../section'

const THROUGH_COLUMNS: SectionLine = { from: { x: -1, y: 4.6 }, to: { x: 11.2, y: 4.6 }, toward: 'left' }

describe('columns in the pictures', () => {
  it('paints the column beyond the cut as a seen face, and the cut columns in the cut', () => {
    const svg = pictureToSvg(sectionPicture(openOffice(), THROUGH_COLUMNS, { look: 'technical' }))
    expect(svg).toMatch(/data-part="section-beyond" data-kind="column" data-id="c3"/)
    const bare = pictureToSvg(sectionPicture(parseFloorPlan({ ...openOffice(), columns: undefined }), THROUGH_COLUMNS, { look: 'technical' }))
    expect(bare).not.toMatch(/data-kind="column"/)
    const cut = (s: string): string => /data-part="section-cut"[^>]* d="([^"]+)"/.exec(s)?.[1] ?? /d="([^"]+)"[^>]*data-part="section-cut"/.exec(s)?.[1] ?? ''
    expect(cut(svg)).not.toBe('')
    expect(cut(svg)).not.toBe(cut(bare))
  })

  it('paints a column in front of the walls on the elevation, named by its column', () => {
    const office = openOffice()
    const plan = parseFloorPlan({ ...office, columns: [...(office.columns ?? []), { id: 'porch', shape: 'round', width: 0.3, at: [5, -1.5] }] })
    const svg = facadeToSvg(plan, { side: 'south', look: 'technical' })
    expect(svg).toMatch(/data-kind="column"[^>]*data-column="porch"/)
    expect(svg).not.toMatch(/data-column="c[123]"/)
  })
})

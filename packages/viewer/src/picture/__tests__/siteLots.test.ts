/**
 * ARE-95: a community's lots on the site drawing: each its outline under everything else on the
 * ground, and its name with its status written in it.
 */
import { describe, expect, it } from 'vitest'
import { planSite } from '@ongrid/floorplan/geometry'
import { siteLabels, siteNodes, sitePaints } from '../site'
import { lineMetres, WORKING_LOOK } from '../look'

const site = planSite({ site: { lots: [{ id: 'L1', points: [[0, 0], [15, 0], [15, 30], [0, 30]], status: 'sold' }, { id: 'L2', label: 'Lot 2', points: [[15, 0], [30, 0], [30, 30], [15, 30]] }] } })!

describe('ARE-95 lots on the site drawing', () => {
  it('writes each lot\'s name and status in it', () => {
    const labels = siteLabels(site)
    expect(labels.map((l) => l.text)).toEqual(['L1 · sold', 'Lot 2'])
    expect(labels[0]!.at.x).toBeCloseTo(7.5, 6)
  })

  it('draws each lot\'s outline first, under the rest of the ground', () => {
    const [group] = siteNodes(site, sitePaints(WORKING_LOOK, lineMetres(WORKING_LOOK, 0.05)), 0.05)
    const kids = (group as unknown as { children: { attrs: Record<string, string> }[] }).children
    expect(kids.slice(0, 2).map((k) => [k.attrs['data-part'], k.attrs['data-id']])).toEqual([['site-lot', 'L1'], ['site-lot', 'L2']])
  })
})

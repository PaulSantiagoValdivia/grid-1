/**
 * BRF-3: the site on the ground floor's plan: the plot's boundary, a long dash and a dot, its street
 * edges heavier, and the site's things in their own style: paving and paths a pale fill, a pool
 * its water, a tree its crown and trunk, a fence a fine line and a gate its posts. Never drawn as a
 * wall or a room. Under the rooms, so the building covers what it stands on.
 *
 * ARE-95: a community's lots, each its outline in a fine line on the ground under everything else,
 * with its name and its status written in it.
 *
 * Where each thing is comes from the geometry core (`PlanDrawing.site`); nothing here computes
 * geometry of its own. Colours come from the look (`Look.site`), line widths from its lines
 * (`boundary`, `street`, `site`), so the technical look draws it with its pens.
 *
 * Pure: no DOM, no React.
 */
import type { PlanSite, PlanSiteThing, Vec2 } from '@ongrid/floorplan/geometry'
import { poleOfInaccessibility, SITE_THING_WORDS } from '@ongrid/floorplan/geometry'
import type { LineMetres, Look } from './look'
import { lengthText, TEXT_PX } from './look'
import type { Attrs, SvgNode } from './svgNode'
import { el } from './svgNode'

const n = (value: number): string => lengthText(value)
const open = (points: readonly Vec2[]): string => `M${points.map((p) => `${n(p.x)},${n(-p.y)}`).join('L')}`
const closed = (points: readonly Vec2[]): string => `${open(points)}Z`

/** A tree's trunk, and the crown of one whose canopy is not stated, in screen pixels. */
const TRUNK_PX = 2.5
const CROWN_PX = 9

/** The site's paints, for one look and zoom. */
export function sitePaints(look: Look, line: LineMetres) {
  const c = look.site
  const w = (part: 'boundary' | 'street' | 'site'): string => n(line.width(part))
  return {
    boundary: { fill: 'none', stroke: c.boundary, 'stroke-width': w('boundary'), 'stroke-dasharray': line.dash('boundary').map(n).join(' '), 'stroke-linejoin': 'miter' } as Attrs,
    street: { fill: 'none', stroke: c.street, 'stroke-width': w('street'), 'stroke-linecap': 'butt' } as Attrs,
    fence: { fill: 'none', stroke: c.fence, 'stroke-width': w('site'), 'stroke-linejoin': 'round' } as Attrs,
    gate: { fill: 'none', stroke: c.gate, 'stroke-width': w('boundary'), 'stroke-linecap': 'butt' } as Attrs,
    post: { fill: c.gate, stroke: 'none' } as Attrs,
    path: { fill: c.pathFill, stroke: c.pathEdge, 'stroke-width': w('site'), 'stroke-linejoin': 'round' } as Attrs,
    paving: { fill: c.pavingFill, stroke: c.pavingEdge, 'stroke-width': w('site'), 'stroke-linejoin': 'round' } as Attrs,
    pool: { fill: c.poolFill, stroke: c.poolEdge, 'stroke-width': w('boundary'), 'stroke-linejoin': 'round' } as Attrs,
    // VEW-91: a pond's or lake's bank top and the shelf's edge under its water, dashed in the water's edge colour.
    bank: { fill: 'none', stroke: c.poolEdge, 'stroke-width': w('site'), 'stroke-dasharray': line.dash('above').map(n).join(' '), 'stroke-linejoin': 'round' } as Attrs,
    shelf: { fill: 'none', stroke: c.poolEdge, 'stroke-width': w('site'), 'stroke-dasharray': line.dash('virtual').map(n).join(' '), 'stroke-linejoin': 'round' } as Attrs,
    tree: { fill: c.treeFill, stroke: c.treeEdge, 'stroke-width': w('site') } as Attrs,
    trunk: { fill: c.treeEdge, stroke: 'none' } as Attrs,
    // ARE-95: a lot's outline, a fine line in the boundary's colour.
    lot: { fill: 'none', stroke: c.boundary, 'stroke-width': w('site'), 'stroke-linejoin': 'miter' } as Attrs,
    label: { fill: look.colors.dimensionText, 'font-family': look.colors.font, 'font-size': TEXT_PX.siteLabel, 'text-anchor': 'middle' } as Attrs,
  }
}

export type SitePaints = ReturnType<typeof sitePaints>

/** The order things are drawn in: the ground first, then what stands on it. */
const ORDER: Readonly<Record<PlanSiteThing['kind'], number>> = {
  lawn: 0, planting: 0, courtyard: 0, parking: 0, road: 0, street: 0, lane: 0,
  paving: 0, deck: 0, steps: 0, 'bike-store': 0, pergola: 0, other: 0,
  path: 1, kerb: 1, edging: 1, pool: 2, pond: 2, hedge: 3, tree: 3,
  marking: 2, fence: 4, 'retaining-wall': 4, gate: 5, light: 6, 'assembly-point': 6,
}

/** WRT-90: the fill each kind's shapes take: water, green, a path's or paving's. */
type FillPaint = 'pool' | 'tree' | 'path' | 'paving'
const FILL: Readonly<Partial<Record<PlanSiteThing['kind'], FillPaint>>> = {
  pool: 'pool', pond: 'pool', lawn: 'tree', planting: 'tree', hedge: 'tree', path: 'path', road: 'path', street: 'path', lane: 'path', kerb: 'path', edging: 'path',
}

function thingNode(thing: PlanSiteThing, paint: SitePaints, mpp: number, index: number): SvgNode {
  const attrs = { 'data-part': 'site-thing', 'data-kind': thing.kind, 'data-id': thing.id, 'pointer-events': 'none' }
  const key = `site:${thing.id}:${index}`
  const children: SvgNode[] = []
  thing.rings.forEach((ring, i) => children.push(el('path', { d: closed(ring), ...paint[FILL[thing.kind] ?? 'paving'] }, [], String(i))))
  if (thing.kind === 'gate') {
    thing.lines.forEach((line, i) => {
      children.push(el('path', { d: open(line), ...paint.gate }, [], `g${i}`))
      for (const [j, post] of [line[0]!, line.at(-1)!].entries()) children.push(el('circle', { cx: n(post.x), cy: n(-post.y), r: n(TRUNK_PX * mpp), ...paint.post }, [], `p${i}:${j}`))
    })
  } else thing.lines.forEach((line, i) => children.push(el('path', { d: open(line), ...paint.fence }, [], `l${i}`)))
  if (thing.tree !== null) {
    const tree = thing.tree
    children.push(el('circle', { cx: n(tree.at.x), cy: n(-tree.at.y), r: n(tree.radius ?? CROWN_PX * mpp), ...paint.tree }, [], 'crown'))
    children.push(el('circle', { cx: n(tree.at.x), cy: n(-tree.at.y), r: n(TRUNK_PX * mpp), ...paint.trunk }, [], 'trunk'))
  }
  // WRT-90: a thing at a point, a ringed dot.
  if (thing.mark !== undefined) {
    children.push(el('circle', { cx: n(thing.mark.x), cy: n(-thing.mark.y), r: n(TRUNK_PX * 2 * mpp), ...paint.fence }, [], 'ring'))
    children.push(el('circle', { cx: n(thing.mark.x), cy: n(-thing.mark.y), r: n(TRUNK_PX * mpp), ...paint.post }, [], 'dot'))
  }
  return el('g', attrs, children, key)
}

/** The site, as one group: the things, then the street edges and the boundary over them. */
export function siteNodes(site: PlanSite, paint: SitePaints, mpp: number): SvgNode[] {
  const things = site.things.map((thing, index) => ({ thing, index })).sort((a, b) => ORDER[a.thing.kind] - ORDER[b.thing.kind] || a.index - b.index)
  // ARE-95: the lots first, the ground the rest stands on.
  const children = (site.lots ?? []).map((lot) => el('path', { 'data-part': 'site-lot', 'data-id': lot.id, d: closed(lot.ring), ...paint.lot }, [], `lot:${lot.id}`))
  // VEW-91: the ponds and lakes, on the ground: the bank's top, the water, the shelf's edge.
  children.push(...(site.water ?? []).map((water) =>
    el('g', { 'data-part': 'site-water', 'data-id': water.id }, [
      ...water.bankTop.map((ring, i) => el('path', { 'data-part': 'water-bank', d: closed(ring), ...paint.bank }, [], `bank:${i}`)),
      el('path', { 'data-part': 'water-surface', d: closed(water.shoreline), ...paint.pool }, [], 'water'),
      ...water.shelfEdge.map((ring, i) => el('path', { 'data-part': 'water-shelf', d: closed(ring), ...paint.shelf }, [], `shelf:${i}`)),
    ], `water:${water.id}`)
  ))
  children.push(...things.map(({ thing, index }) => thingNode(thing, paint, mpp, index)))
  site.streets.forEach((edge, i) => children.push(el('path', { 'data-part': 'site-street', d: open(edge), ...paint.street }, [], `street:${i}`)))
  if (site.boundary !== null) children.push(el('path', { 'data-part': 'site-boundary', d: closed(site.boundary), ...paint.boundary }, [], 'boundary'))
  for (const label of siteLabels(site)) children.push(el('g', { 'data-part': 'site-label', 'data-id': label.id, transform: `translate(${n(label.at.x)} ${n(-label.at.y)}) scale(${n(mpp)})` }, [el('text', { dy: '3', ...paint.label }, [label.text])], `label:${label.id}`))
  return [el('g', { 'data-part': 'site', 'pointer-events': 'none', 'aria-hidden': 'true' }, children, 'site')]
}

const sqr = (v: Vec2, w: Vec2): number => (v.x - w.x) ** 2 + (v.y - w.y) ** 2

/** Where a thing's name is written: a shape's pole, a tree's trunk, the middle of a line's longest piece. */
function labelAt(thing: PlanSiteThing): Vec2 | null {
  if (thing.tree !== null) return thing.tree.at
  if (thing.mark !== undefined) return thing.mark
  const ring = [...thing.rings].sort((a, b) => b.length - a.length)[0]
  if (ring !== undefined) return poleOfInaccessibility(ring).point
  const line = [...thing.lines].sort((a, b) => sqr(b[0]!, b.at(-1)!) - sqr(a[0]!, a.at(-1)!))[0]
  return line === undefined ? null : { x: (line[0]!.x + line.at(-1)!.x) / 2, y: (line[0]!.y + line.at(-1)!.y) / 2 }
}

/** The name of a thing the person called something; one with only its kind's word is left unnamed (VEW-32). */
export function siteLabels(site: PlanSite): { readonly id: string; readonly text: string; readonly at: Vec2 }[] {
  const things = site.things.flatMap((thing) => {
    const at = labelAt(thing)
    return at === null || thing.label.trim() === '' || SITE_THING_WORDS[thing.kind].includes(thing.label) ? [] : [{ id: thing.id, text: thing.label, at }]
  })
  // VEW-91: a pond's or lake's name, in the middle of its water.
  // ARE-95: a lot's name, and its status after it when the person gave one.
  const lots = (site.lots ?? []).map((lot) => ({ id: lot.id, text: lot.status === '' ? lot.label : `${lot.label} · ${lot.status}`, at: lot.labelAt }))
  return [...lots, ...(site.water ?? []).filter((w) => w.label.trim() !== '').map((w) => ({ id: w.id, text: w.label, at: w.labelAt })), ...things]
}

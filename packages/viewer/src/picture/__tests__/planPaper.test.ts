/**
 * VEW-105: the band under a floor plan at a paper scale: its title with the scale, a scale bar,
 * and the north point turned to the stated north beside them, the corner arrow taken off; with no
 * north stated, a line saying so.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { FloorPlanSchema, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planPicture, pictureToSvg } from '../planSvg'
import { atPaperScale, planPaperLeastWidth, planPaperTitle } from '../planPaper'
import { ENGLISH_WORDS } from '../words'
import type { SvgNode } from '../svgNode'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, height: 2.7 })

function house(extra: Record<string, unknown> = {}): FloorPlan {
  return FloorPlanSchema.parse({
    version: '1',
    units: 'm',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    walls: [wall('s', [0, 0], [12, 0]), wall('e', [12, 0], [12, 6]), wall('n', [12, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'r', name: 'Living', use: 'living', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [],
    ...extra,
  })
}

/** Every node of a tree with this part, depth first. */
function parts(nodes: readonly SvgNode[], part: string): SvgNode[] {
  return nodes.flatMap((node) => [...(node.attrs['data-part'] === part ? [node] : []), ...parts(node.children.filter((c): c is SvgNode => typeof c === 'object'), part)])
}

describe('a floor plan at a paper scale (VEW-105)', () => {
  beforeAll(async () => { await loadLanguage('es') })

  it('titles the floor with its scale, and its paper when one is named', () => {
    const plan = house()
    expect(planPaperTitle(plan, 'ground', { scale: 100 }, ENGLISH_WORDS)).toBe('Ground floor plan 1:100')
    expect(planPaperTitle(plan, 'ground', { scale: 50, paper: 'A3' }, ENGLISH_WORDS)).toBe('Ground floor plan 1:50 on A3')
    expect(planPaperTitle(plan, 'ground', { scale: 100 }, { language: 'es', decimal: 'comma' })).toBe('Planta: Ground floor 1:100')
  })

  it('moves the north arrow into the band beside the scale bar, turned to the stated north', () => {
    const plan = house({ north: 30 })
    const laid = planPicture(plan, { floor: 'ground', look: 'technical', paperScale: 100 })
    expect(parts(laid.nodes, 'north-arrow')).toHaveLength(1)
    const { picture, band } = atPaperScale(laid, plan, 'ground', { scale: 100 }, ENGLISH_WORDS)
    expect(parts(picture.nodes, 'north-arrow')).toHaveLength(0)
    const key = picture.key!.nodes
    const [point] = parts(key, 'north-point')
    expect(point!.attrs.transform).toContain('rotate(-30)')
    expect(parts(key, 'scale-bar')).toHaveLength(1)
    expect(parts(key, 'title')[0]!.children).toEqual(['Ground floor plan 1:100'])
    expect(band).toMatchObject({ title: 'Ground floor plan 1:100', north: 30, northPoint: true })
    expect(band.barMetres).toBeGreaterThan(0)
    // The band is on top of the picture's own key.
    expect(picture.key!.height).toBeGreaterThan(laid.key?.height ?? 0)
    expect(pictureToSvg(picture)).toContain('data-part="paper-scale"')
  })

  it('says the plan states no north where the north point would be', () => {
    const plan = house()
    const { picture, band } = atPaperScale(planPicture(plan, { look: 'technical', paperScale: 100 }), plan, 'ground', { scale: 100 }, ENGLISH_WORDS)
    expect(parts(picture.key!.nodes, 'north-point')).toHaveLength(0)
    expect(parts(picture.key!.nodes, 'north-not-stated')[0]!.children).toEqual(['North is not stated in the plan.'])
    expect(band).toMatchObject({ north: null, northPoint: false })
  })

  it('asks a picture wide enough for its title, its longest scale bar and the north point', () => {
    const metresPerPixel = 0.6 / ((10 * 72) / 25.4)
    const least = planPaperLeastWidth('Ground floor plan 1:100', metresPerPixel, 100, ENGLISH_WORDS)
    // A 5 m bar at 1:100 is 50 mm on the paper, about 236 px, then its words and the north point.
    expect(least).toBeGreaterThan(236)
    expect(least).toBeLessThan(450)
  })
})

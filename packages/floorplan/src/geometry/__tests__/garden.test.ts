/**
 * CNT-72: the garden's things as items: a fountain, a pergola with its posts, beams and slats, a
 * planter and a garden bench, placed by rooms text, drawn, raised in 3D and seen in the
 * elevations, and never walls.
 */
import { describe, expect, it } from 'vitest'
import { GARDEN_KINDS, parseFloorPlan, readItemKind, type Item } from '../../types/floorplan'
import { builtInItem } from '../../library/builtIn'
import { compileRoomsText } from '../../rooms/compile'
import type { FloorPlan } from '../plan'
import { itemKindDefinition, liesUnderfoot, standsOutdoor, takesFloor } from '../itemKinds'
import { itemFootprint, itemSolid, itemSymbol } from '../items'
import { pergolaLayout } from '../gardenKinds'
import { validatePlan } from '../validate'
import { planFacade } from '../facade'
import { buildScene } from '../scene3d'
import { limit } from '../tolerances'

const HOUSE = ['walls outside 0.3 inside 0.1 height 2.7', 'room h "House" living 8 x 5 at 0,0', 'room g "Garden" - 8 x 6 south of h outdoor garden']
const GARDEN = [
  'item f1 fountain at 2,-3',
  'item p1 pergola at 5.5,-2',
  'item t1 table 1.6 x 0.9 at 5.5,-2',
  'item pl1 planter at 1.5,-5.3',
  'item gb1 garden-bench at 5.5,-5.3',
  'item pl2 planter at -3,-4',
  'item b1 bench 1.6 x 0.45 0.45 high at 4,4.6 turn 180',
]

function written(lines: readonly string[]): FloorPlan {
  const result = compileRoomsText(lines.join('\n'))
  expect(result.plan, JSON.stringify(result.problems)).not.toBeNull()
  return parseFloorPlan(result.plan)
}

const item = (over: Partial<Item> & Pick<Item, 'kind'>): Item => ({ id: 'x', at: [0, 0], size: [4, 3], height: 2.5, ...over }) as Item
const inside = (footprint: readonly { x: number; y: number }[], points: readonly { x: number; y: number }[]): boolean => {
  const xs = footprint.map((p) => p.x)
  const ys = footprint.map((p) => p.y)
  const near = 1e-9
  return points.every((p) => p.x >= Math.min(...xs) - near && p.x <= Math.max(...xs) + near && p.y >= Math.min(...ys) - near && p.y <= Math.max(...ys) + near)
}

describe('the garden kinds (CNT-72)', () => {
  it('are held, stand in the open, and are read from their plain words', () => {
    for (const kind of GARDEN_KINDS) {
      expect(itemKindDefinition(kind), kind).toBeDefined()
      expect(standsOutdoor(kind), kind).toBe(true)
      expect(builtInItem(kind)?.kind, kind).toBe(kind)
    }
    expect(standsOutdoor('bench')).toBe(true)
    expect(standsOutdoor('sofa')).toBe(false)
    expect(builtInItem('garden-bench')?.kind).toBe('bench')
    expect(takesFloor('fountain')).toBe(true)
    expect(takesFloor('planter')).toBe(true)
    expect(takesFloor('pergola')).toBe(false)
    expect(liesUnderfoot('pergola')).toBe(true)
    expect(readItemKind('water feature')).toBe('fountain')
    expect(readItemKind('Raised bed')).toBe('planter')
    expect(readItemKind('garden bench')).toBe('bench')
    expect(readItemKind('park-bench')).toBe('bench')
    expect(readItemKind('arbour')).toBe('pergola')
  })

  it('draws and raises each inside its footprint', () => {
    for (const kind of [...GARDEN_KINDS, 'bench']) {
      const one = item({ kind, at: [3, 2], turn: 30 })
      const footprint = itemFootprint(one)
      const symbol = itemSymbol(one)!
      expect(symbol.rings.length, kind).toBeGreaterThan(0)
      expect(inside(footprint, [...symbol.rings.flat(), ...symbol.lines.flat()]), kind).toBe(true)
      const solid = itemSolid(one)
      expect(solid.length, kind).toBeGreaterThan(0)
      for (const block of solid) {
        expect(inside(footprint, block.outline), kind).toBe(true)
        expect(block.bottom).toBeGreaterThanOrEqual(0)
        expect(block.top).toBeLessThanOrEqual(one.height + 1e-9)
      }
    }
  })

  it('lays a pergola out as posts, two beams and slats at their spacing', () => {
    const span = limit('pergolaSpan')
    const spacing = limit('pergolaSlats')
    const post = limit('pergolaPost')
    // 7 m long: three spans, so four posts along each of its back and front.
    const layout = pergolaLayout(7, 3)
    expect(layout.posts).toHaveLength(4)
    expect(layout.posts[0]! - layout.postU / 2).toBeCloseTo(-0.5)
    expect(layout.posts[3]! + layout.postU / 2).toBeCloseTo(0.5)
    for (let i = 1; i < layout.posts.length; i++) expect((layout.posts[i]! - layout.posts[i - 1]!) * 7).toBeLessThanOrEqual(span)
    for (let i = 1; i < layout.slats.length; i++) expect((layout.slats[i]! - layout.slats[i - 1]!) * 7).toBeCloseTo(spacing)
    expect(layout.slats.length).toBe(Math.floor((7 - post / 3) / spacing) + 1)

    const pergola = item({ kind: 'pergola', size: [7, 3], height: 2.5 })
    const solid = itemSolid(pergola)
    const posts = solid.filter((b) => b.bottom === 0)
    const beams = solid.filter((b) => b.bottom > 0 && b.top < 2.5)
    const slats = solid.filter((b) => b.top === 2.5)
    expect(posts).toHaveLength(8)
    expect(beams).toHaveLength(2)
    expect(slats).toHaveLength(layout.slats.length)
    // The posts carry the beams, which carry the slats.
    expect(posts[0]!.top).toBeCloseTo(beams[0]!.bottom)
    expect(beams[0]!.top).toBeCloseTo(slats[0]!.bottom)
    // Its plan: beams and posts as rings, a line for each slat.
    const symbol = itemSymbol(pergola)!
    expect(symbol.rings).toHaveLength(2 + 8)
    expect(symbol.lines).toHaveLength(layout.slats.length)
  })

  it('places them by rooms text, never as walls, and names none for standing in the open', () => {
    const bare = written(HOUSE)
    const plan = written([...HOUSE, ...GARDEN])
    expect(plan.walls).toEqual(bare.walls)
    expect(plan.rooms).toEqual(bare.rooms)
    expect(plan.items?.map((i) => [i.id, i.kind])).toEqual([
      ['f1', 'fountain'],
      ['p1', 'pergola'],
      ['t1', 'table'],
      ['pl1', 'planter'],
      ['gb1', 'bench'],
      ['pl2', 'planter'],
      ['b1', 'bench'],
    ])
    const issues = validatePlan(plan).issues.filter((issue) => issue.entity === 'item')
    expect(issues.map((issue) => `${issue.id} ${issue.code}`)).toEqual([])
    // A sofa out in the open is still named.
    const sofa = { ...plan, items: [...plan.items!, item({ id: 's9', kind: 'sofa', at: [-3, 3], size: [2, 0.9], height: 0.8 })] }
    expect(validatePlan(sofa).issues.filter((issue) => issue.id === 's9').map((issue) => issue.code)).toEqual(['item/outside-rooms'])
  })

  it('raises each in 3D as its blocks', () => {
    const plan = written([...HOUSE, ...GARDEN])
    const scene = buildScene(plan)
    const pergola = scene.items!.find((i) => i.id === 'p1')!
    expect(pergola.blocks.length).toBeGreaterThan(10)
    expect(scene.items!.find((i) => i.id === 'f1')!.blocks).toHaveLength(2)
    expect(scene.walls).toHaveLength(buildScene(written(HOUSE)).walls.length)
  })

  it('shows those standing in the open in the elevation, over the building, which keeps its walls and outline', () => {
    const bare = planFacade(written(HOUSE), 'south')
    const facade = planFacade(written([...HOUSE, ...GARDEN]), 'south')
    // The bench inside the house is not seen; the table under the pergola is not a garden's thing.
    expect(facade.items).toEqual(['f1', 'p1', 'pl1', 'gb1', 'pl2'])
    expect(facade.walls).toEqual(bare.walls)
    expect(facade.outline).toEqual(bare.outline)
    const walls = (f: typeof facade): string[] => f.faces.filter((face) => face.kind === 'wall').map((face) => `${face.wall} ${face.tier}`)
    expect(walls(facade)).toEqual(walls(bare))
    // The fountain: its basin and its jet, from the ground up to its height.
    const fountain = facade.faces.filter((face) => face.item === 'f1')
    expect(fountain).toHaveLength(2)
    expect(Math.max(...fountain.map((f) => f.top))).toBeCloseTo(builtInItem('fountain')!.height)
    expect(Math.min(...fountain.map((f) => f.bottom))).toBeCloseTo(0)
    // The pergola's faces come after the walls behind them, so they are drawn over them.
    const lastWall = Math.max(...facade.faces.map((f, i) => (f.kind === 'wall' ? i : -1)))
    expect(facade.faces.findIndex((f) => f.item === 'p1')).toBeGreaterThan(lastWall)
    // Seen from the north, the house hides the garden's things behind it.
    expect(planFacade(written([...HOUSE, ...GARDEN]), 'north').items).toEqual(['pl2'])
  })
})


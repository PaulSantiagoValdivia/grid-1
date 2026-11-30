/**
 * LVL-37: the copies of a part on the floors of a typical floor and on the placements of a unit
 * type, found by where they stand; and floor ranges read in floor order.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../../rooms'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { floorsInRange, LinkedParts } from '../linked'

/** Three floors copied from the first, each an office, a core and two studios, the second mirrored. */
function tower(extra: Record<string, unknown> = {}): FloorPlan {
  const text = [
    'plan "Tower"',
    'walls outside 0.3 inside 0.12',
    'unit studio',
    '  room living "Living" living 4 x 5',
    '  room bath "Bath" bathroom 2 x 2 north of living',
    '  door d1 between living and bath, 0.3 from west, 0.8 wide, opens into bath, hinged west',
    'end',
    'floor f1 "Level 1"',
    'room core "Core" stair 4 x 6 at 0,0',
    'room office "Office" office 10 x 6 east of core',
    'place studio as s1 east of office',
    'place studio as s2 east of s1 mirror east-west',
    'floor f2 "Level 2" copy f1 with openings',
    'floor f3 "Level 3" copy f1 with openings',
  ].join('\n')
  const compiled = compileRoomsText(text)
  expect(compiled.problems).toEqual([])
  return parseFloorPlan({ ...compiled.plan, ...extra })
}

const TYPICAL = { floorTypes: [{ id: 'typical', name: 'Typical', floors: ['f1', 'f2', 'f3'] }] }
const STUDIO = { unitTypes: [{ id: 'studio', placements: [{ id: 's1', rooms: ['living-s1', 'bath-s1'] }, { id: 's2', rooms: ['living-s2', 'bath-s2'], mirror: 'east-west' }] }] }

describe('the copies of a part', () => {
  it('are none in a plan that links nothing', () => {
    const linked = new LinkedParts(tower())
    expect(linked.any).toBe(false)
    expect(linked.copiesOf('rooms', 'core')).toEqual([])
  })

  it('stand in the same place on each other floor of a typical floor', () => {
    const linked = new LinkedParts(tower(TYPICAL))
    expect(linked.copiesOf('rooms', 'core').map((c) => c.id)).toEqual(['f2-core', 'f3-core'])
    expect(linked.copiesOf('walls', 'f1-w-core-office').map((c) => [c.id, c.reversed])).toEqual([['f2-w-core-office', false], ['f3-w-core-office', false]])
    expect(linked.copiesOf('openings', 'f3-d1-s1').map((c) => c.id)).toEqual(['d1-s1', 'f2-d1-s1'])
  })

  it('are found on a mirrored placement, its door\'s wall running the other way', () => {
    const linked = new LinkedParts(tower(STUDIO))
    expect(linked.copiesOf('rooms', 'living-s1').map((c) => c.id)).toEqual(['living-s2'])
    const [door] = linked.copiesOf('openings', 'd1-s1')
    expect(door).toMatchObject({ id: 'd1-s2', reversed: true, flip: true })
    // The door's middle, carried, is the mirrored door's middle.
    const plan = tower(STUDIO)
    const at = (id: string): number => {
      const opening = plan.openings.find((o) => o.id === id)!
      const wall = plan.walls.find((w) => w.id === opening.wall)!
      return wall.start[0] + opening.offset + opening.width / 2
    }
    expect(door!.point([at('d1-s1'), 0])[0]).toBeCloseTo(at('d1-s2'), 6)
  })

  it('reach a unit placed on a typical floor on every floor and in every placement', () => {
    const linked = new LinkedParts(tower({ ...TYPICAL, ...STUDIO }))
    expect(linked.reach('rooms', 'living-s1').map((c) => c.id).sort()).toEqual(['f2-living-s1', 'f2-living-s2', 'f3-living-s1', 'f3-living-s2', 'living-s2'])
  })

  it('leave out a part a type keeps as its own, and a copy changed apart', () => {
    const plan = tower({ floorTypes: [{ ...TYPICAL.floorTypes[0], own: ['f3-core'] }] })
    const moved = { ...plan, walls: plan.walls.map((w) => (w.id === 'f2-w-core-office' ? { ...w, start: [w.start[0] + 0.5, w.start[1]] as [number, number], end: [w.end[0] + 0.5, w.end[1]] as [number, number] } : w)) }
    expect(new LinkedParts(plan).copiesOf('rooms', 'core').map((c) => c.id)).toEqual(['f2-core'])
    const linked = new LinkedParts(moved)
    // f2's core is no longer the same shape, and f3's is its own.
    expect(linked.copiesOf('rooms', 'core')).toEqual([])
    const wall = linked.copiesOf('walls', 'f1-w-core-office')
    expect(wall.map((c) => c.id)).toEqual(['f3-w-core-office'])
    expect(linked.missedFor('walls', 'f1-w-core-office', wall)).toEqual([{ group: 'typical', copy: 'f2' }])
  })

  it('are only the named rooms\' on a typical floor of some rooms (a core)', () => {
    const linked = new LinkedParts(tower({ floorTypes: [{ id: 'core', floors: ['f1', 'f2', 'f3'], rooms: ['core'] }] }))
    expect(linked.copiesOf('rooms', 'core').map((c) => c.id)).toEqual(['f2-core', 'f3-core'])
    expect(linked.copiesOf('rooms', 'office')).toEqual([])
  })
})

describe('a range of floors', () => {
  const plan = tower()

  it('names the floors from one to the other in floor order, either way round, by id or name', () => {
    expect(floorsInRange(plan, 'f1-f3')).toEqual({ floors: ['f1', 'f2', 'f3'] })
    expect(floorsInRange(plan, 'f3-f2')).toEqual({ floors: ['f2', 'f3'] })
    expect(floorsInRange(plan, 'Level 1,f3')).toEqual({ floors: ['f1', 'f3'] })
    expect(floorsInRange(plan, 'all')).toEqual({ floors: ['f1', 'f2', 'f3'] })
  })

  it('names the words no floor answers to', () => {
    expect(floorsInRange(plan, 'f1,l04-l33')).toEqual({ unknown: ['l04-l33'] })
  })
})

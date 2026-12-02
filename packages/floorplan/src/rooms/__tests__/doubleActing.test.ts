/** WRT-104: a door that swings both ways, written in rooms text, drawn and checked on both faces. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { buildFloorPlan } from '../../geometry/floorplan'
import { doorSweeps } from '../../geometry/door'
import { openingSymbol } from '../../geometry/openingSymbol'
import { validateDoorSweeps } from '../../geometry/sweep'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'

const ROOMS = `plan "Kitchen door"
walls outside 0.3 inside 0.1 height 2.7
room kitchen "Kitchen" kitchen 4 x 4 at 0,0
room dining "Dining" dining 4 x 4 east of kitchen
`

function written(text: string): { plan: FloorPlan; warnings: readonly { code: string; message: string }[]; guesses: readonly string[] } {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return { plan: parseFloorPlan(result.plan), warnings: result.warnings, guesses: result.guesses }
}

const door = (plan: FloorPlan) => plan.openings.find((o) => o.id === 'k1')!

describe('a double-acting door in rooms text', () => {
  it('is its own kind, hung from the jamb written, with no side it opens into', () => {
    const { plan } = written(`${ROOMS}door k1 between kitchen and dining, 1.5 from south, 0.9 wide, double-acting, hinged south\n`)
    expect(door(plan).kind).toBe('double-acting')
    expect(door(plan).hinge).toBeDefined()
    expect(door(plan).swing).toBeUndefined()
  })

  it('reads double acting and two-way as the kind, and says so once', () => {
    for (const words of ['double acting', 'two-way']) {
      const { plan, guesses } = written(`${ROOMS}door k1 between kitchen and dining, 1.5 from south, 0.9 wide, ${words}\n`)
      expect(door(plan).kind).toBe('double-acting')
      expect(guesses.filter((g) => g.includes(`'${words}'`) && g.includes('double-acting'))).toHaveLength(1)
    }
  })

  it('guesses its hinge as a single leaf is, and never a side to open into', () => {
    const { plan, guesses } = written(`${ROOMS}door k1 between kitchen and dining, 1.5 from south, 0.9 wide, double-acting\n`)
    expect(door(plan).hinge).toBe('start')
    expect(door(plan).swing).toBeUndefined()
    expect(guesses.join(' ')).not.toContain('opens into')
  })

  it('says and leaves out a side it is written to open into', () => {
    const { plan, warnings } = written(`${ROOMS}door k1 between kitchen and dining, 1.5 from south, 0.9 wide, double-acting, opens into dining, hinged south\n`)
    expect(door(plan).swing).toBeUndefined()
    expect(warnings.map((w) => w.code)).toContain('rooms/swings-both-ways')
  })

  it('is read back as it was written', () => {
    const { plan } = written(`${ROOMS}door k1 between kitchen and dining, 1.5 from south, 0.9 wide, double-acting, hinged north\n`)
    const reading = readRoomsText(plan)
    expect(reading.text).toContain('double-acting')
    expect(reading.text).not.toContain('raw opening')
    const again = written(reading.text).plan
    expect(door(again)).toEqual(door(plan))
  })

  it('is drawn with its leaf and swing on both faces of the wall', () => {
    const { plan } = written(`${ROOMS}door k1 between kitchen and dining, 1.5 from south, 0.9 wide, double-acting, hinged south\n`)
    const drawn = buildFloorPlan(plan).openings.find((o) => o.id === 'k1')!
    const sweeps = doorSweeps(drawn, door(plan))!
    expect(sweeps).toHaveLength(2)
    const sides = sweeps.map((s) => (s.shape === 'arc' ? Math.sign(s.swing.leaf[1].x - drawn.from.x) : 0))
    expect(sides.sort()).toEqual([-1, 1])
    const symbol = openingSymbol(drawn, door(plan))!
    expect(symbol.kind).toBe('double-acting')
    expect(symbol.pieces.filter((p) => p.shape === 'arc')).toHaveLength(2)
  })

  it('is checked against what stands on either face', () => {
    for (const [room, x] of [['kitchen', 3.6], ['dining', 4.6]] as const) {
      const { plan } = written(`${ROOMS}door k1 between kitchen and dining, 1.5 from south, 0.9 wide, double-acting, hinged south\nitem t1 table 0.3 x 0.3 at ${x},1.9\n`)
      const issues = validateDoorSweeps(plan, (o) => o)
      expect(issues.map((i) => i.code), room).toContain('opening/door-hits-item')
      expect(issues.map((i) => i.code)).not.toContain('opening/hinge-without-swing')
    }
  })
})

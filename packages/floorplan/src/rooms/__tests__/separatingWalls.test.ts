/** WRT-105: the walls between two homes in rooms text are separating walls with their own thickness. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan, type Wall } from '../../types/floorplan'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'

function written(text: string): { plan: FloorPlan; guesses: readonly string[]; warnings: readonly { code: string; message: string }[] } {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return { plan: parseFloorPlan(result.plan), guesses: result.guesses, warnings: result.warnings }
}

const refusal = (text: string): string => {
  const result = compileRoomsText(text)
  expect(result.plan).toBeNull()
  return result.problems.map((p) => p.message).join('\n')
}

const FLAT = [
  'unit home flat "Two room" "Flat {n}"',
  '  room living "Flat {n} Living" living 5 x 4',
  '  room bed "Flat {n} Bedroom" bedroom 3 x 4 east of living',
  '  door d between living and bed, 1 from south, 0.8 wide',
  'end',
]

const roomsOf = (plan: FloorPlan, wall: Wall): string[] => plan.rooms.filter((r) => r.boundary.includes(wall.id)).map((r) => r.id).sort()
const between = (plan: FloorPlan, a: string, b: string): Wall[] => plan.walls.filter((w) => w.virtual !== true && w.kind !== 'exterior' && roomsOf(plan, w).includes(a) && roomsOf(plan, w).includes(b))

describe('separating walls between flats', () => {
  it('sets two flats placed side by side apart by the separating thickness, a separating wall', () => {
    const { plan, guesses } = written(['walls outside 365mm separating 240mm inside 115mm height 2.7', ...FLAT, 'repeat home 2 east as A at 0,0'].join('\n'))
    // The first flat's bedroom and the second flat's living room meet across the party wall.
    const party = between(plan, 'bed-A1', 'living-A2')
    expect(party).toHaveLength(1)
    expect(party[0]).toMatchObject({ kind: 'separating', thickness: 0.24 })
    // The thickness is the gap the placement left: the second flat stands 0.24 past the first.
    expect(party[0]!.start[0]).toBeCloseTo(5 + 0.115 + 3 + 0.12, 6)
    // The walls inside a flat stay inside walls.
    expect(between(plan, 'living-A1', 'bed-A1')[0]).toMatchObject({ kind: 'interior', thickness: 0.115 })
    expect(guesses.join('\n')).not.toContain('separating walls')
    expect(plan.flats?.map((f) => f.id)).toEqual(['A1', 'A2'])
  })

  it('gives the party wall of a home on two floors on its storey above too', () => {
    const text = [
      'walls outside 0.3 separating 0.25 inside 0.1 height 2.7',
      'floor g "Ground"',
      'unit th flat "Townhouse" "House {n}" floors 2',
      '  room hall "Hall" corridor 4 x 6',
      'storey 2',
      '  room bed "Bedroom" bedroom 4 x 6 at 0,0',
      'end',
      'repeat th 2 east as H at 0,0',
      'floor f1 "First" level 1',
    ].join('\n')
    const { plan } = written(text)
    const walls = plan.walls.filter((w) => w.kind === 'separating')
    expect(walls.length).toBeGreaterThanOrEqual(2)
    expect(new Set(walls.map((w) => w.thickness))).toEqual(new Set([0.25]))
  })

  it('without a separating thickness keeps the inside one, says so once, and still makes the wall separating', () => {
    const { plan, guesses } = written(['walls outside 0.3 inside 0.1 height 2.7', ...FLAT, 'repeat home 3 east as A at 0,0'].join('\n'))
    expect(between(plan, 'bed-A1', 'living-A2')[0]).toMatchObject({ kind: 'separating', thickness: 0.1 })
    const said = guesses.filter((g) => g.includes('separating walls'))
    expect(said).toHaveLength(1)
    expect(said[0]).toContain('A1 and A2')
    expect(said[0]).toContain('separating <t>')
  })

  it('keeps a bare separating on the walls line as the kind of the inside walls', () => {
    const { plan } = written('walls outside 0.3 inside 0.1 separating height 2.7\nroom a "A" living 4 x 4 at 0,0\nroom b "B" bedroom 3 x 4 east of a\n')
    expect(between(plan, 'a', 'b')[0]).toMatchObject({ kind: 'separating', thickness: 0.1 })
  })

  it('refuses a walls line it cannot read with the whole form, separating in it', () => {
    const message = refusal('walls outside 0.3 inside 0.1 party 0.24\nroom a "A" living 4 x 4 at 0,0\n')
    expect(message).toContain("'party' is not understood here")
    expect(message).toContain('walls outside <t> [separating <t>] inside <t>')
    expect(refusal('walls outside 0.3 separating 0.24 separating 0.2 inside 0.1\nroom a "A" living 4 x 4 at 0,0\n')).toContain("'separating <t>' twice")
  })

  it('says a wall between flats grouped after the rooms that the rooms leave thinner than the separating thickness', () => {
    const text = [
      'walls outside 0.3 separating 0.24 inside 0.1 height 2.7',
      'room la "Living A" living 4 x 4 at 0,0',
      'room lb "Living B" living 4 x 4 east of la',
      'flat A rooms la',
      'flat B rooms lb',
    ].join('\n')
    const { plan, warnings } = written(text)
    expect(between(plan, 'la', 'lb')[0]).toMatchObject({ kind: 'separating', thickness: 0.1 })
    expect(warnings.filter((w) => w.code === 'rooms/separating-thickness')).toHaveLength(1)
  })

  it('reads a plan with separating walls back as text that writes it again', () => {
    const { plan } = written(['walls outside 365mm separating 240mm inside 115mm height 2.7', ...FLAT, 'repeat home 2 east as A at 0,0'].join('\n'))
    const again = compileRoomsText(readRoomsText(plan).text)
    expect(again.problems).toEqual([])
    const kinds = (p: FloorPlan): string[] => p.walls.map((w) => `${w.kind} ${w.thickness}`).sort()
    expect(kinds(parseFloorPlan(again.plan))).toEqual(kinds(plan))
  })
})

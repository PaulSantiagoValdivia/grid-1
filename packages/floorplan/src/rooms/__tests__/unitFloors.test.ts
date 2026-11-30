/**
 * WRT-94: a unit that holds several floors and its stair (`unit <name> ... floors <n>`, `storey
 * <k>`, `through <k>|top`): placed or repeated on one floor, each storey stands on the next floor
 * written, moved as the storey below was, and a flat type's home holds the rooms of every storey.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../compile'
import { flatIssues, planFlats } from '../../geometry/flats'
import { indexPlan } from '../../geometry/plan'
import { roomPolygon } from '../../geometry/room'
import type { FloorPlan, Room } from '../../types/floorplan'

const HOUSE = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'unit th flat "Townhouse" "House {n}" floors 2',
  '  room living "Living {n}" living 4.5 x 5 at 0,0',
  '  room stair "Stair {n}" stair 1 x 4 north of living align west through 2',
  '  room kitchen "Kitchen {n}" kitchen 3.4 x 4 east of stair',
  '  door d-in in living south, centred, 0.9 wide',
  '  opening o-st between living and stair, centred, 0.9 wide',
  'storey 2',
  '  room bed1 "Bedroom {n}" bedroom 4.5 x 5 at 0,0',
  '  room landing "Landing {n}" corridor 1.2 x 4 east of stair',
  '  room bed2 "Small bedroom {n}" bedroom 2.1 x 4 east of landing',
  '  opening o-up between stair and landing, centred, 0.9 wide',
  '  door d-bed1 between landing and bed1, centred, 0.8 wide',
  '  door d-bed2 between landing and bed2, centred, 0.8 wide',
  'end',
]
const GROUND = 'floor ground "Ground" level 0 elevation 0'
const FIRST = 'floor first "First" level 1 elevation 2.95'

const write = (...lines: string[]): ReturnType<typeof compileRoomsText> => compileRoomsText(lines.join('\n'))
const written = (...lines: string[]): FloorPlan => {
  const result = write(...lines)
  expect(result.problems).toEqual([])
  return result.plan! as unknown as FloorPlan
}
const refused = (...lines: string[]): { code: string; message: string } => {
  const result = write(...lines)
  expect(result.plan).toBeNull()
  return result.problems[0]!
}
const room = (plan: FloorPlan, id: string): Room => {
  const found = plan.rooms.find((r) => r.id === id)
  expect(found, id).toBeDefined()
  return found!
}
/** A room's box, its inside faces to the millimetre: west, south, east, north. */
const box = (r: Room, plan: FloorPlan): number[] => {
  const poly = roomPolygon(r, indexPlan(plan))
  const xs = poly.map((p) => p.x)
  const ys = poly.map((p) => p.y)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((v) => Math.round(v * 1000) / 1000)
}
/** The walls of a floor that run north-south, by where they stand and how thick they are. */
const crossWalls = (plan: FloorPlan, floor: string): string[] =>
  plan.walls
    .filter((w) => w.floor === floor && Math.abs(w.start[0] - w.end[0]) < 1e-9)
    .map((w) => `${w.start[0].toFixed(2)}/${w.thickness}`)
    .sort()

describe('a unit that holds several floors', () => {
  it('stands each storey of a row of houses over its own, with one pitch and the same party walls', () => {
    const result = write(...HOUSE, GROUND, 'repeat th 4 east as 1 at 0,0', FIRST)
    expect(result.problems).toEqual([])
    const plan = result.plan! as unknown as FloorPlan
    for (const n of [1, 2, 3, 4]) {
      const living = box(room(plan, `living-${n}`), plan)
      const bed = box(room(plan, `bed1-${n}`), plan)
      expect(room(plan, `living-${n}`).floor).toBe('ground')
      expect(room(plan, `bed1-${n}`).floor).toBe('first')
      expect(bed).toEqual(living)
      // The house's stair stands on both floors, in the same place.
      expect(box(room(plan, `first-stair-${n}`), plan)).toEqual(box(room(plan, `stair-${n}`), plan))
      expect(room(plan, `first-stair-${n}`).floor).toBe('first')
    }
    // The walls between the houses are where they are below, and as thick: never thinner or drifting.
    const party = (floor: string): string[] => crossWalls(plan, floor).filter((w) => ['4.55', '9.15', '13.75'].includes(w.split('/')[0]!))
    expect(party('ground')).toEqual(['13.75/0.1', '4.55/0.1', '9.15/0.1'])
    expect(party('first')).toEqual(party('ground'))
    // The answer says where the storey went, once for the row.
    expect(result.guesses.some((g) => g.includes("storey 2 of the 4 units 'th', '1' to '4', stands on floor 'first'"))).toBe(true)
    // The stair's own opening on each floor: none is carried up into a bedroom.
    expect(result.warnings.map((w) => w.code)).not.toContain('rooms/door-carried')
  })

  it('makes each house one home holding the rooms of both floors, so its bedrooms and area are whole', () => {
    const plan = written(...HOUSE, GROUND, 'repeat th 4 east as 1 at 0,0', FIRST)
    expect(plan.flats!.map((f) => f.id)).toEqual(['1', '2', '3', '4'])
    expect(plan.flats![0]).toEqual({
      id: '1',
      name: 'House 1',
      type: 'th',
      rooms: ['living-1', 'stair-1', 'kitchen-1', 'first-stair-1', 'bed1-1', 'landing-1', 'bed2-1'],
    })
    const flats = planFlats(plan)
    expect(flats[3]!.floors).toEqual(['ground', 'first'])
    expect(flats[3]!.unknown).toEqual([])
    const bedrooms = flats[3]!.rooms.filter((r) => room(plan, r.id).use === 'bedroom').length
    expect(bedrooms).toBe(2)
    expect(flatIssues(plan)).toEqual([])
  })

  it('places a house mirrored with every storey mirrored over it', () => {
    const plan = written(...HOUSE, GROUND, 'place th as A at 0,0', 'place th as B east of A mirror east-west', FIRST)
    expect(box(room(plan, 'bed1-B'), plan)).toEqual(box(room(plan, 'living-B'), plan))
    expect(box(room(plan, 'first-stair-B'), plan)).toEqual(box(room(plan, 'stair-B'), plan))
    // Mirrored, the stair is on the east side of house B.
    expect(box(room(plan, 'stair-B'), plan)[2]).toBeCloseTo(box(room(plan, 'living-B'), plan)[2], 6)
    expect(plan.flats!.find((f) => f.id === 'B')).toMatchObject({ mirrored: true })
  })

  it('names a storey above by its label on its floor, and places the floor\'s own rooms after it', () => {
    const plan = written(...HOUSE, GROUND, 'place th as 1 at 0,0', FIRST, 'room deck "Deck" - 4.5 x 2 north of 1 align west outdoor balcony')
    expect(box(room(plan, 'deck'), plan)[1]).toBeGreaterThan(box(room(plan, 'bed2-1'), plan)[3])
  })

  it('rises a stair to the top of a house of three storeys', () => {
    const plan = written(
      'walls outside 0.3 inside 0.1',
      'unit tall floors 3',
      '  room hall "Hall" corridor 3 x 4 at 0,0',
      '  room stair "Stair" stair 1 x 4 east of hall through top',
      'storey 2',
      '  room bed "Bedroom" bedroom 3 x 4 west of stair',
      'storey 3',
      '  room study "Study" study 3 x 4 west of stair',
      'end',
      GROUND,
      'place tall as 1 at 0,0',
      FIRST,
      'floor second "Second" level 2 elevation 5.9',
    )
    const stairs = plan.rooms.filter((r) => r.use === 'stair').map((r) => `${r.id}@${r.floor}`)
    expect(stairs).toEqual(['stair-1@ground', 'first-stair-1@first', 'second-stair-1@second'])
    expect(room(plan, 'study-1').floor).toBe('second')
    expect(box(room(plan, 'study-1'), plan)).toEqual(box(room(plan, 'hall-1'), plan))
    // A unit with floors that is no flat type makes no flat.
    expect(plan.flats).toBeUndefined()
  })

  it('writes a unit with floors line by line as a flat-type unit with a flat name too', () => {
    const plan = written(...HOUSE.map((l) => l.replace('"House {n}" floors 2', 'floors 2')), GROUND, 'place th as 1 at 0,0', FIRST)
    expect(plan.flats).toEqual([{ id: '1', type: 'th', rooms: ['living-1', 'stair-1', 'kitchen-1', 'first-stair-1', 'bed1-1', 'landing-1', 'bed2-1'] }])
  })
})

describe('a unit with floors refused', () => {
  const unit = (header: string, ...body: string[]): string[] => [header, '  room a "A" living 4 x 4 at 0,0', ...body, 'end']

  it('reads floors as a whole number from 2', () => {
    expect(refused(...unit('unit u floors 1'), GROUND, 'place u as 1 at 0,0').message).toContain("'floors' on a unit line takes how many storeys")
    expect(refused(...unit('unit u floors two'), GROUND, 'place u as 1 at 0,0').message).toContain("'two' is not one")
  })

  it('takes storey lines in order, only in a unit with floors, and a room on each', () => {
    expect(refused(...unit('unit u', 'storey 2', '  room b "B" bedroom 4 x 4 at 0,0')).message).toContain("Write 'floors <n>' on its unit line")
    expect(refused(...unit('unit u floors 2', 'storey 2', '  room b "B" bedroom 4 x 4 at 0,0', 'storey 3')).message).toContain('they are all started')
    expect(refused(...unit('unit u floors 3', 'storey 3', '  room b "B" bedroom 4 x 4 at 0,0')).message).toContain("the next is 'storey 2', not '3'")
    expect(refused(...unit('unit u floors 2')).message).toContain('storey 2 of unit \'u\' has no room of its own')
  })

  it('rises a room only to a storey of the unit above its own', () => {
    const through = (word: string): string => refused('unit u floors 2', `  room s "S" stair 1 x 4 at 0,0 through ${word}`, 'storey 2', '  room b "B" bedroom 4 x 4 east of s', 'end', GROUND, 'place u as 1 at 0,0', FIRST).message
    expect(through('3')).toContain("'through' takes the storey of the unit the room rises to")
    expect(through('1')).toContain("'1' is not one")
    expect(through('first')).toContain("'first' is not one")
    expect(refused('unit u', '  room s "S" stair 1 x 4 at 0,0 through first', 'end', GROUND, 'place u as 1 at 0,0', FIRST).message).toContain("a unit with 'floors <n>' on its line takes 'through <storey>'")
  })

  it('needs a floor written after its own for each storey above', () => {
    const problem = refused(...HOUSE, GROUND, 'place th as 1 at 0,0')
    expect(problem.code).toBe('rooms/unknown-floor')
    expect(problem.message).toContain("no floor is written after floor 'ground' for storey 2")
  })

  it('stands no storey on a floor that copies another', () => {
    expect(refused(...HOUSE, GROUND, 'place th as 1 at 0,0', 'floor first "First" level 1 copy ground').message).toContain("floor 'first' holds storey 2 of '1'")
    expect(refused(...HOUSE, GROUND, 'place th as 1 at 0,0', FIRST, 'copy ground').message).toContain('so it copies no floor')
  })

  it('places a unit with floors square for now', () => {
    expect(refused(...HOUSE, GROUND, 'place th as 1 at 0,0 turn 30', FIRST).message).toContain('cannot be turned or placed round a circle')
    expect(refused(...HOUSE, GROUND, 'repeat th 3 along arc radius 20 as 1', FIRST).message).toContain('cannot be turned or placed round a circle')
  })
})

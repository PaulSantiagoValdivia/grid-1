/**
 * WRT-95: units inside units. A unit's `place` and `repeat` lines are placed in its own frame
 * among its rooms, so a household that repeats its bedroom is written once and placed four times,
 * mirrored where it faces the other way. Ids and labels take every label round them, inner first.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../compile'
import { flatIssues } from '../../geometry/flats'
import { indexPlan } from '../../geometry/plan'
import { roomPolygon } from '../../geometry/room'
import type { FloorPlan, Room } from '../../types/floorplan'

/** Four households of fifteen bedrooms each, a hall and a day room, two of them mirrored. */
const CARE_HOME = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'unit bed',
  '  room r "Bedroom {n}" bedroom 3 x 4 at 0,0',
  '  room s "En-suite {n}" bathroom 1.8 x 2 east of r',
  '  door e between r and hall, 0.4 from west, 0.9 wide',
  '  door d between r and s, 0.3 from south, 0.8 wide',
  '  window w in r north, centred, 1.2 wide',
  'end',
  'unit household flat "Household" "Household {n}"',
  '  room hall "Hall {n}" corridor 39.9 x 2 at 0,0',
  '  repeat bed 8 east as A north of hall align west',
  '  repeat bed 7 east as B south of hall align west mirror north-south',
  '  room day "Day room {n}" living 4.9 x 5 south of hall align east',
  '  door dd between hall and day, centred, 1.2 wide',
  '  door in in hall west, centred, 1.2 wide',
  'end',
  'place household as 1 at 0,0',
  'place household as 2 east of 1 gap 0.3 mirror east-west',
  'place household as 3 at 0,20 mirror north-south',
  'place household as 4 east of 3 gap 0.3 mirror east-west mirror north-south',
]

const write = (...lines: string[]): ReturnType<typeof compileRoomsText> => compileRoomsText(lines.join('\n'))
const written = (...lines: string[]): FloorPlan => {
  const result = write(...lines)
  expect(result.problems).toEqual([])
  return result.plan! as unknown as FloorPlan
}
const refused = (...lines: string[]): { code: string; message: string; line: number | null } => {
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
/** The rooms of one placement, by their id less its label. */
const group = (plan: FloorPlan, label: string): Map<string, number[]> =>
  new Map(plan.rooms.filter((r) => r.id.endsWith(`-${label}`)).map((r) => [r.id.slice(0, -label.length - 1), box(r, plan)]))
const around = (boxes: Iterable<number[]>): number[] => {
  const all = [...boxes]
  return [Math.min(...all.map((b) => b[0]!)), Math.min(...all.map((b) => b[1]!)), Math.max(...all.map((b) => b[2]!)), Math.max(...all.map((b) => b[3]!))]
}
/** Placement `b` is placement `a` mirrored in its own box: east-west (x), north-south (y) or both. */
const expectMirrored = (plan: FloorPlan, a: string, b: string, mx: boolean, my: boolean): void => {
  const ga = group(plan, a)
  const gb = group(plan, b)
  expect([...gb.keys()].sort()).toEqual([...ga.keys()].sort())
  const [ax0, ay0, ax1, ay1] = around(ga.values()) as [number, number, number, number]
  const [bx0, by0] = around(gb.values()) as [number, number]
  const r3 = (v: number): number => Math.round(v * 1000) / 1000
  for (const [id, [w, s, e, n]] of ga as Map<string, [number, number, number, number]>) {
    const want = [
      r3(bx0 + (mx ? ax1 - e : w - ax0)),
      r3(by0 + (my ? ay1 - n : s - ay0)),
      r3(bx0 + (mx ? ax1 - w : e - ax0)),
      r3(by0 + (my ? ay1 - s : n - ay0)),
    ]
    expect(gb.get(id), id).toEqual(want)
  }
}

describe('units inside units', () => {
  it('writes four households of fifteen bedrooms in a few dozen lines', () => {
    expect(CARE_HOME.length).toBeLessThanOrEqual(30)
    const result = write(...CARE_HOME)
    expect(result.problems).toEqual([])
    const plan = result.plan! as unknown as FloorPlan
    expect(plan.rooms.filter((r) => r.use === 'bedroom')).toHaveLength(60)
    expect(plan.rooms).toHaveLength(4 * 32)
    // Every bedroom has its door to the hall, its en-suite door and its window; each hall its two doors.
    expect(plan.openings).toHaveLength(4 * (15 * 3 + 2))
    // Each household is one flat holding its bedrooms; a placement mirrored both ways is turned, not mirrored.
    expect(plan.flats!.map((f) => [f.id, f.rooms.length, f.mirrored ?? false])).toEqual([
      ['1', 32, false],
      ['2', 32, true],
      ['3', 32, true],
      ['4', 32, false],
    ])
    expect(flatIssues(plan)).toEqual([])
  })

  it('gives every room both labels, the inner first, the same on every writing', () => {
    const plan = written(...CARE_HOME)
    for (const id of ['hall-1', 'r-A1-1', 's-A8-1', 'r-B7-4', 'e-B7-4', 'w-A3-2', 'day-3', 'dd-2']) {
      expect([...plan.rooms.map((r) => r.id), ...plan.openings.map((o) => o.id)], id).toContain(id)
    }
    expect(room(plan, 'r-A1-1').name).toBe('Bedroom A1-1')
    expect(written(...CARE_HOME)).toEqual(plan)
  })

  it('places a row inside a unit in its frame: beside the hall, one pitch, mirrored to the other side', () => {
    const plan = written(...CARE_HOME)
    const hall = box(room(plan, 'hall-1'), plan)
    // The first row stands on the hall's north side, the second on its south, each beyond the 0.1 m wall.
    expect(box(room(plan, 'r-A1-1'), plan)[1]).toBeCloseTo(hall[3]! + 0.1, 6)
    expect(box(room(plan, 'r-B1-1'), plan)[3]).toBeCloseTo(hall[1]! - 0.1, 6)
    // The south row is mirrored: its bedrooms' en-suites stand against the hall, as the north row's do.
    expect(box(room(plan, 's-B1-1'), plan)[3]).toBeCloseTo(hall[1]! - 0.1, 6)
    // Each next bedroom is a unit's width and the wall between on.
    const pitch = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => box(room(plan, `r-A${k}-1`), plan)[0]!)
    expect(pitch.slice(1).map((x, k) => Math.round((x - pitch[k]!) * 1000) / 1000)).toEqual(Array(7).fill(5))
  })

  it('places a household mirrored as the mirror image of the first, its rows and doors with it', () => {
    const plan = written(...CARE_HOME)
    expectMirrored(plan, '1', '2', true, false)
    expectMirrored(plan, '1', '3', false, true)
    expectMirrored(plan, '1', '4', true, true)
    // Household 2's entrance is in its hall's east side, mirrored from household 1's west.
    const door = plan.openings.find((o) => o.id === 'in-2')!
    const wall = plan.walls.find((w) => w.id === door.wall)!
    expect(wall.start[0]).toBeCloseTo(wall.end[0], 6)
    expect(wall.start[0]).toBeGreaterThan(box(room(plan, 'hall-2'), plan)[2]!)
  })

  it('reads a room the inner unit names as the outer unit\'s room in that placement', () => {
    const plan = written(...CARE_HOME)
    for (const [door, hall] of [['e-A1-1', 'hall-1'], ['e-B3-2', 'hall-2'], ['e-A8-4', 'hall-4']] as const) {
      const wall = plan.walls.find((w) => w.id === plan.openings.find((o) => o.id === door)!.wall)!
      const h = box(room(plan, hall), plan)
      // The door's wall runs east-west along a face of that hall.
      expect(wall.start[1]).toBeCloseTo(wall.end[1], 6)
      expect([h[1]! - 0.05, h[3]! + 0.05].some((y) => Math.abs(wall.start[1] - y) < 1e-6), door).toBe(true)
    }
  })

  it('names inner placements by their labels, in the unit and on the floor after it, numbers too', () => {
    const plan = written(
      'walls outside 0.3 inside 0.1',
      'unit bed',
      '  room r "Room {n}" bedroom 3 x 3 at 0,0',
      '  door e between r and corridor, 1 from west, 0.9 wide',
      'end',
      'unit wing',
      '  room corridor "Corridor {n}" corridor 9.2 x 1.5 at 0,0',
      '  repeat bed 3 east as 1 north of corridor align west',
      '  room store "Store {n}" store 2 x 3 east of 3',
      '  door ds between store and r-3, 1 from south, 0.8 wide',
      'end',
      'place wing as W at 0,0',
      'room lounge "Lounge" living 4 x 3 north of 2-W align west',
    )
    expect(plan.rooms.map((r) => r.id)).toEqual(['corridor-W', 'r-1-W', 'r-2-W', 'r-3-W', 'store-W', 'lounge'])
    // 'east of 3' is the third room of the row; '1 from west' stays a length.
    expect(box(room(plan, 'store-W'), plan)[0]).toBeCloseTo(box(room(plan, 'r-3-W'), plan)[2]! + 0.1, 6)
    expect(plan.openings.find((o) => o.id === 'e-1-W')!.offset).toBeGreaterThan(0.9)
    expect(box(room(plan, 'lounge'), plan)[0]).toBeCloseTo(box(room(plan, 'r-2-W'), plan)[0]!, 6)
  })

  it('places units inside units inside units, every label taken in turn', () => {
    const plan = written(
      'walls outside 0.2 inside 0.1',
      'unit cell',
      '  room c "Cell {n}" bedroom 3 x 3 at 0,0',
      'end',
      'unit pair',
      '  place cell as a at 0,0',
      '  place cell as b east of a',
      'end',
      'unit quad',
      '  place pair as p at 0,0',
      '  place pair as q north of p mirror north-south',
      'end',
      'place quad as Q at 0,0',
      'place quad as R east of Q mirror east-west',
    )
    expect(plan.rooms.map((r) => r.id)).toEqual(['c-a-p-Q', 'c-b-p-Q', 'c-a-q-Q', 'c-b-q-Q', 'c-a-p-R', 'c-b-p-R', 'c-a-q-R', 'c-b-q-R'])
    expectMirrored(plan, 'Q', 'R', true, false)
    // Mirrored east-west, the first cell of R stands at its east end.
    expect(box(room(plan, 'c-a-p-R'), plan)[2]).toBeGreaterThan(box(room(plan, 'c-b-p-R'), plan)[2]!)
  })

  it('mirrors a row written from a room inside a unit to line up on the other side', () => {
    const plan = written(
      'walls outside 0.2 inside 0.1',
      'unit bed',
      '  room r "Room {n}" bedroom 3 x 3 at 0,0',
      'end',
      'unit block',
      '  room hall "Hall {n}" corridor 2 x 5 at 0,0',
      '  repeat bed 2 east of hall as A',
      'end',
      'place block as 1 at 0,0',
      'place block as 2 at 0,10 mirror north-south',
    )
    expectMirrored(plan, '1', '2', false, true)
    // Mirrored north-south, the row lines up with the hall's north face, not its south.
    expect(box(room(plan, 'r-A1-2'), plan)[3]).toBeCloseTo(box(room(plan, 'hall-2'), plan)[3]!, 6)
  })

  it('places units inside each storey of a unit with floors', () => {
    const plan = written(
      'walls outside 0.3 inside 0.1 height 2.7',
      'unit bed',
      '  room r "Bedroom {n}" bedroom 3 x 4 at 0,0',
      '  door e between r and landing, centred, 0.8 wide',
      'end',
      'unit th flat "Townhouse" "House {n}" floors 2',
      '  room living "Living {n}" living 6.1 x 5 at 0,0',
      '  room stair "Stair {n}" stair 1 x 4 north of living align west through top',
      'storey 2',
      '  room landing "Landing {n}" corridor 5 x 1.2 east of stair align south',
      '  repeat bed 2 east as B north of landing align west',
      'end',
      'floor ground "Ground" level 0 elevation 0',
      'place th as 1 at 0,0',
      'floor first "First" level 1 elevation 2.95',
    )
    expect(room(plan, 'r-B1-1').floor).toBe('first')
    expect(room(plan, 'r-B2-1').floor).toBe('first')
    expect(plan.flats![0]!.rooms).toEqual(expect.arrayContaining(['living-1', 'r-B1-1', 'r-B2-1']))
    expect(plan.openings.map((o) => o.id)).toEqual(expect.arrayContaining(['e-B1-1', 'e-B2-1']))
  })

  it('numbers the units inside a placement by the level of the floor it is copied to', () => {
    const result = write(
      'walls outside 0.3 inside 0.1',
      'unit bed',
      '  room r "Bedroom {n}" bedroom 3 x 4 at 0,0',
      '  door e between r and hall, 0.4 from west, 0.9 wide',
      'end',
      'unit household',
      '  room hall "Hall {n}" corridor 9.2 x 2 at 0,0',
      '  repeat bed 3 east as A north of hall align west',
      'end',
      'floor f1 "First" level 1 elevation 3',
      'place household as {level}01 at 0,0',
      'floor f2 "Second" level 2 elevation 6 copy f1 with openings',
      'room deck "Deck" - 3 x 2 north of A2-201 align west outdoor balcony',
    )
    expect(result.problems).toEqual([])
    expect(result.warnings.map((w) => w.code)).not.toContain('rooms/id-changed')
    const plan = result.plan! as unknown as FloorPlan
    expect(plan.openings.map((o) => o.id)).toEqual(['e-A1-101', 'e-A2-101', 'e-A3-101', 'e-A1-201', 'e-A2-201', 'e-A3-201'])
    expect(box(room(plan, 'deck'), plan)[0]).toBeCloseTo(box(room(plan, 'r-A2-201'), plan)[0]!, 6)
  })

  it('turns a unit with units inside it as one', () => {
    const plan = written(
      'walls outside 0.2 inside 0.1',
      'unit cell',
      '  room c "Cell {n}" bedroom 3 x 3 at 0,0',
      'end',
      'unit pair',
      '  place cell as a at 0,0',
      '  place cell as b east of a',
      'end',
      'place pair as P at 0,0 turn 90',
    )
    const a = box(room(plan, 'c-a-P'), plan)
    const b = box(room(plan, 'c-b-P'), plan)
    // Turned a quarter, the second cell stands north of the first.
    expect(b[1]).toBeGreaterThan(a[3]!)
  })
})

describe('what a unit may not place inside it', () => {
  it('refuses a unit placed inside itself, directly or through another', () => {
    const p = refused('unit a', '  room ra "A" store 2 x 2 at 0,0', '  place b as 1 east of ra', 'end', 'unit b', '  room rb "B" store 2 x 2 at 0,0', '  place a as 2 east of rb', 'end', 'place a as A at 0,0')
    expect(p.code).toBe('rooms/syntax')
    expect(p.message).toContain("unit 'a' would be placed inside itself (a > b > a)")
  })

  it('refuses a unit with floors inside a unit', () => {
    const p = refused(
      'unit th floors 2', '  room a "A" living 3 x 3 at 0,0', 'storey 2', '  room b "B" bedroom 3 x 3 at 0,0', 'end',
      'unit row', '  place th as 1 at 0,0', 'end',
      'floor ground level 0', 'place row as R at 0,0', 'floor first level 1',
    )
    expect(p.message).toContain("unit 'th' holds several storeys, and a unit placed inside unit 'row' holds one")
  })

  it('refuses a flat type inside a flat type', () => {
    const p = refused('unit a flat "A"', '  room ra "A" bedroom 3 x 3 at 0,0', 'end', 'unit b flat "B"', '  place a as 1 at 0,0', 'end', 'place b as B at 0,0')
    expect(p.message).toContain("unit 'a' is a flat type, and so is 'b' or a unit around it")
  })

  it('refuses a turn or a row round an arc inside a unit, saying where to turn', () => {
    const cell = ['unit cell', '  room c "C" bedroom 3 x 3 at 0,0', 'end']
    const turned = refused(...cell, 'unit pair', '  place cell as a at 0,0 turn 90', 'end', 'place pair as P at 0,0')
    expect(turned.message).toContain("inside unit 'pair', unit 'cell' is placed square to it")
    expect(turned.line).toBe(5)
    const arc = refused(...cell, 'unit ring', '  repeat cell 4 along arc radius 6 as a', 'end', 'place ring as R at 0,0')
    expect(arc.message).toContain("inside unit 'ring', unit 'cell' is placed square to it")
  })

  it('refuses one line that places more units than a repeat may, counting those inside', () => {
    const p = refused('unit cell', '  room c "C" store 1 x 1 at 0,0', 'end', 'unit row', '  repeat cell 30 east as a at 0,0', 'end', 'repeat row 20 north as R at 0,0')
    expect(p.message).toContain('this line places more than 500 units')
    expect(p.line).toBe(7)
  })

  it('names place and repeat among the lines a unit may hold', () => {
    const p = refused('unit a', '  room ra "A" store 2 x 2 at 0,0', '  copy ground', 'end', 'place a as A at 0,0')
    expect(p.message).toBe("Line 3: a unit may hold room, wall, door, window, opening, place and repeat lines, not 'copy'.")
  })
})

/**
 * WRT-92: a wing written square as a unit and turned (`place ... turn <deg> [about x,y]`), units
 * repeated round a circle (`repeat ... along arc radius <r>`), the unit's own lines naming its
 * sides in its own frame, and polygon rooms at an angle whose corners a script rounded getting the
 * walls the text states between them.
 */
import { describe, expect, it } from 'vitest'
import { indexPlan } from '../../geometry/plan'
import { roomArea } from '../../geometry/room'
import { parseFloorPlan, type FloorPlan, type Opening, type Wall } from '../../types/floorplan'
import { compileRoomsText, type RoomsResult } from '../compile'
import { readRoomsText } from '../read'

type P = readonly [number, number]

const rad = (deg: number): number => (deg * Math.PI) / 180
const turned = (p: P, deg: number, about: P = [0, 0]): P => {
  const [x, y] = [p[0] - about[0], p[1] - about[1]]
  return [about[0] + x * Math.cos(rad(deg)) - y * Math.sin(rad(deg)), about[1] + x * Math.sin(rad(deg)) + y * Math.cos(rad(deg))]
}

function written(text: string): { result: RoomsResult; plan: FloorPlan } {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return { result, plan: parseFloorPlan(result.plan) }
}

const WING = [
  'walls outside 0.35 inside 0.2 height 3',
  'unit wing',
  'room c1 "Class 1" office 7.5 x 8 at 0,0',
  'room c2 "Class 2" office 7.5 x 8 east of c1',
  'room c3 "Class 3" office 7.5 x 8 east of c2',
  'room k "Corridor" circulation * x 2.4 north of c1 until c3',
  'door d1 between c1 and k, centred, 0.9 wide',
  'door d2 between c2 and k, 1 from west, 0.9 wide',
  'door d3 between c3 and k, 1.5 from east, 0.9 wide',
  'window w1 in c1 south, centred, 2 wide',
  'window w2 in c3 east, 1 from south, 1.2 wide',
  'window w3 in k west, centred, 1 wide',
  'end',
]

const wing = (place: string): string => [...WING, place].join('\n')

/** The walls' length by thickness, in centimetres. */
function thicknesses(plan: FloorPlan): Record<number, number> {
  const out: Record<number, number> = {}
  for (const w of plan.walls) {
    const t = Math.round(w.thickness * 1000)
    out[t] = (out[t] ?? 0) + Math.hypot(w.end[0] - w.start[0], w.end[1] - w.start[1])
  }
  for (const t of Object.keys(out)) out[Number(t)] = Math.round(out[Number(t)]! * 100)
  return out
}

function areas(plan: FloorPlan): Record<string, number> {
  const index = indexPlan(plan)
  return Object.fromEntries(plan.rooms.map((r) => [r.id, Math.round(roomArea(r, index) * 100) / 100]))
}

/** Each opening: its kind, the rooms its wall bounds, its width, and the middle of it on the drawing. */
function openings(plan: FloorPlan): Record<string, { joins: string; at: P }> {
  const out: Record<string, { joins: string; at: P }> = {}
  for (const o of plan.openings as Opening[]) {
    const wall = plan.walls.find((w) => w.id === o.wall) as Wall
    const rooms = plan.rooms.filter((r) => r.boundary.includes(o.wall)).map((r) => r.id).sort()
    const L = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1])
    const s = o.offset + o.width / 2
    const at: P = [wall.start[0] + ((wall.end[0] - wall.start[0]) * s) / L, wall.start[1] + ((wall.end[1] - wall.start[1]) * s) / L]
    out[o.id] = { joins: `${o.type}:${rooms.join('+')}:${Math.round(o.width * 100)}:${wall.kind}`, at }
  }
  return out
}

const near = (a: P, b: P, within = 0.002): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) <= within

describe('a unit placed turned', () => {
  const square = written(wing('place wing as a at 0,0'))

  for (const deg of [10, 29, 30, 45, 90, 137.5]) {
    it(`writes the wing turned ${deg} degrees as it writes it square: the same walls, rooms and openings`, () => {
      const { result, plan } = written(wing(`place wing as a at 0,0 turn ${deg}`))
      expect(result.warnings).toEqual([])
      expect(plan.walls.length).toBe(square.plan.walls.length)
      expect(thicknesses(plan)).toEqual(thicknesses(square.plan))
      expect(areas(plan)).toEqual(areas(square.plan))
      const before = openings(square.plan)
      const after = openings(plan)
      expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort())
      for (const [id, o] of Object.entries(before)) {
        // The side a line names in the unit is the side it named before the turn.
        expect(after[id]!.joins, id).toBe(o.joins)
        expect(near(after[id]!.at, turned(o.at, deg)), id).toBe(true)
      }
      expect(result.guesses.some((g) => g.includes(`turned ${deg}° counter-clockwise about (0.00, 0.00)`))).toBe(true)
    })
  }

  it('turns about the point it is placed at, or the point written, and clockwise with the word', () => {
    const at = written(wing('place wing as a at 5,2 turn 30'))
    const about = written(wing('place wing as a at 5,2 turn 30 about 0,0'))
    const cw = written(wing('place wing as a at 5,2 turn 30 clockwise'))
    const ccw = written(wing('place wing as a at 5,2 turn -30'))
    const mid = (plan: FloorPlan, id: string): P => openings(plan)[id]!.at
    const base = openings(written(wing('place wing as a at 5,2')).plan)
    expect(near(mid(at.plan, 'w1-a'), turned(base['w1-a']!.at, 30, [5, 2]))).toBe(true)
    expect(near(mid(about.plan, 'w1-a'), turned(base['w1-a']!.at, 30, [0, 0]))).toBe(true)
    expect(near(mid(cw.plan, 'w1-a'), turned(base['w1-a']!.at, -30, [5, 2]))).toBe(true)
    expect(near(mid(ccw.plan, 'w1-a'), mid(cw.plan, 'w1-a'))).toBe(true)
  })

  it('turns a unit placed beside a room about the south-west corner of the box round it', () => {
    const text = [...WING, 'room hall "Hall" circulation 6 x 6 at -20,0', 'place wing as a east of hall align south gap 20 turn 30'].join('\n')
    const { plan } = written(text)
    const box = openings(written([...WING, 'room hall "Hall" circulation 6 x 6 at -20,0', 'place wing as a east of hall align south gap 20'].join('\n')).plan)
    // Placed square, the wing's south-west inside corner is 20 m east of the hall's south-east one: (6, 0).
    expect(near(openings(plan)['w1-a']!.at, turned(box['w1-a']!.at, 30, [6, 0]))).toBe(true)
  })

  it('turns a row of units as one', () => {
    const text = [
      'walls outside 0.3 inside 0.1 height 2.7',
      'unit cell',
      'room r "Room" bedroom 3 x 4 at 0,0',
      'window w in r north, centred, 1 wide',
      'end',
      'repeat cell 4 east as c1 at 10,10 turn 20',
    ].join('\n')
    const { result, plan } = written(text)
    expect(result.warnings).toEqual([])
    const square = written(text.replace(' turn 20', ''))
    expect(plan.walls.length).toBe(square.plan.walls.length)
    expect(thicknesses(plan)).toEqual(thicknesses(square.plan))
    const before = openings(square.plan)
    for (const [id, o] of Object.entries(openings(plan))) expect(near(o.at, turned(before[id]!.at, 20, [10, 10])), id).toBe(true)
    expect(result.guesses.some((g) => g.includes("4 units 'cell', 'c1' to 'c4', placed in a row and turned together 20°"))).toBe(true)
  })

  it('cuts a corner out of a room in a unit turned 29 degrees as it does square', () => {
    const text = (turn: string): string =>
      [
        'walls outside 0.3 inside 0.1 height 3',
        'unit hallwing',
        'room hall "Hall" circulation 10 x 6 at 0,0',
        'room niche "Niche" utility 2 x 1.5 inside hall corner ne',
        'door dn in niche south, centred, 0.8 wide',
        'end',
        `place hallwing as h at 3,4${turn}`,
      ].join('\n')
    const square = written(text(''))
    const { result, plan } = written(text(' turn 29'))
    expect(result.warnings).toEqual([])
    expect(areas(plan)).toEqual(areas(square.plan))
    expect(openings(plan)['dn-h']!.joins).toBe(openings(square.plan)['dn-h']!.joins)
  })

  it("reads the unit's wall lines and open sides in the unit's frame", () => {
    const text = (turn: string): string =>
      [
        'walls outside 0.3 inside 0.1 height 3',
        'unit pair',
        'room a "A" living 4 x 4 at 0,0',
        'room b "B" living 4 x 4 east of a open',
        'wall a south 0.5',
        'wall a west railing',
        'end',
        `place pair as p at 0,0${turn}`,
      ].join('\n')
    const square = written(text(''))
    const { plan } = written(text(' turn 33'))
    expect(thicknesses(plan)).toEqual(thicknesses(square.plan))
    const bound = (p: FloorPlan, room: string): Wall[] => p.walls.filter((w) => p.rooms.find((r) => r.id === room)!.boundary.includes(w.id))
    expect(bound(plan, 'a-p').filter((w) => w.thickness === 0.5)).toHaveLength(1)
    expect(bound(plan, 'a-p').filter((w) => w.railing === true)).toHaveLength(1)
    expect(plan.walls.filter((w) => w.virtual === true)).toHaveLength(square.plan.walls.filter((w) => w.virtual === true).length)
  })

  it('refuses a turn with no degrees and a point to turn about with no turn', () => {
    expect(compileRoomsText(wing('place wing as a at 0,0 turn')).problems[0]?.code).toBe('rooms/syntax')
    expect(compileRoomsText(wing('place wing as a at 0,0 turn 10 turn 20')).problems[0]?.code).toBe('rooms/syntax')
    const about = compileRoomsText(wing('place wing as a at 0,0 about 2,2'))
    expect(about.problems[0]?.code).toBe('rooms/syntax')
    expect(about.problems[0]?.message).toContain("'about x,y' is the point a unit turns about")
  })

  it('reads a turned wing back to text that writes the same walls, also without the text it was written from', () => {
    const { plan } = written(wing('place wing as a at 0,0 turn 30'))
    for (const file of [plan, { ...plan, written: undefined }]) {
      const reading = readRoomsText(file)
      const again = written(reading.text).plan
      expect(again.walls.length).toBe(plan.walls.length)
      expect(thicknesses(again)).toEqual(thicknesses(plan))
      expect(again.openings.map((o) => o.id).sort()).toEqual(plan.openings.map((o) => o.id).sort())
    }
  })
})

describe('units repeated round a circle', () => {
  const HOUSE = [
    'walls outside 0.3 inside 0.1 height 2.7',
    'unit house',
    'room liv "Living" living 6 x 5 at 0,0',
    'room bed "Bed" bedroom 3 x 4 north of liv',
    'room bath "Bath" bathroom 2.9 x 4 east of bed',
    'door d1 between liv and bed, centred, 0.8 wide',
    'door d0 in liv south, centred, 0.9 wide',
    'end',
  ]
  const crescent = (line: string): string => [...HOUSE, line].join('\n')

  /** The middle of the unit's south side: the middle of the front door, and the way the door's wall faces out of the living room. */
  const front = (plan: FloorPlan, label: string): P => openings(plan)[`d0-${label}`]!.at

  it('places each unit with the middle of its south side on the circle, facing the centre', () => {
    const { result, plan } = written(crescent('repeat house 10 along arc radius 30 as h1 about 5,-3 from 60'))
    expect(result.warnings).toEqual([])
    expect(plan.rooms.filter((r) => r.id.startsWith('liv-'))).toHaveLength(10)
    const angles = Array.from({ length: 10 }, (_, k) => {
      const at = front(plan, `h${k + 1}`)
      // The front door is in the outside wall, half its thickness out from the living room's face.
      expect(Math.hypot(at[0] - 5, at[1] + 3)).toBeCloseTo(30 - 0.15, 3)
      return (Math.atan2(at[1] + 3, at[0] - 5) * 180) / Math.PI
    })
    expect(angles[0]).toBeCloseTo(60, 3)
    const step = angles[1]! - angles[0]!
    // As far on as half of each unit's 6 m width and the 0.6 m gap take as a chord.
    expect(step).toBeCloseTo((2 * Math.asin(6.6 / 60) * 180) / Math.PI, 3)
    for (let k = 1; k < 10; k++) expect(((angles[k]! - angles[k - 1]! + 540) % 360) - 180).toBeCloseTo(step, 3)
    expect(result.guesses.some((g) => g.startsWith("Line 9: 10 units 'house', 'h1' to 'h10', placed round a circle of radius 30.00 m about (5.00, -3.00), from 60°"))).toBe(true)
  })

  it('steps by the degrees written, clockwise with the word, the gap written and the settings of the ends', () => {
    const { plan } = written(crescent('repeat house 5 along arc radius 40 as h1 from 270 every 12 clockwise'))
    const angle = (label: string): number => {
      const at = front(plan, label)
      return (Math.atan2(at[1], at[0]) * 180) / Math.PI
    }
    expect(angle('h1')).toBeCloseTo(-90, 3)
    expect(angle('h2')).toBeCloseTo(-102, 3)
    expect(angle('h5')).toBeCloseTo(-138, 3)
    const wide = written(crescent('repeat house 3 along arc radius 30 as h1 gap 2')).plan
    const at = (label: string): number => (Math.atan2(front(wide, label)[1], front(wide, label)[0]) * 180) / Math.PI
    expect(at('h2') - at('h1')).toBeCloseTo((2 * Math.asin(8 / 60) * 180) / Math.PI, 3)
  })

  it('refuses a circle too small for two units side by side, more than one round, and a line it cannot read', () => {
    const tight = compileRoomsText(crescent('repeat house 3 along arc radius 3 as h1'))
    expect(tight.problems[0]?.code).toBe('rooms/size')
    expect(tight.problems[0]?.message).toContain('more than its diameter')
    const round = compileRoomsText(crescent('repeat house 40 along arc radius 30 as h1'))
    expect(round.problems[0]?.code).toBe('rooms/size')
    expect(round.problems[0]?.message).toContain('further than once round it')
    expect(compileRoomsText(crescent('repeat house 31 along arc radius 30 as h1 every 12')).problems[0]?.code).toBe('rooms/size')
    for (const line of ['repeat house 3 along arc as h1', 'repeat house 3 along arc radius 30 as h1 at 0,0', 'repeat house 3 along arc radius 0 as h1', 'repeat house 3 along arc radius 30 as h1 every 0']) {
      expect(compileRoomsText(crescent(line)).problems[0]?.code, line).toBe('rooms/syntax')
    }
  })
})

describe('polygon rooms at an angle, their corners rounded by a script', () => {
  const rect = (x: number, y: number, w: number, d: number): P[] => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]]
  const wingRooms: Array<[string, string, P[]]> = [
    ['c1', 'office', rect(0, 0, 7.5, 8)],
    ['c2', 'office', rect(7.7, 0, 7.5, 8)],
    ['c3', 'office', rect(15.4, 0, 7.5, 8)],
    ['k', 'circulation', rect(0, 8.2, 22.9, 2.4)],
  ]
  const text = (deg: number, places: number): string =>
    [
      'walls outside 0.35 inside 0.2 height 3',
      ...wingRooms.map(([id, use, poly]) => `room ${id} "${id}" ${use} polygon ${poly.map((p) => turned(p, deg).map((v) => Number(v.toFixed(places))).join(',')).join(' ')}`),
      'door d1 between c1 and k, centred, 0.9 wide',
      'door d2 between c2 and c1, centred, 0.9 wide',
    ].join('\n')

  for (const places of [2, 3]) {
    for (const deg of [30, 45]) {
      it(`gets the stated 0.2 m inside walls at ${deg} degrees with corners to ${places === 2 ? 'the centimetre' : 'the millimetre'}`, () => {
        const { result, plan } = written(text(deg, places))
        const inside = plan.walls.filter((w) => w.kind !== 'exterior')
        expect(inside.length).toBeGreaterThanOrEqual(5)
        expect([...new Set(inside.map((w) => w.thickness))]).toEqual([0.2])
        expect(result.warnings.map((w) => w.code)).not.toContain('rooms/wall-from-gap')
        expect(Object.values(openings(plan)).map((o) => o.joins).sort()).toEqual(['door:c1+c2:90:interior', 'door:c1+k:90:interior'])
      })
    }
  }
})

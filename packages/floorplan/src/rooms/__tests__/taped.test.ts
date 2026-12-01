/**
 * WRT-97: lengths taped on site written in rooms text (`taped <room> <side> <length>`, corner to
 * corner, `raw taped`), a wall placed by its face (`face` on a wall line), and the read-back giving
 * both again.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText, readRoomsText } from '../index'
import { tapedEntry, tapedOfLine, tapedPlaceOf, TapedRefused } from '../taped'
import { parseFloorPlan, safeParseFloorPlan, statedWall, type FloorPlan, type Wall } from '../../types/floorplan'
import { tapedLengths } from '../../geometry/taped'
import { indexPlan } from '../../geometry/plan'
import { roomArea } from '../../geometry/room'

function written(text: string): { plan: FloorPlan; raw: Record<string, unknown>; guesses: readonly string[] } {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return { plan: parseFloorPlan(result.plan), raw: result.plan as unknown as Record<string, unknown>, guesses: result.guesses }
}

function refused(text: string): string {
  const result = compileRoomsText(text)
  expect(result.plan).toBeNull()
  return result.problems.map((p) => p.message).join('\n')
}

const KITCHEN = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room kitchen "Kitchen" kitchen 4.2 x 3.6 at 0,0',
  'room hall "Hall" corridor 1.2 x 3.6 east of kitchen',
  'door d1 between kitchen and hall, centred, 0.9 wide',
  'door front in hall south, centred, 0.9 wide',
]

/** An L-shaped room: two sides face north and two face east. */
const ELL = ['walls outside 0.3 inside 0.1', 'room l "Ell" living polygon 0,0 6,0 6,3 3,3 3,6 0,6', 'door front in l south, centred, 0.9 wide']

const wallsOf = (plan: FloorPlan, room: string): Wall[] => {
  const index = indexPlan(plan)
  return plan.rooms.find((r) => r.id === room)!.boundary.map((id) => index.wallsById.get(id)!)
}

describe('taped lines', () => {
  it('records a side, a diagonal and a tolerance, each set against the drawing', () => {
    const { plan, guesses } = written([...KITCHEN, 'taped kitchen north 4.2', 'taped kitchen sw to ne 5.532', 'taped hall east 3600mm within 0.01 id h-east'].join('\n'))
    expect(plan.taped).toHaveLength(3)
    const [side, diagonal, hall] = plan.taped!
    expect(side!.room).toBe('kitchen')
    expect(side!.wall).toBeDefined()
    expect(diagonal!.from).toHaveLength(2)
    expect(hall).toMatchObject({ id: 'h-east', room: 'hall', length: 3.6, tolerance: 0.01 })
    const rows = tapedLengths(plan)
    expect(rows.map((r) => r.state)).toEqual(['agrees', 'agrees', 'agrees'])
    expect(rows[0]!.drawn).toBeCloseTo(4.2, 4)
    expect(rows[1]!.drawn).toBeCloseTo(Math.hypot(4.2, 3.6), 4)
    expect(guesses.filter((g) => g.includes('kept beside the drawing as a check'))).toHaveLength(3)
  })

  it('names each corner by ne or by its two sides, in the order written', () => {
    const { plan } = written([...KITCHEN, 'taped kitchen ne to sw 5.532', 'taped kitchen north/east to south/west 5.532', 'taped kitchen east/north to south/west 5.532'].join('\n'))
    const [a, b, c] = plan.taped!
    expect(a!.from).toEqual(b!.from)
    expect(a!.to).toEqual(b!.to)
    expect(c!.from).toEqual([...a!.from!].reverse())
    expect(tapedLengths(plan).every((r) => r.state === 'agrees')).toBe(true)
  })

  it('counts sides facing one way from the west, then the south, and refuses what does not say which', () => {
    const { plan } = written([...ELL, 'taped l north.2 3', 'taped l east.1 3', 'taped l north.2/east.2 to sw 6.708'].join('\n'))
    const rows = tapedLengths(plan)
    expect(rows.map((r) => r.state)).toEqual(['agrees', 'agrees', 'agrees'])
    expect(rows[2]!.drawn).toBeCloseTo(Math.hypot(6, 3), 4)
    expect(refused([...ELL, 'taped l north 3'].join('\n'))).toMatch(/2 sides of room 'l' face north: write which, one of north\.1, north\.2/)
    expect(refused([...ELL, 'taped l ne to sw 6'].join('\n'))).toMatch(/room 'l' has 3 corners ne: write which/)
    expect(refused([...ELL, 'taped l north.1/east.2 to sw 6'].join('\n'))).toMatch(/sides north\.1 and east\.2 of room 'l' meet at no corner/)
  })

  it('refuses a room, a side or a length it cannot set, naming what to write', () => {
    expect(refused([...KITCHEN, 'taped pantry north 2'].join('\n'))).toMatch(/Line 6: the plan has no room 'pantry'\. Its rooms: kitchen, hall\./)
    expect(refused([...KITCHEN, 'taped kitchen ne 2'].join('\n'))).toMatch(/room 'kitchen' has no side facing ne\. Its sides: /)
    expect(refused([...KITCHEN, 'taped kitchen north'].join('\n'))).toMatch(/needs the length taped/)
    expect(refused([...KITCHEN, 'taped kitchen north 4.2 colour red'].join('\n'))).toMatch(/'colour' is not understood on a taped line/)
    expect(refused([...KITCHEN, 'taped kitchen sw to sw 2'].join('\n'))).toMatch(/not from sw to itself/)
    expect(refused([...KITCHEN, 'taped kitchen north 4.2 id t1', 'taped kitchen south 4.2 id t1'].join('\n'))).toMatch(/the id 't1' names the taped length on line 6 already/)
  })

  it('takes a room written on several floors as on the floor it is under, and a raw entry as it is', () => {
    const text = [
      'floor ground "Ground" level 0',
      'room bed "Bed" bedroom 3 x 3 at 0,0',
      'door d1 in bed south, centred, 0.9 wide',
      'floor first "First" level 1',
      'room bed "Bed" bedroom 4 x 3 at 0,0',
      'door d1 in bed south, centred, 0.9 wide',
      'taped bed north 4',
      'raw taped {"room": "bed", "wall": "nowhere", "length": 2}',
    ].join('\n')
    const { plan } = written(text)
    expect(plan.taped![0]!.room).toBe('first-bed')
    expect(plan.taped![1]).toEqual({ room: 'bed', wall: 'nowhere', length: 2 })
    expect(tapedLengths(plan).map((r) => r.state)).toEqual(['agrees', 'not-measured'])
  })

  it('reads the same words for a tool, with no line in front of a refusal', () => {
    const { plan } = written(KITCHEN.join('\n'))
    const place = tapedPlaceOf(plan)
    const entry = tapedEntry(tapedOfLine('taped kitchen west 3.6'), place)
    expect(entry.wall).toBe(wallsOf(plan, 'kitchen').find((w) => w.start[0] === w.end[0] && w.start[0] < 0)!.id)
    expect(() => tapedEntry(tapedOfLine('taped kitchen up 3.6'), place)).toThrow(TapedRefused)
    try {
      tapedEntry(tapedOfLine('taped cellar west 3.6'), place)
    } catch (error) {
      expect((error as Error).message).toMatch(/^the plan has no room 'cellar'/)
    }
  })
})

describe('a wall placed by its face', () => {
  const FACED = [...KITCHEN, 'wall kitchen north 0.3 face', 'wall between kitchen and hall face hall']

  it('writes the wall by the room\'s face, and the reading puts it back on its centre line', () => {
    const plain = written(KITCHEN.join('\n'))
    const { plan, raw } = written(FACED.join('\n'))
    const north = plan.walls.find((w) => w.placedBy !== undefined && w.start[1] === w.end[1])!
    expect(north).toBeDefined()
    const same = plain.plan.walls.find((w) => w.id === north.id)!
    expect(north.start[0]).toBeCloseTo(same.start[0], 6)
    expect(north.start[1]).toBeCloseTo(same.start[1], 6)
    // The file holds the face toward the kitchen: half the thickness inside the centre line.
    const file = (raw['walls'] as Record<string, unknown>[]).find((w) => w['id'] === north.id)!
    expect(file['face']).toBeDefined()
    expect((file['start'] as number[])[1]).toBeCloseTo(3.6, 6)
    const between = plan.walls.find((w) => w.placedBy !== undefined && w.start[0] === w.end[0])!
    const fileBetween = (raw['walls'] as Record<string, unknown>[]).find((w) => w['id'] === between.id)!
    expect((fileBetween['start'] as number[])[0]).toBeCloseTo(4.3, 6)
  })

  it('keeps the room its face was taped in the same size when the wall grows', () => {
    const { plan } = written(FACED.join('\n'))
    const north = plan.walls.find((w) => w.placedBy !== undefined && w.start[1] === w.end[1])!
    const file = { ...plan, walls: plan.walls.map((w) => (w.id === north.id ? { ...statedWall(w), thickness: 0.5 } : statedWall(w))) }
    const thicker = parseFloorPlan(file)
    const kitchen = thicker.rooms.find((r) => r.id === 'kitchen')!
    expect(roomArea(kitchen, indexPlan(thicker))).toBeCloseTo(4.2 * 3.6, 3)
    // A wall placed by its centre line grows into the room as much as out of it.
    const plain = parseFloorPlan({ ...file, walls: file.walls.map((w) => (w.id === north.id ? { ...w, face: undefined, start: north.start, end: north.end } : w)) })
    expect(roomArea(plain.rooms.find((r) => r.id === 'kitchen')!, indexPlan(plain))).toBeCloseTo(4.2 * 3.5, 3)
  })

  it('refuses a face on a dividing line or naming a room the wall does not stand beside', () => {
    expect(refused([...KITCHEN, 'wall between kitchen and hall virtual face'].join('\n'))).toMatch(/a dividing line has no faces/)
    expect(refused([...KITCHEN, 'wall between kitchen and hall face porch'].join('\n'))).toMatch(/'face porch' names a room this wall does not stand beside/)
    expect(refused([...KITCHEN, 'wall kitchen north face hall'].join('\n'))).toMatch(/write 'face' alone, or 'face kitchen'/)
  })
})

describe('the read-back', () => {
  it('writes the taped lines and the face words again, rooms first', () => {
    const { plan } = written([...KITCHEN, 'wall kitchen north face', 'wall between kitchen and hall face hall', 'taped kitchen north 4.2', 'taped kitchen sw to ne 5.532', 'taped hall east 3.6 within 0.01 id h-east'].join('\n'))
    const reading = readRoomsText(plan)
    expect(reading.rawFloors).toEqual([])
    expect(reading.text).toContain('taped kitchen north 4.2')
    expect(reading.text).toContain('taped kitchen sw to ne 5.532')
    expect(reading.text).toContain('taped hall east 3.6 within 0.01 id h-east')
    expect(reading.text).toMatch(/wall kitchen north[^\n]*face/)
    expect(reading.text).toMatch(/face hall/)
    const again = safeParseFloorPlan(compileRoomsText(reading.text).plan)!
    expect(again.taped).toEqual(plan.taped)
    expect(again.walls.filter((w) => w.placedBy !== undefined).map((w) => [w.id, w.placedBy])).toEqual(plan.walls.filter((w) => w.placedBy !== undefined).map((w) => [w.id, w.placedBy]))
  })

  it('gives raw what its words cannot give back', () => {
    const { plan } = written(KITCHEN.join('\n'))
    const kitchenWall = wallsOf(plan, 'kitchen')[0]!.id
    const odd: FloorPlan = { ...plan, taped: [{ room: 'kitchen', wall: 'gone', length: 2 }, { room: 'kitchen', wall: kitchenWall, length: 4.21234567 }] }
    const text = readRoomsText(odd).text
    expect(text).toContain('raw taped {"room":"kitchen","wall":"gone","length":2}')
    expect(text).toContain(`"wall":"${kitchenWall}","length":4.21234567`)
    expect(safeParseFloorPlan(compileRoomsText(text).plan)!.taped).toEqual(odd.taped)
  })
})

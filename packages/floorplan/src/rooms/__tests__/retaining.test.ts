/**
 * WRT-89: rooms text for a wall that holds earth back (`retaining`), a wall with a sloping top or
 * a stated top level (`height <h> to <h>`, `top <level> [to <level>]`) and a ramp or cutting open
 * to the sky (`open above`), and what the earth, the storeys, the section and the 3D make of them.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../index'
import { parseFloorPlan, type FloorPlan, type Wall } from '../../types/floorplan'
import { planEarth } from '../../geometry/earth'
import { wallTopProfile, wallPeak } from '../../geometry/roofs'
import { floorElevations } from '../../geometry/elevations'
import { planEnvelope } from '../../geometry/envelope'
import { validatePlan } from '../../geometry/validate'
import { indexPlan } from '../../geometry/plan'
import { planSection } from '../../geometry/section'

function write(text: string): FloorPlan {
  const written = compileRoomsText(text)
  expect(written.problems).toEqual([])
  return parseFloorPlan(written.plan)
}

function refused(text: string): string {
  const written = compileRoomsText(text)
  expect(written.problems.length).toBeGreaterThan(0)
  return written.problems.map((p) => p.message).join('\n')
}

const wallOf = (plan: FloorPlan, pick: (w: Wall) => boolean): Wall => {
  const found = plan.walls.filter(pick)
  expect(found).toHaveLength(1)
  return found[0]!
}

// A terrace at the house's level and the garden behind it, 1.2 m higher, held back by a wall.
const TERRACE = [
  'walls outside 0.3 inside 0.1 height 3',
  'room living "Living" living 6 x 5 at 0,0',
  'room terrace "Terrace" - 6 x 4 north of living outdoor terrace',
  'room garden "Garden" - 6 x 5 north of terrace outdoor garden floor 1.2',
  'wall between terrace and garden 0.3 retaining height 1.5',
]

describe('a wall that holds earth back', () => {
  it('holds the garden behind a terrace, its earth on the garden side and its height from the garden\'s floor', () => {
    const plan = write(TERRACE.join('\n'))
    const wall = wallOf(plan, (w) => w.retains !== undefined)
    // The garden lies north: seen from the wall's start to its end, the earth is on that side.
    const dx = wall.end[0] - wall.start[0]
    expect(wall.retains).toBe(dx > 0 ? 'left' : 'right')
    const earth = planEarth(plan)
    const face = earth.retaining.find((f) => f.wall === wall.id)!
    expect(face.stated).toBe(true)
    expect(face.retained).toBeCloseTo(1.2, 6)
    expect(face.area).toBeCloseTo(face.length * 1.2, 6)
    expect(face.share).toBeCloseTo(1.2 / 1.5, 6)
  })

  it('names the room the earth is on, or refuses when the two stand level', () => {
    const named = write([...TERRACE.slice(0, 4), 'wall between terrace and garden 0.3 retaining garden height 1.5'].join('\n'))
    expect(planEarth(named).retaining.filter((f) => f.stated)).toHaveLength(1)
    const level = [
      'walls outside 0.3 inside 0.1 height 3',
      'room a "A" living 4 x 4 at 0,0',
      'room b "B" living 4 x 4 east of a',
      'wall between a and b 0.3 retaining',
    ].join('\n')
    expect(refused(level)).toContain("Write 'retaining <room>'")
    expect(refused([...TERRACE.slice(0, 4), 'wall between terrace and garden 0.3 retaining living'].join('\n'))).toContain("Name 'terrace' or 'garden'")
    expect(refused([...TERRACE.slice(0, 4), 'wall terrace east virtual retaining'].join('\n'))).toContain('holds no earth back')
  })

  it('holds the hill over a stepped block\'s top floor past its storey, with no question about its height', () => {
    const text = [
      'walls outside 0.4 inside 0.1 height 3',
      'floor ground "Ground" height 3',
      'room flat "Flat" living 8 x 6 at 0,0',
      'wall flat north 0.4 retaining height 6',
      'ground 5',
    ].join('\n')
    const plan = write(text)
    const wall = wallOf(plan, (w) => w.retains !== undefined)
    expect(wall.height).toBe(6)
    // Outside, so the earth is on its outside face.
    const issues = validatePlan(plan, indexPlan(plan)).issues
    expect(issues.filter((i) => i.code === 'wall/above-storey' || i.code === 'wall/size-question')).toEqual([])
    // It does not lift its storey.
    expect(floorElevations(plan).floors.get('ground')!.clearHeight).toBe(3)
    const face = planEarth(plan).retaining.find((f) => f.wall === wall.id)!
    expect(face.retained).toBeCloseTo(5, 6)
    expect(face.area).toBeCloseTo(face.length * 5, 6)
  })
})

describe('a wall with a sloping or stated top', () => {
  const STREET = [
    'walls outside 0.3 inside 0.1 height 3',
    'room store "Store" storage 10 x 4 at 0,0',
    'wall store south height 3 to 1',
  ]

  it('slopes from its west end to its east end, followed by its top profile', () => {
    const plan = write(STREET.join('\n'))
    const wall = wallOf(plan, (w) => w.heightEnd !== undefined)
    const west = wall.start[0] < wall.end[0] ? wall.height : wall.heightEnd!
    const east = wall.start[0] < wall.end[0] ? wall.heightEnd! : wall.height
    expect(west).toBe(3)
    expect(east).toBe(1)
    const profile = wallTopProfile(plan, wall)!
    expect(profile[0]!.z).toBe(wall.height)
    expect(profile[profile.length - 1]!.z).toBe(wall.heightEnd)
    expect(wallPeak(plan, wall)).toBe(3)
  })

  it('takes a top level from the floors\' datum, less its floor\'s elevation', () => {
    const plan = write(['walls outside 0.3 inside 0.1 height 3', 'floor lower "Lower" elevation -3', 'room ramp "Ramp" parking 4 x 12 at 0,0', 'wall ramp west top 0.5 to -1.5'].join('\n'))
    const wall = wallOf(plan, (w) => w.heightEnd !== undefined)
    // Runs north-south: the first level is at its south end.
    const south = wall.start[1] < wall.end[1] ? wall.height : wall.heightEnd!
    const north = wall.start[1] < wall.end[1] ? wall.heightEnd! : wall.height
    expect(south).toBeCloseTo(3.5, 6)
    expect(north).toBeCloseTo(1.5, 6)
  })

  it('refuses a top level on a floor whose level is not known, and one below its floor', () => {
    expect(refused(['walls outside 0.3 inside 0.1 height 3', 'floor first "First" level 1', 'room a "A" living 4 x 4 at 0,0', 'wall a north top 5'].join('\n'))).toContain("states no elevation")
    expect(refused(['walls outside 0.3 inside 0.1 height 3', 'room a "A" living 4 x 4 at 0,0', 'wall a north top -1'].join('\n'))).toContain('no higher than the floor')
  })
})

describe('a ramp or cutting open to the sky', () => {
  const CUTTING = [
    'walls outside 0.3 inside 0.1 height 3',
    'floor basement "Basement" level -1 elevation -3',
    'room park "Car park" parking 12 x 12 at 0,0',
    'room ramp "Ramp" parking 4 x 12 east of park open above',
    'wall ramp east 0.3 retaining top 0 to -2.5',
    'wall ramp north 0.3 retaining',
    'floor ground "Ground" level 0',
    'room hall "Hall" office 12 x 12 at 0,0',
    'ground 0',
  ]

  it('is open air with no roof over it, and its walls hold the street back as their tops fall', () => {
    const plan = write(CUTTING.join('\n'))
    const ramp = plan.rooms.find((r) => r.id === 'ramp')!
    expect(ramp.outdoor).toBe('other')
    expect(ramp.roofed).toBe(false)
    expect(ramp.use).toBe('parking')
    const env = planEnvelope(plan).floors.find((f) => f.floor === 'basement')!
    // Nothing is laid or buried over the ramp: only the car park's 12 x 12 at most.
    const over = (env.roof?.area ?? 0) + (env.buried?.area ?? 0)
    expect(over).toBeLessThan(12.7 * 12.7)
    const earth = planEarth(plan)
    const east = wallOf(plan, (w) => w.retains !== undefined && w.heightEnd !== undefined)
    const face = earth.retaining.find((f) => f.wall === east.id)!
    expect(face.stated).toBe(true)
    // The ground is 3 m over the basement's floor; the top falls from 3 m to 0.5 m, and holds it all.
    expect(face.retained).toBeCloseTo(3, 6)
    expect(face.area).toBeCloseTo(face.length * 1.75, 6)
    // The wall between the car park and the open ramp faces air, so it holds no earth.
    const between = wallOf(plan, (w) => w.id.includes('park-ramp'))
    expect(earth.retaining.some((f) => f.wall === between.id)).toBe(false)
  })

  it('is drawn in section with no roof over it, dug out of the earth, its walls cut to their falling tops', () => {
    const across = { from: { x: -2, y: 6 }, to: { x: 20, y: 6 }, toward: 'left' as const }
    const open = planSection(write(CUTTING.join('\n')), across)
    const covered = planSection(write(CUTTING.map((l) => l.replace(' open above', '')).join('\n')), across)
    const roofsPast = (s: typeof open): number => s.parts.filter((p) => p.kind === 'roof' && p.rings.flat().some((q) => q.x > 15)).length
    expect(roofsPast(covered)).toBeGreaterThan(0)
    expect(roofsPast(open)).toBe(0)
    // No earth stands over the ramp's floor in the cut: its middle, 16.4 m along, is dug.
    const earthOver = (s: typeof open): boolean => s.ground.earth.pieces.some((p) => p.outline.some((q) => q.x > 15 && q.x < 18 && q.y > -2.9))
    expect(earthOver(open)).toBe(false)
    const east = open.parts.find((p) => p.kind === 'wall' && p.id === 'basement-ext-east')!
    expect(east.retaining).toBe(true)
    // Its top halfway along falls from 3 m to 0.5 m: about 1.75 m over the basement floor at -3.
    expect(Math.max(...east.rings.flat().map((q) => q.y))).toBeCloseTo(-1.25, 1)
  })
})

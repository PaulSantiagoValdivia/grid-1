/** WRT-104: a wall that is all glass, written in rooms text, drawn and rendered as glass. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { wallGlazed } from '../../geometry/partTypes'
import { buildFloorPlan } from '../../geometry/floorplan'
import { buildScene } from '../../geometry/scene3d'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'
import { GLAZED_WALL_TYPE, keptTypes } from '../glazedWalls'

function written(text: string): FloorPlan {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

const glass = (plan: FloorPlan) => plan.walls.filter((w) => wallGlazed(plan, w))

const OFFICE = `plan "Glass"
walls outside 0.3 inside 0.1 height 3
room lobby "Lobby" corridor 6 x 5 at 0,0
room office "Office" office 4 x 5 east of lobby
`

describe('a glazed wall in rooms text', () => {
  it('makes an outside side glass, with the glazed type in the plan and no window written', () => {
    const plan = written(`${OFFICE}wall lobby south glazed\n`)
    expect(glass(plan)).toHaveLength(1)
    expect(glass(plan)[0]!.wallType).toBe(GLAZED_WALL_TYPE.id)
    expect(plan.types?.walls).toEqual([GLAZED_WALL_TYPE])
    expect(plan.openings).toEqual([])
    // Its thickness and kind are the side's, as before.
    expect(glass(plan)[0]).toMatchObject({ thickness: 0.3, kind: 'exterior' })
  })

  it('reads glass and curtain-wall as glazed, and a glazed partition between two rooms', () => {
    expect(glass(written(`${OFFICE}wall lobby south curtain-wall\n`))).toHaveLength(1)
    const plan = written(`${OFFICE}wall between lobby and office glass\n`)
    expect(glass(plan).map((w) => w.kind)).toEqual(['interior'])
  })

  it('makes every side no room faces glass with edge glazed', () => {
    const plan = written(`${OFFICE.replace('east of lobby', 'east of lobby edge glazed')}`)
    const office = plan.rooms.find((r) => r.id === 'office')!
    const outside = office.boundary.filter((id) => plan.walls.find((w) => w.id === id)!.kind === 'exterior')
    expect(outside.length).toBeGreaterThan(0)
    expect(glass(plan).map((w) => w.id).sort()).toEqual([...outside].sort())
  })

  it('is refused on a dividing line', () => {
    const result = compileRoomsText(`${OFFICE}wall between lobby and office virtual glazed\n`)
    expect(result.problems.map((p) => p.code)).toContain('rooms/syntax')
  })

  it('makes a curved side one curved wall of glass, drawn as one run of glass along the curve', () => {
    const plan = written('walls outside 0.3 inside 0.1 height 4\nroom lounge "Lounge" - 40 x 12 at 0,0\nwall lounge north curve radius 45 glazed\n')
    const curved = plan.walls.filter((w) => w.arc !== undefined)
    expect(curved).toHaveLength(1)
    expect(wallGlazed(plan, curved[0]!)).toBe(true)
    expect(glass(plan)).toHaveLength(1)
    const drawn = buildFloorPlan(plan).walls.find((w) => w.id === curved[0]!.id)!
    expect(drawn.glass).toHaveLength(1)
    expect(drawn.glass![0]!.length).toBeGreaterThan(2)
    expect(buildScene(plan).walls.find((w) => w.id === curved[0]!.id)?.glazed).toBe(true)
  })

  it('reaches a round end written on a side by that side', () => {
    const plan = written('room nave "Nave" - 20 x 10 at 0,0\nroom apse "Apse" - arc 180 east of nave\nwall apse east glazed\n')
    const curved = plan.walls.filter((w) => w.arc !== undefined)
    expect(curved).toHaveLength(1)
    expect(wallGlazed(plan, curved[0]!)).toBe(true)
  })

  it('breaks its glass line where a door stands in it', () => {
    const plan = written(`${OFFICE}wall lobby south glazed\ndoor front in lobby south, centred, 1.2 wide\n`)
    const drawn = buildFloorPlan(plan).walls.find((w) => w.glass !== undefined)!
    expect(drawn.glass).toHaveLength(2)
  })

  it('is read back as it was written', () => {
    const plan = written(`${OFFICE}wall lobby south glazed\nwall between lobby and office glazed\n`)
    const reading = readRoomsText(plan, { prefer: 'rooms' })
    expect(reading.text).toMatch(/wall lobby south.* glazed/)
    expect(reading.text).toMatch(/wall between (lobby and office|office and lobby).* glazed/)
    expect(reading.text).not.toContain('raw wall')
    const again = written(reading.text)
    expect(glass(again).map((w) => w.id).sort()).toEqual(glass(plan).map((w) => w.id).sort())
  })

  it('keeps the file\'s own types when written over it, with the glazed type put in', () => {
    const own = { walls: [{ id: 'brick', name: 'Brick', material: 'Brick' }], doors: [{ id: 'd', name: 'Door' }] }
    expect(keptTypes(own, { walls: [GLAZED_WALL_TYPE] })).toEqual({ walls: [own.walls[0], GLAZED_WALL_TYPE], doors: own.doors })
    expect(keptTypes(own, undefined)).toBe(own)
  })
})

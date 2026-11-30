/**
 * CMD-76: rooms and blocks of rooms that repeat, grouped into types and counted per floor.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planRepeats } from '../repeats'
import { surveyPlan } from '../survey'

const HOTEL = readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/rooms/hotel.rooms'), 'utf8')

/** The plan the text writes, with the text kept as `grid write` keeps it. */
function written(text: string): FloorPlan {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return parseFloorPlan({ ...result.plan, written: { from: 'rooms', revision: '0000000000000000', boundaries: {}, text } })
}

const plain = (text: string): FloorPlan => {
  const plan = written(text)
  const { written: _, ...rest } = plan
  return rest as FloorPlan
}

const STUDIOS = `plan "Studios"
walls outside 0.3 inside 0.15 height 2.8
floor g "Ground" level 0
room a "Studio A" bedroom 4 x 6 at 0,0
room b "Studio B" bedroom 4 x 6 east of a
room c "Studio C" bedroom 6 x 4 east of b
room d "Studio D" bedroom 4.5 x 6 east of c
room e "Studio E" bedroom 4 x 6 east of d
window wa in a south, centred, 1.2 wide
window wb in b south, centred, 1.2 wide
window wc in c south, centred, 1.2 wide
window wd in d south, centred, 1.2 wide
window we in e south, centred, 1.8 wide
`

describe('planRepeats', () => {
  it('reads the hotel\'s guest units back as two types, the end rooms narrower, with labels on their floor', () => {
    const r = planRepeats(surveyPlan(written(HOTEL)))
    const units = r.types.filter((t) => t.of === 'unit')
    // The first rooms of each row have a narrower bath than the last: three types, not two.
    expect(units.map((t) => [t.name, t.count])).toEqual([['guest A', 8], ['guest B', 2], ['guest C', 2]])
    expect(units[0]!.floors).toEqual([{ floor: 'l3', count: 8, where: ['302', '303', '304', '305', '308', '309', '310', '311'] }])
    expect(units.slice(1).map((t) => t.floors[0]!.where).sort()).toEqual([['301', '307'], ['306', '312']])
    expect(units[0]!.rooms).toHaveLength(2)
    expect(r.typeOfRoom.get('room-302')).toBe('guest A')
    expect(r.typeOfRoom.get('bath-301')).toBe(r.typeOfRoom.get('bath-307'))
    expect(r.typeOfRoom.get('bath-301')).not.toBe(r.typeOfRoom.get('bath-306'))
    expect(r.types.find((t) => t.of === 'room')!.name).toBe('corridor')
    expect(r.fromText).toBe(true)
  })

  it('counts a copied floor on its own floor', () => {
    const r = planRepeats(surveyPlan(written(`${HOTEL}\nfloor l4 "Fourth floor" level 4\ncopy l3 with openings\n`)))
    const a = r.types.find((t) => t.name === 'guest A')!
    expect(a.count).toBe(16)
    expect(a.floors.map((f) => [f.floor, f.count])).toEqual([['l3', 8], ['l4', 8]])
    expect(a.floors[1]!.where[0]).toBe('l4-302')
  })

  it('gives the same types whatever the order of the file', () => {
    const plan = written(HOTEL)
    const turned: FloorPlan = { ...plan, rooms: [...plan.rooms].reverse(), openings: [...plan.openings].reverse() }
    const names = (p: FloorPlan) => planRepeats(surveyPlan(p)).types.map((t) => [t.name, t.count, t.floors.map((f) => f.where.join(','))])
    expect(names(turned)).toEqual(names(plan))
  })

  it('types single rooms by use, size and openings: turned is the same, wider or with a wider window is not', () => {
    const r = planRepeats(surveyPlan(plain(STUDIOS)))
    expect(r.fromText).toBe(false)
    expect(r.types.map((t) => [t.name, t.count])).toEqual([['bedroom A', 3], ['bedroom B', 1], ['bedroom C', 1]])
    expect(r.types[0]!.floors[0]!.where).toEqual(['a', 'b', 'c'])
    expect(r.typeOfRoom.get('d')).toBe('bedroom B')
    expect(r.typeOfRoom.get('e')).toBe('bedroom C')
  })

  it('makes another finish another type', () => {
    const plan = plain(STUDIOS)
    const finished: FloorPlan = { ...plan, rooms: plan.rooms.map((room) => (room.id === 'b' ? { ...room, finishes: { floor: 'Oak' } } : room)) }
    const r = planRepeats(surveyPlan(finished))
    expect(r.types.find((t) => t.count === 2)!.floors[0]!.where).toEqual(['a', 'c'])
  })

  it('groups the plan\'s flats by their rooms, a mirrored flat with its type', () => {
    const plan = plain(STUDIOS)
    const flats: FloorPlan = {
      ...plan,
      flatTypes: [{ id: 's1', name: 'Studio' }],
      flats: [
        { id: 'F1', type: 's1', rooms: ['a'] },
        { id: 'F2', type: 's1', rooms: ['c'], mirrored: true },
        { id: 'F3', type: 's1', rooms: ['d'] },
      ],
    }
    const r = planRepeats(surveyPlan(flats))
    const studio = r.types.filter((t) => t.of === 'flat')
    expect(studio.map((t) => [t.name, t.count, t.floors[0]!.where])).toEqual([['Studio A', 2, ['F1', 'F2']], ['Studio B', 1, ['F3']]])
    expect(r.typeOfRoom.get('b')).toBe('bedroom A')
    expect(r.roomTypeOf.get('a')).toBe('bedroom A')
  })
})

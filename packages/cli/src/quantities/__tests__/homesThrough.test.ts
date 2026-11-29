/** ARE-84: a home, or a room of it, reached only through a bedroom, a bathroom or a toilet. */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { surveyPlan } from '../survey'
import { homeQuestions, throughQuestions } from '../homes'

function plan(rooms: readonly string[], extra: Record<string, unknown> = {}, noUse: readonly string[] = []): FloorPlan {
  const compiled = compileRoomsText(['walls outside 0.3 inside 0.1 height 2.6', ...rooms, ''].join('\n'))
  expect(compiled.problems).toEqual([])
  const drawn = compiled.plan as unknown as FloorPlan
  // A room with no use stated, as a plan written by hand may have.
  const unused = drawn.rooms.map((room) => {
    if (!noUse.includes(room.id)) return room
    const rest: Record<string, unknown> = { ...room }
    delete rest['use']
    return rest
  })
  return { ...drawn, rooms: unused, ...extra } as unknown as FloorPlan
}

const through = (p: FloorPlan) => throughQuestions(surveyPlan(p)).map((q) => ({ room: q.room, through: q.through }))

/** A hall with the front door, a bedroom and a living room off it, and a bathroom. */
const HOME = [
  'room hall "Hall" corridor 2 x 4',
  'room bed "Bedroom" bedroom 3.5 x 4 east of hall',
  'room liv "Living" living 4 x 4 west of hall',
  'room ba "Bathroom" bathroom 2 x 2.5 east of bed',
  'door dh-bed between hall and bed, centred, 0.8 wide',
  'door dh-liv between hall and liv, centred, 0.8 wide',
]

describe('ARE-84: a way in through a bedroom or a bathroom', () => {
  it('asks about a home whose only door leads into its bathroom', () => {
    const p = plan([
      'room hall "Hall" corridor 2 x 4',
      'room liv "Living" living 4 x 4 west of hall',
      'room k "Kitchen" kitchen 3 x 3 north of hall',
      'room ba "Bathroom" bathroom 2 x 4 east of hall',
      'door d-in in ba south, centred, 0.9 wide',
      'door dba between ba and hall, centred, 0.8 wide',
      'door dliv between hall and liv, centred, 0.8 wide',
      'door dk between hall and k, centred, 0.8 wide',
    ])
    expect(through(p)).toEqual([{ room: null, through: ['ba'] }])
    const question = homeQuestions(surveyPlan(p)).find((q) => q.kind === 'through')!
    expect(question.text).toBe('The only way into the home passes through "Bathroom" (bathroom): is that meant, or should a door lead in by a hall or a living room?')
  })

  it('asks about a kitchen whose only door leads into a bedroom', () => {
    const p = plan([...HOME, 'room k "Kitchen" kitchen 3.5 x 3 north of bed', 'door d-in in hall south, centred, 0.9 wide', 'door dk between bed and k, centred, 0.8 wide', 'door dba between bed and ba, centred, 0.7 wide'])
    expect(through(p)).toEqual([{ room: 'k', through: ['bed'] }])
    const question = homeQuestions(surveyPlan(p)).find((q) => q.kind === 'through')!
    expect(question).toMatchObject({ room: 'k', use: 'kitchen', home: null })
    expect(question.text).toBe('The only way to "Kitchen" in the home passes through "Bedroom" (bedroom): is that meant, or should a door lead to it from a hall or a shared room?')
  })

  it('names every bedroom on the way, nearest the way in first', () => {
    const p = plan([
      ...HOME,
      'room bed2 "Bedroom 2" bedroom 3.5 x 3 north of bed',
      'room k "Kitchen" kitchen 3.5 x 3 north of bed2',
      'door d-in in hall south, centred, 0.9 wide',
      'door db2 between bed and bed2, centred, 0.8 wide',
      'door dk between bed2 and k, centred, 0.8 wide',
      'door dba between bed and ba, centred, 0.7 wide',
    ])
    expect(through(p)).toEqual([
      { room: 'bed2', through: ['bed'] },
      { room: 'k', through: ['bed', 'bed2'] },
    ])
  })

  it('asks nothing of an en-suite or a wardrobe off a bedroom, nor of a room with no use', () => {
    const p = plan([
      ...HOME,
      'room k "Kitchen" kitchen 3 x 3 south of liv',
      'room wr "Wardrobe" storage 1.5 x 2 north of bed',
      'room x "Room 7" storage 1.5 x 2 north of wr',
      'door d-in in hall south, centred, 0.9 wide',
      'door dk between liv and k, centred, 0.8 wide',
      'door dba between bed and ba, centred, 0.7 wide',
      'door dwr between bed and wr, centred, 0.7 wide',
      'door dx between wr and x, centred, 0.7 wide',
    ], {}, ['x'])
    expect(through(p)).toEqual([])
  })

  it('asks nothing of a studio: a bedroom entered from outside, its bathroom off it', () => {
    const p = plan(['room bed "Studio" bedroom 4 x 4', 'room ba "Bathroom" bathroom 2 x 2 east of bed', 'door d-in in bed south, centred, 0.9 wide', 'door dba between bed and ba, centred, 0.7 wide'])
    expect(through(p)).toEqual([])
  })

  it('asks about a flat entered from the common corridor through its bedroom', () => {
    const p = plan(
      [
        'room cor "Corridor" corridor 12 x 2',
        'room a1 "Bedroom" bedroom 4 x 4 north of cor',
        'room a2 "Living" living 4 x 4 east of a1',
        'room a3 "Kitchen" kitchen 4 x 4 east of a2',
        'door d-in in cor west, centred, 1 wide',
        'door da between cor and a1, centred, 0.9 wide',
        'door da2 between a1 and a2, centred, 0.8 wide',
        'door da3 between a2 and a3, centred, 0.8 wide',
      ],
      { flats: [{ id: 'fa', name: 'Flat A', rooms: ['a1', 'a2', 'a3'] }] },
    )
    expect(throughQuestions(surveyPlan(p)).map((q) => q.text)).toEqual(['The only way into home "Flat A" passes through "Bedroom" (bedroom): is that meant, or should a door lead in by a hall or a living room?'])
  })

  it('reads a room by its name when it states no use', () => {
    const p = plan([
      'room hall "Hall" corridor 2 x 4',
      'room bed "Bedroom 1" bedroom 3.5 x 4 east of hall',
      'room k "Kitchen" kitchen 3.5 x 3 north of bed',
      'room liv "Living" living 4 x 4 west of hall',
      'door d-in in hall south, centred, 0.9 wide',
      'door dh-bed between hall and bed, centred, 0.8 wide',
      'door dh-liv between hall and liv, centred, 0.8 wide',
      'door dk between bed and k, centred, 0.8 wide',
    ], {}, ['bed'])
    expect(through(p)).toEqual([{ room: 'k', through: ['bed'] }])
  })
})

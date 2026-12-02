/**
 * VEW-112: a write that sets a room's floor off its storey's says the step it makes, from the room
 * the drawing marks: a genkan a step down from its hall.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

const FLAT = [
  'walls outside 0.2 inside 0.1',
  'floor g "Ground" level 0 height 2.7',
  'room hall "Hall" corridor 3 x 2 at 0,0',
  'room genkan "Genkan" corridor 1.2 x 2 west of hall floor -0.15 open',
  'room lr "Living" living 4 x 4 north of hall',
]

let b: Bench

beforeAll(() => {
  b = bench({})
})
afterAll(() => b.close())

describe('grid_write_rooms and a step inside a floor', () => {
  it('says the genkan is 150 mm below the hall, drawn with a level mark', async () => {
    const reply = await b.call('grid_write_rooms', { plan: 'genkan.json', rooms: FLAT.join('\n') })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('Steps inside a floor, each drawn with a level mark beside it: "Genkan" 150 mm below "Hall".')
  })

  it('says nothing of steps when every room stands on its storey', async () => {
    const reply = await b.call('grid_write_rooms', { plan: 'level.json', rooms: FLAT.join('\n').replace(' floor -0.15', '') })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).not.toContain('Steps inside a floor')
  })
})

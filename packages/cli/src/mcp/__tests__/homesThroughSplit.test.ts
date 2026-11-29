/** ARE-84: a change that leaves a room reached only through a bedroom says so in its answer. */
import { afterEach, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { bench, type Bench } from './replay/harness'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

/** A home: a hall with the front door, a large bedroom and a living room off it, a bathroom off the hall. */
function home(): unknown {
  const compiled = compileRoomsText([
    'walls outside 0.3 inside 0.1 height 2.6',
    'room hall "Hall" corridor 2 x 6',
    'room bed "Bedroom" bedroom 4 x 6 east of hall',
    'room liv "Living" living 4 x 6 west of hall',
    'room ba "Bathroom" bathroom 2 x 2 north of hall',
    'door d-in in hall south, centred, 0.9 wide',
    'door dbed between hall and bed, 0.3 from south, 0.8 wide',
    'door dliv between hall and liv, 0.3 from south, 0.8 wide',
    'door dba between hall and ba, centred, 0.7 wide',
    '',
  ].join('\n'))
  expect(compiled.problems).toEqual([])
  return compiled.plan
}

describe('ARE-84: a split that leaves a room behind a bedroom', () => {
  it('says the kitchen split off the bedroom is reached only through it', async () => {
    b = bench({ 'p.json': home() })
    const split = await b.call('grid_split_room', { plan: 'p.json', room: 'bed', side: 'north', size: 2.5, new_room: 'k', new_name: 'Kitchen', new_use: 'kitchen' })
    expect(split.isError, split.text).toBe(false)
    const said = 'The only way to "Kitchen" in the home passes through "Bedroom" (bedroom): is that meant, or should a door lead to it from a hall or a shared room?'
    expect(split.text).toContain(`Worth a look after this change: ${said}`)
    expect(split.data?.['homesCaused']).toEqual([said])
    const check = await b.call('grid_check', { plan: 'p.json' })
    expect(check.text).toContain(`  ${said}`)
  })

  it('says nothing of a split whose new room is entered from a shared room', async () => {
    b = bench({ 'p.json': home() })
    const split = await b.call('grid_split_room', { plan: 'p.json', room: 'liv', side: 'north', size: 2.5, new_room: 'k', new_name: 'Kitchen', new_use: 'kitchen' })
    expect(split.isError, split.text).toBe(false)
    expect(split.text).not.toContain('Worth a look after this change')
    expect(split.data?.['homesCaused']).toEqual([])
  })
})

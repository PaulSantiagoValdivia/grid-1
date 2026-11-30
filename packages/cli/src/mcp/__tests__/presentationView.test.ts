/**
 * VEW-93: grid_view kind=3d look=presentation, the picture to show a person: it draws, looks lower
 * by default, says what it drew (the lanai on posts), and is refused where it means nothing.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { limit } from '@ongrid/floorplan/geometry'
import { bench, type Bench } from './replay/harness'

const VILLA = compileRoomsText([
  'walls outside 0.3 inside 0.1 height 2.8',
  'room living "Living room" living 7.0 x 5.0 at 0,0',
  'room kitchen "Kitchen" kitchen 4.0 x 5.0 east of living',
  'room lanai "Lanai" - 6.0 x 3.5 south of living outdoor porch edge wall',
  'door front in kitchen east, centred, 0.9 wide, opens in',
  'door d-lanai between living and lanai, centred, 2.4 wide, sliding',
  'plot 30 x 40 at -8,-20',
  'site paving deck -6,-12 10,-12 10,-4 -6,-4',
  'site pool pool -4,-11 4,-11 4,-6.5 -4,-6.5',
].join('\n')).plan

let b: Bench
beforeAll(() => {
  b = bench({ 'villa.json': VILLA })
})
afterAll(() => b.close())

describe('grid_view kind=3d look=presentation', () => {
  it('draws the picture, from a lower eye, with the lanai on posts', async () => {
    const reply = await b.call('grid_view', { plan: 'villa.json', kind: '3d', from: 'south', look: 'presentation' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.image).toBe(true)
    expect((reply.data!['camera'] as { tilt: number }).tilt).toBe(limit('presentationTilt'))
    expect(reply.text).toContain('In the presentation look')
    expect(reply.text).toContain('each roofed outdoor space on posts (3 of its own edges drawn as posts)')
  })

  it('keeps the tilt asked', async () => {
    const reply = await b.call('grid_view', { plan: 'villa.json', kind: '3d', look: 'presentation', tilt: 35 })
    expect(reply.isError, reply.text).toBe(false)
    expect((reply.data!['camera'] as { tilt: number }).tilt).toBe(35)
  })

  it('is refused for a plan, and a plan look for a 3d view', async () => {
    const plan = await b.call('grid_view', { plan: 'villa.json', kind: 'plan', look: 'presentation' })
    expect(plan.isError).toBe(true)
    expect(plan.text).toContain('look=presentation is for kind=3d')
    const model = await b.call('grid_view', { plan: 'villa.json', kind: '3d', look: 'simple' })
    expect(model.isError).toBe(true)
    expect(model.text).toContain('kind=3d takes look=presentation')
  })
})

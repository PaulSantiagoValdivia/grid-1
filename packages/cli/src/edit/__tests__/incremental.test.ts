/**
 * MSG-38: an edit re-checks only what it touched, and answers exactly as a check of everything
 * would. Two projects take the same edits in the same order: one keeps what every earlier call
 * worked out, the other has every store emptied before each call, so it reads and checks the plan
 * afresh. Each answer, text and data, is the same in both.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { forgetKeptByContent } from '@ongrid/floorplan/geometry/sameContent'
import { refurbishmentRaw } from '@ongrid/floorplan/test-support/phases'
import { stairHouse } from '@ongrid/floorplan/test-support/plans'
import { forgetPlans } from '../../mcp/planCache'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { twoBedFlat } from '../../mcp/__tests__/replay/plans'
import { tower } from './tower'

afterEach(() => {
  forgetPlans()
  forgetKeptByContent()
})

type Call = readonly [string, Record<string, unknown>]

/** The answers that may differ between two projects: the folder each was made in. */
const inOwnWords = (b: Bench, text: string): string => text.split(b.folder).join('<folder>')

/** The same calls on two projects, one keeping what it worked out, the other emptied before each call. */
async function sameAnswers(plan: unknown, calls: readonly Call[]): Promise<void> {
  const kept = bench({ 'plan.json': plan })
  const afresh = bench({ 'plan.json': plan })
  try {
    for (const [tool, args] of calls) {
      const warm = await kept.call(tool, args)
      forgetPlans()
      forgetKeptByContent()
      const cold = await afresh.call(tool, args)
      // Every call here is one Grid makes: a refusal would compare nothing worth comparing.
      expect({ tool, args, refused: warm.isError ? warm.text : null }).toEqual({ tool, args, refused: null })
      expect({ tool, args, isError: warm.isError, text: inOwnWords(kept, warm.text) }).toEqual({ tool, args, isError: cold.isError, text: inOwnWords(afresh, cold.text) })
      expect(JSON.parse(inOwnWords(kept, JSON.stringify(warm.data ?? null)))).toEqual(JSON.parse(inOwnWords(afresh, JSON.stringify(cold.data ?? null))))
    }
  } finally {
    kept.close()
    afresh.close()
  }
}

describe('an edit answers as a check of everything would (MSG-38)', () => {
  it('on a flat, through renames, a stretch, a side moved, a door changed and items placed', async () => {
    await sameAnswers(twoBedFlat(), [
      ['grid_rename_room', { room: 'bed2', name: 'Study' }],
      ['grid_check', {}],
      ['grid_stretch', { side: 'east', by: 0.3 }],
      ['grid_move_room_side', { room: 'bath', side: 'north', by: 0.2 }],
      ['grid_change_opening', { opening: 'door-bath', width: 0.8 }],
      ['grid_place_item', { name: 'double-bed', x: 7.5, y: 1.6 }],
      ['grid_place_item', { name: 'wardrobe', x: 1.5, y: 6.5 }],
      ['grid_rename_room', { room: 'bed2', name: 'Bedroom 2' }],
      ['grid_check', {}],
      ['grid_areas', {}],
    ])
  }, 240_000)

  it('on a house with a stair between its floors', async () => {
    await sameAnswers(stairHouse(), [
      ['grid_rename_room', { room: 'study', name: 'Office' }],
      ['grid_stretch', { side: 'north', by: 0.5, floor: 'first' }],
      ['grid_rename_room', { room: 'study', name: 'Study' }],
      ['grid_check', {}],
    ])
  }, 240_000)

  it('on a plan with phases', async () => {
    const plan = refurbishmentRaw()
    const room = 'living'
    await sameAnswers(plan, [
      ['grid_rename_room', { room, name: 'Front room' }],
      ['grid_rename_room', { room, name: 'Living room' }],
      ['grid_check', {}],
    ])
  }, 240_000)

  it('on a block of fourteen floors, a rename and a one-floor stretch', async () => {
    const plan = tower(2) as { rooms: Array<{ id: string; floor: string }> }
    const upper = plan.rooms[plan.rooms.length - 1]!.floor
    await sameAnswers(plan, [
      ['grid_rename_room', { room: plan.rooms[3]!.id, name: 'Renamed' }],
      ['grid_stretch', { side: 'east', by: 0.2, floor: upper }],
      ['grid_rename_room', { room: plan.rooms[3]!.id, name: 'Renamed again' }],
    ])
  }, 600_000)
})

/**
 * LVL-32 (C33): a door through a wall that states the host building beyond it is a way on into
 * that building's circulation, and the answers say it was taken as one.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../plan'
import { checkPlanSanity } from '../rules'
import { floorGraph } from '../rules/graph'
import { edit, flat } from '../../test-support/plans'

const summary = (plan: FloorPlan): string[] => checkPlanSanity(plan).findings.map((f) => f.code)

/** The test flat on a mezzanine 6.5 m above the ground. */
const mezzanine = (beyond?: 'host' | 'common'): FloorPlan =>
  edit(flat(), (copy) => {
    copy.floors = [{ id: 'mezz', name: 'Mezzanine', level: 1, elevation: 6.5 }]
    for (const part of [...copy.walls, ...copy.rooms, ...copy.openings]) (part as { floor?: string }).floor = 'mezz'
    const entrance = copy.walls.find((w) => w.id === 's1')!
    entrance.kind = 'interior'
    if (beyond !== undefined) entrance.beyond = beyond
  })

describe('LVL-32 a door marked to the host building', () => {
  it('is a way on, checked as the common parts are, and says it was the host', () => {
    const plan = mezzanine('host')
    expect(summary(plan)).toEqual([])
    const [notice, ...rest] = checkPlanSanity(plan).notChecked
    expect(rest).toEqual([])
    expect(notice).toMatchObject({ reason: 'way_out_through_common_parts', floor: 'mezz', host: true })
    expect(notice!.message).toMatch(/host building/)
  })

  it('keeps the common parts wording for a door marked common', () => {
    const [notice] = checkPlanSanity(mezzanine('common')).notChecked
    expect(notice!.host).toBeUndefined()
    expect(notice!.message).toMatch(/common parts/)
  })

  it('still calls an unmarked door up there no way out', () => {
    expect(summary(mezzanine())).toContain('door_to_outside_above_ground')
  })

  it('lists the marked door in the floor graph, as a way on and not an exit', () => {
    const graph = floorGraph(mezzanine('host'))
    expect(graph.host).toEqual(['front'])
    expect(graph.common.map((c) => c.opening)).toEqual(['front'])
    expect(graph.exits).toEqual([])
  })
})

/**
 * VEW-112: a room a step joins to another (a genkan a step down from its hall) says how far below
 * or above it stands, on both rooms' lines, for a person and for an agent.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { ballroomWithStage, genkanFlat } from '@ongrid/floorplan/test-support/plans'
import { describeText } from '../card'
import { planFacts } from '../facts'

const written = parseFloorPlan(
  compileRoomsText(
    [
      'walls outside 0.2 inside 0.1',
      'floor g "Ground" level 0 height 2.7',
      'room hall "Hall" corridor 3 x 2 at 0,0',
      'room genkan "Genkan" corridor 1.2 x 2 west of hall floor -0.15 open',
      'room lr "Living" living 4 x 4 north of hall',
    ].join('\n')
  ).plan
)

const line = (text: string, start: string): string => text.split('\n').find((l) => l.startsWith(start)) ?? ''

beforeAll(async () => {
  await loadLanguage('es')
})

describe("a room's floor step, described (VEW-112)", () => {
  it('says a genkan open to its hall is 150 mm below it, and the hall 150 mm above it', () => {
    const text = describeText(planFacts(written), 'rooms', 'person')
    expect(line(text, 'Genkan:')).toContain("Its floor is 150 mm below Hall's.")
    expect(line(text, 'Hall:')).toContain("Its floor is 150 mm above Genkan's.")
    expect(line(text, 'Living:')).not.toContain('mm below')
  })

  it('says it across a doorless opening too, once however many openings there are', () => {
    const text = describeText(planFacts(parseFloorPlan(genkanFlat(-0.15))), 'rooms', 'person')
    expect(line(text, 'Genkan:')).toContain("Its floor is 150 mm below Hall's.")
    expect(text.match(/mm below/g)).toHaveLength(1)
  })

  it('says a stage is 600 mm above the ballroom round it', () => {
    const text = describeText(planFacts(parseFloorPlan(ballroomWithStage())), 'rooms', 'person')
    expect(text).toContain("Its floor is 600 mm above Ballroom's.")
  })

  it('gives an agent a token on both rooms', () => {
    const text = describeText(planFacts(written), 'rooms', 'agent')
    expect(line(text, 'genkan ')).toContain(' step:hall-0.15')
    expect(line(text, 'hall ')).toContain(' step:genkan+0.15')
    expect(text).toContain('step:room+m or -m')
  })

  it('says it in Spanish', () => {
    const text = describeText(planFacts(written), 'rooms', 'person', { language: 'es', options: {} })
    expect(line(text, 'Genkan:')).toContain('Su suelo está a 150 mm por debajo del de Hall.')
  })

  it('says nothing of a step when every room stands on its storey', () => {
    const text = describeText(planFacts(parseFloorPlan(genkanFlat(0))), 'rooms', 'person')
    expect(text).not.toContain('Its floor is')
    expect(describeText(planFacts(parseFloorPlan(genkanFlat(0))), 'rooms', 'agent')).not.toMatch(/ step:(?!room)/)
  })
})

/**
 * CMD-82: the stages of the work on the refurbishment stand-in. Its phases are the first stage's
 * work (the kitchen and dining room made one, the bathroom door widened, the south window moved);
 * the stage file names the later ones: the study partition in stage 2, the old living room kept
 * until then; the window blocked up only in stage 3.
 */
import { describe, expect, it } from 'vitest'
import { planHasPhases, type FloorPlan } from '@ongrid/floorplan/geometry'
import { refurbishment } from '@ongrid/floorplan/test-support/phases'
import { planAsItStands } from '../../quantities/phaseState'
import { phaseAtStage, partStages, planAtStage, stageNumber, stageWork, StagesRefused, temporaryOverTheWork, type Stage } from '../model'

const stage = (id: string, builds: string[] = [], removes: string[] = []): Stage => ({ id, name: id.toUpperCase(), builds, removes })
const STAGES: Stage[] = [
  stage('kitchen'),
  stage('study', ['wst', 'living', 'study'], ['living-old']),
  stage('windows', [], ['win-south-old']),
]
const ids = (parts: readonly { readonly id: string }[]): string[] => parts.map((p) => p.id).sort()
const phaseOf = (plan: FloorPlan, id: string): string | undefined => [...plan.walls, ...plan.openings, ...plan.rooms].find((p) => p.id === id)?.phase

describe('each part\'s stages (CMD-82)', () => {
  const { parts, unknown } = partStages(refurbishment(), STAGES)
  const at = (id: string) => parts.find((p) => p.id === id)!

  it('reads a part the file does not name by its phase: the first stage\'s work', () => {
    expect(at('ws')).toMatchObject({ kind: 'wall', built: 0, removed: null })
    expect(at('wk')).toMatchObject({ built: 0, removed: 1 })
    expect(at('kitchen-dining')).toMatchObject({ kind: 'room', built: 1, removed: null })
    expect(at('win-living')).toMatchObject({ kind: 'opening', built: 1, removed: null })
    expect(unknown).toEqual([])
  })

  it('reads a part the file names by its stage, whatever its phase says', () => {
    expect(at('wst')).toMatchObject({ built: 2, removed: null })
    expect(at('living-old')).toMatchObject({ built: 0, removed: 2 })
    expect(at('win-south-old')).toMatchObject({ built: 0, removed: 3 })
  })

  it('builds an opening no earlier and takes it out no later than its wall', () => {
    // The study door states no phase: it goes with its wall, built in stage 2.
    expect(at('d-study')).toMatchObject({ built: 2, removed: null })
    // The kitchen door states none either: it goes with its wall, taken out in stage 1.
    expect(at('d-kitchen')).toMatchObject({ built: 0, removed: 1 })
  })

  it('names the ids the plan does not have', () => {
    expect(partStages(refurbishment(), [stage('one', ['nowhere'])]).unknown).toEqual(['nowhere'])
  })

  it('refuses a part taken out before it is built, built twice or taken out twice', () => {
    expect(() => partStages(refurbishment(), [stage('one', [], ['wst']), stage('two', ['wst'])])).toThrow(StagesRefused)
    expect(() => partStages(refurbishment(), [stage('one', ['wst']), stage('two', ['wst'])])).toThrow(/built in two stages/)
    expect(() => partStages(refurbishment(), [stage('one', [], ['wk']), stage('two', [], ['wk'])])).toThrow(/taken out in two stages/)
  })

  it('reads a plan with no phases as standing before the work', () => {
    const plan = planAsItStands(refurbishment(), 'before')
    expect(partStages(plan, [stage('one')]).parts.every((p) => p.built === 0 && p.removed === null)).toBe(true)
  })
})

describe('a part seen from a stage (CMD-82)', () => {
  it('is existing, demolished, new, temporary or not there', () => {
    expect(phaseAtStage({ built: 0, removed: null }, 2)).toBe('existing')
    expect(phaseAtStage({ built: 0, removed: 2 }, 2)).toBe('demolished')
    expect(phaseAtStage({ built: 2, removed: null }, 2)).toBe('new')
    expect(phaseAtStage({ built: 2, removed: 2 }, 2)).toBe('temporary')
    expect(phaseAtStage({ built: 3, removed: null }, 2)).toBeNull()
    expect(phaseAtStage({ built: 0, removed: 1 }, 2)).toBeNull()
  })

  it('is temporary over the work when the work builds it and takes it out', () => {
    const scaffold = { built: 1, removed: 2 }
    expect([1, 2].map((k) => phaseAtStage(scaffold, k))).toEqual(['new', 'demolished'])
    expect(temporaryOverTheWork(scaffold)).toBe(true)
    expect(temporaryOverTheWork({ built: 0, removed: 2 })).toBe(false)
  })
})

describe('the plan at a stage (CMD-82)', () => {
  it('holds the first stage\'s work alone: the later stages\' parts are not built yet', () => {
    const one = planAtStage(refurbishment(), STAGES, 1)
    expect(ids(one.rooms)).toEqual(['bath', 'dining', 'kitchen', 'kitchen-dining', 'living-old'])
    expect(phaseOf(one, 'kitchen')).toBe('demolished')
    expect(phaseOf(one, 'kitchen-dining')).toBe('new')
    expect(phaseOf(one, 'living-old')).toBe('existing')
    expect(one.walls.map((w) => w.id)).not.toContain('wst')
    expect(one.openings.map((o) => o.id)).not.toContain('d-study')
    expect(phaseOf(one, 'win-south-old')).toBe('existing')
  })

  it('holds the second stage\'s work on what the first left', () => {
    const two = planAtStage(refurbishment(), STAGES, 2)
    expect(ids(two.rooms)).toEqual(['bath', 'kitchen-dining', 'living', 'living-old', 'study'])
    expect(phaseOf(two, 'kitchen-dining')).toBe('existing')
    expect(phaseOf(two, 'living-old')).toBe('demolished')
    expect(phaseOf(two, 'study')).toBe('new')
    expect(phaseOf(two, 'wst')).toBe('new')
    expect(phaseOf(two, 'd-study')).toBe('new')
    expect(two.walls.map((w) => w.id)).not.toContain('wk')
    // Before and after the stage, read as every reader reads a plan with phases.
    expect(ids(planAsItStands(two, 'before').rooms)).toEqual(['bath', 'kitchen-dining', 'living-old'])
    expect(ids(planAsItStands(two, 'after').rooms)).toEqual(['bath', 'kitchen-dining', 'living', 'study'])
  })

  it('ends on the building after the whole work', () => {
    const three = planAtStage(refurbishment(), STAGES, 3)
    expect(phaseOf(three, 'win-south-old')).toBe('demolished')
    expect(ids(planAsItStands(three, 'after').rooms)).toEqual(ids(planAsItStands(refurbishment(), 'after').rooms))
    expect(ids(planAsItStands(three, 'after').openings)).toEqual(ids(planAsItStands(refurbishment(), 'after').openings))
    expect(planHasPhases(three)).toBe(true)
  })

  it('refuses a stage the plan does not have', () => {
    expect(() => planAtStage(refurbishment(), STAGES, 4)).toThrow(/no stage 4/)
  })
})

describe('what a stage does, and the stage a call names (CMD-82)', () => {
  it('lists what each stage builds, takes out and builds only for itself', () => {
    const { parts } = partStages(refurbishment(), [...STAGES, stage('fence', ['ws-temp-door'], [])])
    const two = stageWork(parts, 2)
    expect(ids(two.builds)).toEqual(['d-study', 'living', 'study', 'wst'])
    expect(ids(two.removes)).toEqual(['living-old'])
    const temp = stageWork(partStages(refurbishment(), [stage('one', ['d-front'], ['d-front'])]).parts, 1)
    expect(ids(temp.temporary)).toEqual(['d-front'])
  })

  it('finds a stage by id, by name in any case or by number', () => {
    expect(stageNumber(STAGES, 'study')).toBe(2)
    expect(stageNumber(STAGES, 'Windows')).toBe(3)
    expect(stageNumber(STAGES, '1')).toBe(1)
    expect(stageNumber(STAGES, '4')).toBeNull()
    expect(stageNumber(STAGES, 'garden')).toBeNull()
  })
})

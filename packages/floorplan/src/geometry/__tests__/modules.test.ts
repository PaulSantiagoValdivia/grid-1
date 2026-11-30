/**
 * LVL-33 (C23): volumetric modules, boxes made in a factory, placed, stacked and counted whole.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { moduleFootprint, moduleGrossArea, moduleInside, moduleIssues, moduleNetArea, moduleParts, moduleSchedule, outlineGap, soundModules } from '../modules'
import { validatePlan } from '../validate'
import { planForFloor } from '../floors'
import { CLASSROOM, TOILET, classroomX, modularSchool, schoolModules } from '../../test-support/modules'

const round = (p: { x: number; y: number }) => [Math.round(p.x * 1e6) / 1e6, Math.round(p.y * 1e6) / 1e6]
const codes = (plan: ReturnType<typeof modularSchool>) =>
  validatePlan(plan)
    .issues.filter((i) => i.code.startsWith('plan/module'))
    .map((i) => [i.code, i.id, i.severity])

describe('a module is a box of its own', () => {
  it('covers its outside footprint, turned about its middle', () => {
    expect(moduleFootprint({ at: [0, 0] }, { width: 3.6, length: 12 }).map(round)).toEqual([[-1.8, -6], [1.8, -6], [1.8, 6], [-1.8, 6]])
    expect(moduleFootprint({ at: [0, 0], turn: 90 }, { width: 3.6, length: 12 }).map(round)).toEqual([[6, -1.8], [6, 1.8], [-6, 1.8], [-6, -1.8]])
    expect(moduleInside({ at: [0, 0] }, CLASSROOM).map(round)).toEqual([[-1.65, -5.85], [1.65, -5.85], [1.65, 5.85], [-1.65, 5.85]])
  })

  it('has a gross area, its outside footprint, and a net area, the floor inside its own walls', () => {
    expect(moduleGrossArea(CLASSROOM)).toBeCloseTo(43.2, 9)
    expect(moduleNetArea(CLASSROOM)).toBeCloseTo(3.3 * 11.7, 9)
    expect(moduleNetArea(TOILET)).toBeCloseTo(2.76 * 5.76, 9)
  })

  it('is made of six parts of its own, which fill the box less the room inside it', () => {
    const parts = moduleParts({ at: [5, 5], turn: 30 }, CLASSROOM)
    expect(parts.map((p) => [p.part, p.side])).toEqual([['floor', null], ['wall', 'left'], ['wall', 'right'], ['wall', 'front'], ['wall', 'back'], ['ceiling', null]])
    const volume = (p: (typeof parts)[number]) => {
      const o = p.outline
      let a = 0
      for (let i = 0; i < o.length; i++) a += o[i]!.x * o[(i + 1) % o.length]!.y - o[(i + 1) % o.length]!.x * o[i]!.y
      return (Math.abs(a) / 2) * (p.top - p.bottom)
    }
    const total = parts.reduce((sum, p) => sum + volume(p), 0)
    const inside = moduleNetArea(CLASSROOM) * (CLASSROOM.height - CLASSROOM.floorThickness - CLASSROOM.ceilingThickness)
    expect(total).toBeCloseTo(moduleGrossArea(CLASSROOM) * CLASSROOM.height - inside, 9)
    expect(parts[1]).toMatchObject({ bottom: 0.25, top: 3 })
    expect(parts[5]).toMatchObject({ bottom: 3, top: 3.2 })
  })
})

describe('modules side by side keep their own walls and a joint between them', () => {
  it('counts nine modules, two walls between neighbours and no floor area in the joint', () => {
    const plan = modularSchool()
    const sound = soundModules(plan)
    expect(sound).toHaveLength(9)
    const [a, b] = [sound[0]!, sound[1]!]
    // The joint is a gap: the two boxes do not touch, so neither wall is shared.
    expect(outlineGap(a.footprint, b.footprint)).toBeCloseTo(0.02, 9)
    const schedule = moduleSchedule(plan)
    // Gross is the sum of the boxes, never the row's outline with its joints.
    expect(schedule.total.gross).toBeCloseTo(8 * 43.2 + 18, 9)
    expect(schedule.total.net).toBeCloseTo(8 * moduleNetArea(CLASSROOM) + moduleNetArea(TOILET), 9)
  })

  it('says nothing about a row placed at its joint', () => {
    expect(codes(modularSchool())).toEqual([])
  })

  it('says two modules closer than their joint, and keeps both', () => {
    const modules = schoolModules().map((m) => (m['id'] === 'ground-c2' ? { ...m, at: [classroomX(1) - 0.015, 6] } : m))
    const plan = modularSchool({ modules })
    expect(codes(plan)).toEqual([['plan/module-joint-narrow', 'ground-c2', 'warning']])
    const issue = validatePlan(plan).issues.find((i) => i.code === 'plan/module-joint-narrow')!
    expect(issue.message).toBe('Module "G.2" ("ground-c2") stands 0.005 m from Module "G.1" ("ground-c1"), closer than the 0.020 m joint their types state.')
    expect(soundModules(plan)).toHaveLength(9)
  })

  it('says two modules that overlap', () => {
    const modules = schoolModules().map((m) => (m['id'] === 'ground-c2' ? { ...m, at: [classroomX(1) - 1, 6] } : m))
    expect(codes(modularSchool({ modules }))).toEqual([['plan/modules-overlap', 'ground-c2', 'warning']])
  })

  it('checks no joint between modules whose types state none', () => {
    const types = [{ ...CLASSROOM, joint: undefined }, { ...TOILET, joint: undefined }]
    const modules = schoolModules().map((m) => (m['id'] === 'ground-c2' ? { ...m, at: [classroomX(1) - 0.02, 6] } : m))
    expect(codes(modularSchool({ moduleTypes: types, modules }))).toEqual([])
  })

  it('checks modules on one floor against each other only: a stack is not an overlap', () => {
    const plan = modularSchool()
    expect(moduleIssues(plan)).toEqual([])
    expect(soundModules(plan).filter((m) => m.floor === 'first')).toHaveLength(4)
  })
})

describe('a module that cannot be built is left out and said', () => {
  it('leaves out a module of a type the plan does not hold, naming the one most likely meant', () => {
    const modules = [...schoolModules(), { id: 'x1', type: 'clasroom', at: [40, 6] }]
    const plan = modularSchool({ modules })
    expect(codes(plan)).toEqual([['plan/module-unknown-type', 'x1', 'error']])
    expect(validatePlan(plan).issues.find((i) => i.id === 'x1')!.message).toBe(
      'Module "x1" is of type "clasroom", which the plan\'s module types do not hold, so it is left out; "classroom" is the type most likely meant.'
    )
    expect(soundModules(plan)).toHaveLength(9)
    expect(moduleSchedule(plan).leftOut).toEqual(['x1'])
  })

  it('leaves out a module on a floor the plan does not have, one with a shared id and one with no room inside', () => {
    const thick = { ...CLASSROOM, id: 'thick', wallThickness: 2 }
    const modules = [...schoolModules(), { id: 'x1', type: 'classroom', at: [40, 6], floor: 'second' }, { id: 'x2', type: 'thick', at: [60, 6] }, { id: 'ground-c1', type: 'classroom', at: [80, 6] }]
    const plan = modularSchool({ moduleTypes: [CLASSROOM, TOILET, thick], modules })
    expect(codes(plan).sort()).toEqual([
      ['plan/module-duplicate-id', 'ground-c1', 'error'],
      ['plan/module-duplicate-id', 'ground-c1', 'error'],
      ['plan/module-no-inside', 'x2', 'error'],
      ['plan/module-unknown-floor', 'x1', 'error'],
    ])
    expect(soundModules(plan)).toHaveLength(8)
  })

  it('reads a plan with no modules exactly as before', () => {
    const plan = parseFloorPlan({ version: '1', units: 'm', walls: [], rooms: [], openings: [] })
    expect(plan.modules).toBeUndefined()
    expect(plan.moduleTypes).toBeUndefined()
    expect(moduleIssues(plan)).toEqual([])
    expect(moduleSchedule(plan)).toEqual({ rows: [], floors: [], total: { count: 0, gross: 0, net: 0 }, leftOut: [] })
  })
})

describe('the module schedule by type (LVL-33)', () => {
  it('counts each type, by floor, with its areas each and in all', () => {
    const schedule = moduleSchedule(modularSchool())
    expect(schedule.rows.map((r) => [r.type, r.name, r.count, r.floors.map((f) => [f.floor, f.count])])).toEqual([
      ['classroom', 'Classroom module', 8, [['ground', 4], ['first', 4]]],
      ['toilet', 'Toilet module', 1, [['ground', 1]]],
    ])
    expect(schedule.rows[0]!.gross).toBeCloseTo(8 * 43.2, 9)
    expect(schedule.floors.map((f) => [f.floor, f.count])).toEqual([['ground', 5], ['first', 4]])
    expect(schedule.total.count).toBe(9)
  })

  it('counts one floor when asked, and a floor\'s slice the same', () => {
    const plan = modularSchool()
    expect(moduleSchedule(plan, { floors: ['first'] }).total.count).toBe(4)
    expect(moduleSchedule(planForFloor(plan, 'first')).total.count).toBe(4)
  })
})

/**
 * A two-storey modular school block of volumetric modules (LVL-33), made for the tests. Test code
 * only.
 *
 * `modularSchool`: a ground floor and a first floor, each a row of four classroom modules, 3.6 m
 * wide and 12 m long, side by side along x with a 20 mm joint between them, and a toilet module,
 * 3 m by 6 m, at the east end of the ground floor. The first floor's four classrooms stand on the
 * ground floor's. The classrooms' walls are 150 mm, their floors 250 mm and ceilings 200 mm thick,
 * 3.2 m high in all. Nine modules: eight classrooms and one toilet.
 */
import { parseFloorPlan, type FloorPlan } from '../types/floorplan'

export const CLASSROOM = { id: 'classroom', name: 'Classroom module', width: 3.6, length: 12, height: 3.2, wallThickness: 0.15, floorThickness: 0.25, ceilingThickness: 0.2, joint: 0.02 } as const
export const TOILET = { id: 'toilet', name: 'Toilet module', width: 3, length: 6, height: 3.2, wallThickness: 0.12, floorThickness: 0.25, ceilingThickness: 0.2, joint: 0.02 } as const

/** The x of the middle of the n-th classroom in the row, from 0: each 3.6 m wide with a 20 mm joint. */
export const classroomX = (n: number): number => 1.8 + n * (3.6 + 0.02)

export function schoolModules(): Record<string, unknown>[] {
  const modules: Record<string, unknown>[] = []
  for (const floor of ['ground', 'first']) {
    for (let n = 0; n < 4; n++) modules.push({ id: `${floor}-c${n + 1}`, type: 'classroom', at: [classroomX(n), 6], floor, label: `${floor === 'ground' ? 'G' : '1'}.${n + 1}` })
  }
  modules.push({ id: 'ground-wc', type: 'toilet', at: [classroomX(4) - 0.3, 3], floor: 'ground', label: 'G.WC' })
  return modules
}

export function modularSchool(extra: Record<string, unknown> = {}): FloorPlan {
  return parseFloorPlan({
    version: '1',
    units: 'm',
    name: 'Modular school block',
    floors: [
      { id: 'ground', name: 'Ground floor', level: 0, elevation: 0 },
      { id: 'first', name: 'First floor', level: 1, elevation: 3.2 },
    ],
    walls: [],
    rooms: [],
    openings: [],
    moduleTypes: [CLASSROOM, TOILET],
    modules: schoolModules(),
    ...extra,
  })
}

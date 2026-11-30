/**
 * LVL-33 (C23): each volumetric module in the IFC as one assembly made in the factory, holding
 * its own floor, four walls and ceiling, so a supplier's tool counts modules, not walls.
 */
import { describe, expect, it } from 'vitest'
import { exportPlan } from '../../../export/planExport'
import { modularSchool } from '../../../test-support/modules'
import { parseDoc, str, num, ref, items, type Entity } from './step-reader'

const options = { projectId: 'p', projectName: 'Modular school', now: new Date('2026-11-30T12:00:00Z') }
const text = (data: string | Uint8Array): string => (typeof data === 'string' ? data : new TextDecoder().decode(data))
const refsOf = (value: Entity['args'][number]): number[] => items(value).map((v) => (v as { v: number }).v)

describe('the modular school block in its IFC', () => {
  it('writes one IfcElementAssembly per module, made in the factory, with its type and id', () => {
    const doc = parseDoc(text(exportPlan(modularSchool(), 'ifc', options).data))
    const assemblies = doc.order.filter((e) => e.type === 'IFCELEMENTASSEMBLY')
    expect(assemblies.map((e) => str(e.args[7]))).toEqual(['ground-c1', 'ground-c2', 'ground-c3', 'ground-c4', 'ground-wc', 'first-c1', 'first-c2', 'first-c3', 'first-c4'])
    expect(assemblies.map((e) => str(e.args[4]))).toEqual([...Array(4).fill('Classroom module'), 'Toilet module', ...Array(4).fill('Classroom module')])
    expect(assemblies.every((e) => e.args[8]!.t === 'enum' && e.args[8]!.v === 'FACTORY')).toBe(true)
  })

  it('aggregates six parts in each module, four walls and two slabs, and contains only the modules in the storey', () => {
    const doc = parseDoc(text(exportPlan(modularSchool(), 'ifc', options).data))
    const assemblies = doc.order.filter((e) => e.type === 'IFCELEMENTASSEMBLY')
    for (const assembly of assemblies) {
      const rel = doc.order.find((e) => e.type === 'IFCRELAGGREGATES' && ref(e.args[4]) === assembly.id)!
      const parts = refsOf(rel.args[5]).map((id) => doc.entities.get(id)!)
      expect(parts.map((p) => p.type).sort()).toEqual(['IFCSLAB', 'IFCSLAB', 'IFCWALL', 'IFCWALL', 'IFCWALL', 'IFCWALL'])
    }
    // The two neighbours' walls are written apart, each its own: 9 modules, 36 walls.
    expect(doc.order.filter((e) => e.type === 'IFCWALL').length).toBe(36)
    const contained = doc.order.filter((e) => e.type === 'IFCRELCONTAINEDINSPATIALSTRUCTURE' && refsOf(e.args[4]).some((id) => doc.entities.get(id)!.type === 'IFCELEMENTASSEMBLY'))
    expect(contained.map((e) => refsOf(e.args[4]).length)).toEqual([5, 4])
    for (const rel of contained) expect(refsOf(rel.args[4]).every((id) => doc.entities.get(id)!.type === 'IFCELEMENTASSEMBLY')).toBe(true)
  })

  it('sweeps each wall from the top of the module\'s floor to the underside of its ceiling, and gives the module\'s areas', () => {
    const doc = parseDoc(text(exportPlan(modularSchool(), 'ifc', options).data))
    const shapeOf = (e: Entity): Entity => {
      const shape = doc.entities.get(ref(e.args[6]))!
      const body = doc.entities.get(refsOf(shape.args[2])[0]!)!
      return doc.entities.get(refsOf(body.args[3])[0]!)!
    }
    const wall = doc.order.find((e) => e.type === 'IFCWALL')!
    expect(num(shapeOf(wall).args[3])).toBeCloseTo(3.2 - 0.25 - 0.2, 9)
    const sets = doc.order.filter((e) => e.type === 'IFCPROPERTYSET' && str(e.args[2]) === 'Grid_Module')
    expect(sets.length).toBe(9)
    const values = refsOf(sets[0]!.args[4]).map((id) => doc.entities.get(id)!)
    expect(values.map((v) => str(v.args[0]))).toEqual(['ModuleType', 'GrossArea', 'NetArea', 'Joint'])
  })

  it('writes no assembly for a plan with no modules', () => {
    const ifc = text(exportPlan(modularSchool({ modules: [], moduleTypes: [] }), 'ifc', options).data)
    expect(ifc).not.toContain('IFCELEMENTASSEMBLY')
  })
})

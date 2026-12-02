import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../../types/floorplan'
import { exportPlan } from '../../../export/planExport'
import { DXF_CATEGORIES, DXF_PRESETS, NEUTRAL_DXF_BLOCKS, NEUTRAL_DXF_PROFILE, readDxfProfile } from '../dxfProfile'
import { DXF_OPENING_ATTRIBUTES, DXF_ROOM_TAG } from '../dxf'
import { attributesOf, dxfProblems, modelEntities, readDxf, valueOf } from './dxf-reader'

/**
 * VEW-115: the blocks' names, the room tag's and the openings' attribute tags, and the naming
 * presets, are the profile's. With none of them stated, the file is the one it always was.
 */
const plan = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../fixtures/two-bed-flat.json'), 'utf8')))
const OPTIONS = { projectId: 'p', projectName: 'p', now: new Date('2026-11-22T00:00:00Z') } as const

function profileOf(file: unknown) {
  const reading = readDxfProfile(file)
  if (!('profile' in reading)) throw new Error(reading.problems.join('; '))
  return reading.profile
}
const dxfOf = (file?: unknown): string => exportPlan(plan, 'dxf', { ...OPTIONS, ...(file === undefined ? {} : { dxfProfile: profileOf(file) }) }).data as string
const blockNames = (dxf: string): string[] => readDxf(dxf).blocks.map((b) => b.name).filter((name) => !name.startsWith('*'))
const layerNames = (dxf: string): string[] => (readDxf(dxf).tables.get('LAYER')?.records ?? []).map((r) => valueOf(r, 2) ?? '')
const problems = (file: unknown): readonly string[] => {
  const reading = readDxfProfile(file)
  return 'problems' in reading ? reading.problems : []
}

describe('the blocks and attributes of a profile (VEW-115)', () => {
  it('the defaults are the names a file has always had', () => {
    expect(NEUTRAL_DXF_BLOCKS.roomTag).toBe(DXF_ROOM_TAG.block)
    expect(NEUTRAL_DXF_BLOCKS.roomTagAttributes).toEqual({ number: DXF_ROOM_TAG.number, name: DXF_ROOM_TAG.name, area: DXF_ROOM_TAG.area })
    expect(NEUTRAL_DXF_BLOCKS.openingAttributes).toEqual(DXF_OPENING_ATTRIBUTES)
    expect(profileOf({}).blocks).toBeUndefined()
    expect(dxfOf({ scale: 100, blocks: {} })).toBe(dxfOf({ scale: 100 }))
  })

  it('a preset of grid and no blocks part write the same file as no profile at 1:100', () => {
    expect(dxfOf({ preset: 'grid', scale: 100 })).toBe(dxfOf({ scale: 100 }))
  })

  it('a prefix starts every block Grid names, the room tag included', () => {
    const own = blockNames(dxfOf({ blocks: { prefix: 'ACME-' } }))
    const grid = blockNames(dxfOf())
    expect(own.length).toBe(grid.length)
    expect(grid.length).toBeGreaterThan(2)
    expect(own.every((name) => name.startsWith('ACME-'))).toBe(true)
    expect(own).toContain('ACME-ROOM-TAG')
    expect(own.map((name) => name.replace('ACME-', 'GRID-'))).toEqual(grid)
  })

  it('the room tag and the attribute tags are the office\'s own', () => {
    const dxf = dxfOf({ blocks: { roomTag: 'RMTAG', roomTagAttributes: { number: 'RM_NO', area: 'RM_AREA' }, openingAttributes: { mark: 'DR_MARK', sill: 'DR_SILL' } } })
    expect(blockNames(dxf)).toContain('RMTAG')
    expect(blockNames(dxf)).not.toContain('GRID-ROOM-TAG')
    const [tag] = attributesOf(dxf, 'RMTAG')
    expect(Object.keys(tag!).sort()).toEqual(['NAME', 'RM_AREA', 'RM_NO'])
    const marks = modelEntities(dxf, 'ATTRIB').map((e) => valueOf(e, 2))
    expect(marks).toContain('DR_MARK')
    expect(marks).toContain('DR_SILL')
    expect(marks).not.toContain('MARK')
    expect(marks).toContain('WIDTH')
    expect(dxfProblems(dxf)).toEqual([])
  })

  it('a preset renames every layer and the blocks, and keeps the pens', () => {
    const plain = dxfOf({ preset: 'plain' })
    expect(layerNames(plain).filter((n) => n.startsWith('GRID-'))).toEqual([])
    expect(layerNames(plain)).toContain('DOORS')
    expect(blockNames(plain)).toContain('ROOM-TAG')
    const discipline = dxfOf({ preset: 'discipline' })
    expect(layerNames(discipline)).toContain('A-DOORS')
    expect(blockNames(discipline)).toContain('A-ROOM-TAG')
    expect(dxfProblems(plain)).toEqual([])
    expect(dxfProblems(discipline)).toEqual([])
    const pens = profileOf({ preset: 'discipline' }).pens
    for (const category of DXF_CATEGORIES) expect(pens[category].layer.startsWith('A-')).toBe(true)
  })

  it('a layer and a block part of the file win over the preset', () => {
    const dxf = dxfOf({ preset: 'discipline', layers: { doors: { layer: 'MY-DOORS' } }, blocks: { prefix: 'Z-' } })
    expect(layerNames(dxf)).toContain('MY-DOORS')
    expect(layerNames(dxf)).toContain('A-WINDOWS')
    expect(blockNames(dxf)).toContain('Z-ROOM-TAG')
  })

  it('every preset is one start for the names', () => {
    expect(Object.keys(DXF_PRESETS)).toEqual(['grid', 'plain', 'discipline'])
  })

  it('refuses what is wrong, naming where', () => {
    expect(problems({ preset: 'other' })).toEqual(['preset must be one of grid, plain, discipline'])
    expect(problems({ blocks: 'x' })[0]).toContain('blocks must be an object')
    expect(problems({ blocks: { colour: 1 } })[0]).toContain('blocks."colour" is not a part of blocks')
    expect(problems({ blocks: { prefix: 'A/' } })[0]).toContain('blocks.prefix must be a name')
    expect(problems({ blocks: { prefix: 3 } })[0]).toContain('blocks.prefix must be a name')
    expect(problems({ blocks: { roomTag: '' } })[0]).toContain('blocks.roomTag must be a name')
    expect(problems({ blocks: { roomTag: '*TAG' } })[0]).toContain('blocks.roomTag must be a name')
    expect(problems({ blocks: { roomTagAttributes: { number: 'A B' } } })[0]).toContain('blocks.roomTagAttributes.number must be a tag')
    expect(problems({ blocks: { roomTagAttributes: { room: 'X' } } })[0]).toContain('blocks.roomTagAttributes."room" is not an attribute')
    expect(problems({ blocks: { roomTagAttributes: { number: 'X', name: 'x' } } })[0]).toContain('give the same tag')
    expect(problems({ blocks: { openingAttributes: { mark: 'SILL' } } })[0]).toContain('give the same tag')
    expect(problems({ blocks: { openingAttributes: 4 } })[0]).toContain('blocks.openingAttributes must be an object')
    expect(problems({ blocks: { prefix: 'A'.repeat(300) } })[0]).toContain('blocks.prefix must be a name')
  })

  it('a room tag named like a generated block leaves each block its own name', () => {
    const grid = blockNames(dxfOf())
    const door = grid.find((name) => name.startsWith('GRID-DOOR'))!
    const dxf = dxfOf({ blocks: { roomTag: door } })
    const names = blockNames(dxf).map((n) => n.toUpperCase())
    expect(new Set(names).size).toBe(names.length)
    expect(dxfProblems(dxf)).toEqual([])
  })
})

describe('the docs list every category (VEW-115)', () => {
  const docs = readFileSync(resolve(__dirname, '../../../../../../docs/commands.md'), 'utf8')
  const rows = new Map([...docs.matchAll(/^\| `([a-z-]+)` \| `([A-Z0-9-]+)` \|/gm)].map((m) => [m[1]!, m[2]!]))

  it('has a row for every category with the layer Grid gives it, and says how many there are', () => {
    for (const category of DXF_CATEGORIES) expect(rows.get(category), category).toBe(NEUTRAL_DXF_PROFILE.pens[category].layer)
    expect(docs).toContain(`The categories, ${DXF_CATEGORIES.length} of them`)
  })

  it('names the presets and the parts of blocks', () => {
    for (const word of [...Object.keys(DXF_PRESETS), 'roomTag', 'roomTagAttributes', 'openingAttributes', 'prefix']) expect(docs).toContain(`\`${word}\``)
  })
})

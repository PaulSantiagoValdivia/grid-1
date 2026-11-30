/**
 * CMD-71: every field of every tool's structured answer is described and a number says its unit.
 * A tool that answers with a field `outputFields.ts` does not describe fails here, so a new field
 * cannot go out without its words; the short tool list stays free of them.
 */
import { describe, expect, it } from 'vitest'
import { PathRefused } from '../../fs/projectFiles'
import { handleLine } from '../protocol'
import { describedOutput, OUTPUT_FIELDS, statesUnit, UNITS_STATEMENT } from '../outputFields'
import { GRID_TOOLS, projectTools } from '../serveTools'
import { toolDefinition } from '../toolkit'

type Schema = Record<string, unknown>

interface Field { readonly tool: string; readonly path: string; readonly name: string; readonly schema: Schema }

function fieldsOf(schema: unknown, tool: string, path: string, into: Field[]): void {
  if (typeof schema !== 'object' || schema === null) return
  const s = schema as Schema
  for (const [name, one] of Object.entries((s['properties'] ?? {}) as Record<string, Schema>)) {
    into.push({ tool, path: `${path}.${name}`, name, schema: one })
    fieldsOf(one, tool, `${path}.${name}`, into)
  }
  fieldsOf(s['items'], tool, `${path}[]`, into)
  fieldsOf(s['additionalProperties'], tool, `${path}{}`, into)
  for (const key of ['anyOf', 'oneOf']) for (const variant of (s[key] ?? []) as unknown[]) fieldsOf(variant, tool, path, into)
}

const fields: Field[] = []
for (const tool of GRID_TOOLS) fieldsOf(toolDefinition(tool)['outputSchema'], tool.name, '', fields)

const isNumber = (schema: Schema): boolean => [schema['type']].flat().includes('number') || [schema['type']].flat().includes('integer')

describe('the output fields of every tool', () => {
  it('are all described, each with words', () => {
    const bare = fields.filter((f) => typeof f.schema['description'] !== 'string' || (f.schema['description'] as string).trim() === '')
    expect(bare.map((f) => `${f.tool}${f.path}`)).toEqual([])
  })

  it('give a number its unit', () => {
    const unitless = fields.filter((f) => isNumber(f.schema) && !statesUnit(String(f.schema['description'])))
    expect(unitless.map((f) => `${f.tool}${f.path}: ${String(f.schema['description'])}`)).toEqual([])
  })

  it('are described by a table with no entry left over', () => {
    const used = new Set(fields.map((f) => f.name))
    expect(Object.keys(OUTPUT_FIELDS).filter((name) => !used.has(name))).toEqual([])
  })

  it('say at the root that figures are metres, square metres and degrees whatever the display units', () => {
    for (const tool of GRID_TOOLS) expect(toolDefinition(tool)['outputSchema']).toMatchObject({ description: expect.stringContaining('ft-in') })
    expect(UNITS_STATEMENT).toMatch(/metres.*square metres.*degrees/)
  })

  it('keep a field\'s own words and never change the schema they are written into', () => {
    const own = { type: 'object', properties: { area: { type: 'number', description: 'Mine, in square metres.' }, length: { type: 'number' } } }
    const frozen = JSON.stringify(own)
    const out = describedOutput(own) as { properties: Record<string, { description: string }> }
    expect(out.properties['area']!.description).toBe('Mine, in square metres.')
    expect(out.properties['length']!.description).toBe(OUTPUT_FIELDS['length'])
    expect(JSON.stringify(own)).toBe(frozen)
  })

  it('stay out of the short tool list', async () => {
    const text = await handleLine(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }), projectTools(new PathRefused('no project in this test')))
    expect(text as string).not.toContain(UNITS_STATEMENT)
  })
})

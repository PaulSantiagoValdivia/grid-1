/**
 * CMD-63: the tools an agent asks first about parking bays and columns name grid_takeoff, which
 * counts both: in the short tool list, and in a line of their answers on a plan that draws any.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { basementCarPark } from '@ongrid/floorplan/test-support/parking'
import { bench } from './replay/harness'
import { GRID_TOOLS } from '../serveTools'
import { listedDefinition } from '../toolList'

const bays = basementCarPark({ columns: undefined })
const both = basementCarPark()
const columns = basementCarPark({ bays: undefined })
const neither = basementCarPark({ bays: undefined, columns: undefined })

const BOTH = 'grid_takeoff counts the parking bays on each floor, and the columns by shape and size.'
const BAYS = 'grid_takeoff counts the parking bays on each floor.'
const ONLY_COLUMNS = 'grid_takeoff counts the columns by shape and size.'

const ASKS: readonly (readonly [string, Record<string, unknown>])[] = [
  ['grid_areas', {}],
  ['grid_find', { kind: ['room'] }],
  ['grid_count', { kind: ['room'], by: 'use' }],
  ['grid_describe', {}],
]

describe('pointing to grid_takeoff for parking bays and columns (CMD-63)', () => {
  const b = bench({ 'bays.json': bays, 'both.json': both, 'columns.json': columns, 'neither.json': neither })
  afterAll(() => b.close())

  it('names it in each tool\'s listed description, whole within the cut', () => {
    for (const name of ['grid_areas', 'grid_find', 'grid_count', 'grid_describe']) {
      const listed = listedDefinition(GRID_TOOLS.find((tool) => tool.name === name)!)['description'] as string
      expect(listed, name).toMatch(/parking bays.*column.*grid_takeoff|grid_takeoff.*parking bays.*column/)
    }
    const takeoff = listedDefinition(GRID_TOOLS.find((tool) => tool.name === 'grid_takeoff')!)['description'] as string
    expect(takeoff).toMatch(/how many parking bays or columns/)
    expect(takeoff).toMatch(/spreadsheet\.$/)
  })

  it('says in each answer what the take-off counts on the plan', async () => {
    for (const [tool, args] of ASKS) {
      for (const [plan, line] of [['both.json', BOTH], ['bays.json', BAYS], ['columns.json', ONLY_COLUMNS]] as const) {
        const reply = await b.call(tool, { plan, ...args })
        expect(reply.isError, `${tool} ${plan}: ${reply.text}`).toBe(false)
        expect(reply.text.split('\n'), `${tool} ${plan}`).toContain(line)
      }
      const none = await b.call(tool, { plan: 'neither.json', ...args })
      expect(none.text, tool).not.toContain('grid_takeoff counts')
    }
  })

  it('goes by the floor asked for', async () => {
    const ground = await b.call('grid_count', { plan: 'both.json', floor: 'ground', kind: ['room'] })
    expect(ground.isError, ground.text).toBe(false)
    expect(ground.text).not.toContain('grid_takeoff counts')
  })

  it('adds nothing to a table, to rooms text, to a line or to a person\'s description', async () => {
    for (const [tool, args] of [['grid_areas', { format: 'csv' }], ['grid_describe', { as: 'rooms' }], ['grid_describe', { length: 'line' }], ['grid_describe', { for: 'person' }]] as const) {
      const reply = await b.call(tool, { plan: 'both.json', ...args })
      expect(reply.text, JSON.stringify(args)).not.toContain('grid_takeoff')
    }
  })

  it('says it in the language of the answer', async () => {
    const reply = await b.call('grid_areas', { plan: 'both.json', language: 'es' })
    expect(reply.text).toContain('grid_takeoff cuenta las plazas de aparcamiento de cada planta y los pilares por forma y tamaño.')
  })
})

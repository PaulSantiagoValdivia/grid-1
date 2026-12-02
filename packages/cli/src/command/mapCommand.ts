/**
 * VEW-103: `grid export --format map`, a robot map, an occupancy grid, written by `grid_map`'s own
 * code (`mcp/mapTool.ts`): the options of the other formats are refused by name, and the map's own
 * are refused for them.
 */
import { MAP_FORMAT, mapLines, writeRobotMap, type MapRequest } from '../mcp/mapTool'
import { MAP_DOORS, MAP_IMAGES, MAP_OBSTACLES, type MapDoors, type MapImage, type MapObstacles } from '../export/robotMap'
import { ToolRefusal } from '../mcp/toolkit'
import { openProject } from '../fs/projectFiles'
import { ReadCommandRefused } from './read'
import { textOf, UsageError, type ParsedArgs } from './options'

/** The options only a map takes. --origin is a GLB's too (VEW-97), so only its meaning differs. */
const MAP_ONLY = ['--image', '--resolution', '--obstacles'] as const
/** The options of the other formats a map refuses. */
const NOT_MAP = ['--scale', '--no-roofs', '--arc-segments', '--walls', '--walkable', '--model-scale', '--date', '--what', '--csv', '--units', '--decimal'] as const

/** The map asked for, or null when the format is another; options of the other kind refused by name. */
export function mapRequestOf(parsed: ParsedArgs, planFile: string): MapRequest | null {
  const given = (names: readonly string[]): string[] => names.filter((option) => parsed.values.has(option))
  if (textOf(parsed, '--format') !== MAP_FORMAT) {
    const mapOnly = given(MAP_ONLY)
    if (mapOnly.length > 0) throw new UsageError(`${mapOnly.join(' and ')} ${mapOnly.length === 1 ? 'is' : 'are'} for --format map only: leave ${mapOnly.length === 1 ? 'it' : 'them'} out.`)
    return null
  }
  const other = given(NOT_MAP)
  if (other.length > 0) throw new UsageError(`${other.join(' and ')} ${other.length === 1 ? 'is' : 'are'} not for a map: leave ${other.length === 1 ? 'it' : 'them'} out.`)
  const pick = <T extends string>(option: string, words: readonly T[]): T | undefined => {
    const value = textOf(parsed, option)
    if (value === undefined) return undefined
    if (!(words as readonly string[]).includes(value)) throw new UsageError(`${option} ${JSON.stringify(value)} is not one a map takes: use one of ${words.join(', ')}.`)
    return value as T
  }
  const resolutionText = textOf(parsed, '--resolution')
  const resolution = resolutionText === undefined ? undefined : /^\d+(\.\d+)?$/.test(resolutionText.trim()) ? Number(resolutionText) : Number.NaN
  if (resolution !== undefined && !Number.isFinite(resolution)) throw new UsageError(`--resolution ${JSON.stringify(resolutionText)} is not a number: give metres per cell, such as 0.05.`)
  const image: MapImage | undefined = pick('--image', MAP_IMAGES)
  const obstacles: MapObstacles | undefined = pick('--obstacles', MAP_OBSTACLES)
  const doors: MapDoors | undefined = pick('--doors', MAP_DOORS)
  const optional = <K extends string, V>(key: K, value: V | undefined): Partial<Record<K, V>> => (value === undefined ? {} : ({ [key]: value } as Record<K, V>))
  return {
    plan: planFile,
    ...optional('image', image), ...optional('resolution', resolution), ...optional('origin', textOf(parsed, '--origin')),
    ...optional('obstacles', obstacles), ...optional('doors', doors), ...optional('floor', textOf(parsed, '--floor')), ...optional('out', textOf(parsed, '--out')),
  }
}

/** Writes the map and says where, on standard output; a refusal names the options as the command takes them. */
export function mapCommand(io: { readonly cwd: string; stdout(text: string): void }, projectOption: string | undefined, request: MapRequest): void {
  const project = openProject(projectOption, io.cwd)
  try {
    io.stdout(`${mapLines(writeRobotMap({ project }, request)).join('\n')}\n`)
  } catch (error) {
    if (error instanceof ToolRefusal) throw new ReadCommandRefused(error.message.replace(/^(resolution|origin|out) /, '--$1 ').replace(/leave (origin|out) out/g, 'leave --$1 out').replace(/give resolution /g, 'give --resolution ').replace(/name one floor/g, 'name one --floor'), { cause: error })
    throw error
  }
}

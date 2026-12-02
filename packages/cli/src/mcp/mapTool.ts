/**
 * VEW-103: `grid_map`, a robot map, an occupancy grid of the plan (`export/robotMap.ts`), written
 * as the image and YAML pair a robot's navigation stack reads: into `exports/` beside the plan,
 * `<plan>-map.pgm` and `<plan>-map.yaml` (with the floor's word for each floor of a plan of
 * several), or to `out`. `grid_export format=map` and `grid export --format map` call
 * `writeRobotMap` too, so the three write the same files.
 */
import path from 'path'
import { columnFootprint, columnsOnFloor, inIdOrder, limit, planFloors, resolveFloor } from '@ongrid/floorplan/geometry'
import { ALL_FLOORS, exportBaseOf, NEUTRAL_EXPORT_NAME, exportFloorId, ExportWriteFailed, floorWord, writeBesidePlan } from '../command/export'
import { PlanRefused } from '../command/plan'
import { planData } from '../export/planData'
import { MAP_DOORS, MAP_IMAGES, MAP_OBSTACLES, mapImage, MapRefused, mapYaml, robotMap, type MapColumn, type MapDoors, type MapImage, type MapObstacles } from '../export/robotMap'
import { PATH_MAX, PathRefused, quoted, type Project } from '../fs/projectFiles'
import { pointOf, rounded, type Point } from '../quantities/geometry'
import { surveyPlan } from '../quantities/survey'
import { FLOOR_ARG, floorArg, PLAN_ARG, listSchema, NUMBER, objectSchema, readPlan, STRING, ToolRefusal, type GridTool, type ToolContext } from './toolkit'
import { version } from '../../package.json'

export const MAP_TOOL_NAME = 'grid_map'

/** The format grid_export and grid export write a robot map as. */
export const MAP_FORMAT = 'map'

export interface MapRequest {
  /** The plan file; the project's own plan.json when left out. */
  readonly plan?: string
  readonly image?: MapImage
  readonly resolution?: number
  /** The image's lower-left corner in the plan's metres, `"x,y"` as given. */
  readonly origin?: string
  readonly obstacles?: MapObstacles
  readonly doors?: MapDoors
  /** A floor by its id or name; every floor when left out or `all`. */
  readonly floor?: string
  /** A `.yaml` (or `.yml`) file inside the project; the image is written beside it. */
  readonly out?: string
}

export interface MapFile {
  readonly floor: string
  readonly elevation: number
  /** Real paths written. */
  readonly yaml: string
  readonly image: string
  readonly occupied: number
  readonly free: number
}

export interface MapDone {
  readonly project: Project
  readonly files: readonly MapFile[]
  readonly image: MapImage
  readonly resolution: number
  readonly origin: Point
  readonly width: number
  readonly height: number
  readonly obstacles: MapObstacles
  readonly doors: MapDoors
  /** The plan's floors the map does not hold. */
  readonly floorsLeftOut: readonly string[]
  readonly note?: string
}

/** `"x,y"` in metres, as `origin` takes it. */
function originOf(text: string): Point {
  const parts = text.split(',').map((part) => part.trim())
  const numbers = parts.map((part) => (/^-?\d+(\.\d+)?$/.test(part) ? Number(part) : Number.NaN))
  if (numbers.length !== 2 || numbers.some((n) => !Number.isFinite(n))) throw new ToolRefusal(`origin ${quoted(text)} is not a point: write x,y in metres, such as -1,-0.5.`)
  return [numbers[0]!, numbers[1]!]
}

/** The resolution asked for, held to the table's finest and coarsest. */
function resolutionOf(asked: number | undefined): number {
  if (asked === undefined) return limit('mapResolution')
  const finest = limit('mapResolutionFinest')
  const coarsest = limit('mapResolutionCoarsest')
  if (!Number.isFinite(asked) || asked < finest || asked > coarsest) throw new ToolRefusal(`resolution ${asked} is not one Grid maps at: give metres per cell from ${finest} to ${coarsest}, such as ${limit('mapResolution')}.`)
  return asked
}

/**
 * Reads the plan, makes the map of the floors asked for over one frame and writes each floor's
 * image and YAML. Refusals are `ToolRefusal`s, worded with the tool's argument names.
 */
export function writeRobotMap(context: ToolContext, request: MapRequest): MapDone {
  const image = request.image ?? 'pgm'
  const obstacles = request.obstacles ?? 'fixtures'
  const doors = request.doors ?? 'stated'
  const resolution = resolutionOf(request.resolution)
  const origin = request.origin === undefined ? undefined : originOf(request.origin)
  const { project, file, loaded } = readPlan(context, request.plan)
  const planFile = request.plan ?? project.relative(file)
  const ordered = inIdOrder(loaded.plan)
  const all = planFloors(ordered).map((floor, order) => ({ floor, order })).sort((a, b) => a.floor.level - b.floor.level || a.order - b.order).map(({ floor }) => floor)
  let held = all
  if (request.floor !== undefined && !(request.floor === ALL_FLOORS && exportFloorId(ordered, ALL_FLOORS) === undefined)) {
    const id = exportFloorId(ordered, request.floor) ?? floorArg(ordered, request.floor)!
    held = all.filter((floor) => floor.id === resolveFloor(ordered, id))
  }
  if (request.out !== undefined) {
    if (!/\.ya?ml$/i.test(request.out)) throw new ToolRefusal(`out ${quoted(request.out)} does not end in .yaml: name the map's .yaml file; the image is written beside it.`)
    if (held.length > 1) throw new ToolRefusal('out names one map, and this plan has a map per floor: name one floor, or leave out out to write every floor into exports/.')
    // A path outside the project is refused by the name given, before the image beside it is named.
    project.resolve(request.out)
  }
  const ids = held.map((floor) => floor.id)
  const data = planData(surveyPlan(loaded.plan), loaded.plan, ids)
  const columns: MapColumn[] = ids.flatMap((floor) => columnsOnFloor(loaded.plan, floor).map((column) => ({ floor, ring: columnFootprint(column).map(pointOf) })))
  let map: ReturnType<typeof robotMap>
  try {
    map = robotMap(data, columns, { resolution, obstacles, doors, ...(origin === undefined ? {} : { origin }) })
  } catch (error) {
    if (error instanceof MapRefused) throw new ToolRefusal(error.message, { cause: error })
    throw error
  }
  if (map === null || (data.rooms.length === 0 && data.walls.length === 0)) {
    const where = held.length === 1 && all.length > 1 ? ` on floor ${JSON.stringify(held[0]!.id)}` : ''
    throw new ToolRefusal(`Nothing to map: ${planFile} has no wall or room${where}. No file was written.`, { cause: new PlanRefused('nothing to map') })
  }
  const named = exportBaseOf(planFile)
  const several = all.length > 1
  const files: MapFile[] = []
  for (const floor of map.floors) {
    const at = all.findIndex((one) => one.id === floor.floor)
    const stem = several ? `${named.base}-map-${floorWord(all[at]!) ?? `floor-${at + 1}`}` : `${named.base}-map`
    const imageData = mapImage(image, map, floor.cells)
    let yaml: string
    let written: string
    if (request.out !== undefined) {
      const imageOut = request.out.replace(/\.ya?ml$/i, `.${image}`)
      try {
        written = project.writeFile(imageOut, imageData)
        yaml = project.writeFile(request.out, mapYaml(path.basename(imageOut), map, floor))
      } catch (error) {
        if (error instanceof PathRefused) throw error
        throw new ExportWriteFailed(`Can't write ${quoted(request.out)}: ${(error as NodeJS.ErrnoException).code === 'ENOENT' ? 'its folder does not exist' : 'it cannot be written there'}. Nothing was written.`)
      }
    } else {
      written = writeBesidePlan(project, planFile, `${stem}.${image}`, imageData)
      yaml = writeBesidePlan(project, planFile, `${stem}.yaml`, mapYaml(`${stem}.${image}`, map, floor))
    }
    files.push({ floor: floor.floor, elevation: floor.elevation, yaml, image: written, occupied: floor.occupied, free: floor.free })
  }
  const done: MapDone = {
    project, files, image, resolution, origin: map.origin, width: map.width, height: map.height, obstacles, doors,
    floorsLeftOut: all.filter((floor) => !ids.includes(floor.id)).map((floor) => floor.id),
  }
  return named.note === undefined ? done : { ...done, note: `Named the map after ${NEUTRAL_EXPORT_NAME}: ${named.note}.` }
}

/** The lines that say what was written and how to read it. */
export function mapLines(done: MapDone): string[] {
  const { project } = done
  const lines: string[] = []
  for (const file of done.files) {
    const which = done.files.length > 1 ? ` (floor ${JSON.stringify(file.floor)}, its floor level ${rounded(file.elevation)} m)` : ''
    lines.push(`Wrote ${quoted(project.relative(file.yaml))} and ${quoted(project.relative(file.image))} in the project folder${which}.`)
  }
  const frame = done.files.length > 1 ? ', every floor in this one frame' : ''
  lines.push(`An occupancy grid for a robot's map: ${done.width} by ${done.height} cells at ${done.resolution} m, its lower-left corner at ${done.origin[0]},${done.origin[1]} in the plan's metres${frame}.`)
  const blocks = done.obstacles === 'fixtures' ? 'walls, windows, columns, kept-out rooms and fixtures and furniture' : 'walls, windows, columns and kept-out rooms'
  const doorWord = done.doors === 'open' ? 'every door open' : done.doors === 'closed' ? 'every door closed' : 'each door as its door state fact says (open when it says none)'
  lines.push(`Black is occupied (${blocks}), white free (the rooms' floors), grey unknown (outside every room); ${doorWord}.`)
  lines.push('Stairs and ramps are not marked: each is the floor of the room it stands in, so keep the robot off them with a keep out fact on that room.')
  if (done.floorsLeftOut.length > 0) lines.push(`Floors not in this map: ${done.floorsLeftOut.map((id) => JSON.stringify(id)).join(', ')}.`)
  if (done.note) lines.push(done.note)
  return lines
}

/** The answer's data, the same from grid_map and grid_export format=map. */
export function mapData(done: MapDone): Record<string, unknown> {
  const { project } = done
  return {
    image: done.image, resolution: done.resolution, origin: [...done.origin], widthCells: done.width, heightCells: done.height,
    obstacles: done.obstacles, doors: done.doors,
    maps: done.files.map((file) => ({ floor: file.floor, elevation: file.elevation, yaml: project.relative(file.yaml), image: project.relative(file.image), occupiedCells: file.occupied, freeCells: file.free })),
  }
}

const MAP_OUTPUT = {
  image: STRING,
  resolution: NUMBER,
  origin: listSchema(NUMBER),
  widthCells: NUMBER,
  heightCells: NUMBER,
  obstacles: STRING,
  doors: STRING,
  maps: listSchema(objectSchema({ floor: STRING, elevation: NUMBER, yaml: STRING, image: STRING, occupiedCells: NUMBER, freeCells: NUMBER })),
}

export const mapTool: GridTool = {
  name: MAP_TOOL_NAME,
  title: 'Write a robot map',
  hint: 'write-file',
  description:
    'Use this when the person wants a robot map, an occupancy grid, a costmap or a navigation map of the building for a robot, a vacuum or a drone indoors: the image and YAML pair a navigation stack loads as it is (ROS map_server, Nav2). '
    + 'It writes into the exports folder beside the plan <plan>-map.pgm and <plan>-map.yaml (with the floor\'s name after map for each floor of a plan of several, every floor in one frame: the same origin, size and resolution, the plan\'s own x and y in metres), or to out. '
    + `format png writes a PNG in place of the PGM. Black cells (0) are occupied, white (254) free, grey (205) unknown, in trinary mode: the rooms' floors are free, outside every room unknown; walls, windows, columns and rooms with the fact keep out are occupied, and fixtures and furniture unless obstacles is walls. doors open or closed sets every door; stated, the default, closes the doors whose fact door state is closed (grid_set_facts). resolution is metres per cell (${limit('mapResolution')} when left out); origin is the image's lower-left corner in plan metres, the building's corner less ${limit('mapMargin')} m when left out. `
    + 'Stairs and ramps are not marked. It never changes the plan. '
    + 'Do not use for who sits where in the building (that is grid seats on the command line), for a picture to look at (grid_view) or for the geometry as polygons (grid_export format geojson).',
  args: {
    plan: PLAN_ARG,
    format: { type: 'string', enum: MAP_IMAGES, description: 'The image\'s format: pgm (the default, as map_server examples use) or png.', examples: ['png'] },
    resolution: { type: 'number', description: `Metres per cell, from ${limit('mapResolutionFinest')} to ${limit('mapResolutionCoarsest')}. ${limit('mapResolution')} when left out.`, examples: [0.05, 0.1], minimum: limit('mapResolutionFinest'), maximum: limit('mapResolutionCoarsest') },
    origin: { type: 'string', maxLength: 60, description: 'The image\'s lower-left corner as x,y in the plan\'s metres, at or below and left of the building. Left out, the building\'s corner less a margin.', examples: ['-1,-1', '0,0'] },
    obstacles: { type: 'string', enum: MAP_OBSTACLES, description: 'walls: the walls, windows, columns and kept-out rooms only; fixtures (the default): fixtures and furniture too.', examples: ['walls'] },
    doors: { type: 'string', enum: MAP_DOORS, description: 'open: every door\'s opening free; closed: every one occupied; stated (the default): by each door\'s door state fact.', examples: ['closed'] },
    floor: { ...FLOOR_ARG, description: 'One floor of the plan\'s "floors", by its id or name, for its map alone. Every floor when left out, each in the same frame.' },
    out: { type: 'string', maxLength: PATH_MAX, description: 'The map\'s .yaml file inside the project folder, the image beside it with the same name. One floor only. The exports folder when left out.', examples: ['maps/ground.yaml'] },
  },
  outputSchema: objectSchema({ written: STRING, format: STRING, ...MAP_OUTPUT, gridVersion: STRING }),
  run(args, context) {
    try {
      const done = writeRobotMap(context, {
        ...(args['plan'] === undefined ? {} : { plan: args['plan'] as string }),
        ...(args['format'] === undefined ? {} : { image: args['format'] as MapImage }),
        ...(args['resolution'] === undefined ? {} : { resolution: args['resolution'] as number }),
        ...(args['origin'] === undefined ? {} : { origin: args['origin'] as string }),
        ...(args['obstacles'] === undefined ? {} : { obstacles: args['obstacles'] as MapObstacles }),
        ...(args['doors'] === undefined ? {} : { doors: args['doors'] as MapDoors }),
        ...(args['floor'] === undefined ? {} : { floor: args['floor'] as string }),
        ...(args['out'] === undefined ? {} : { out: args['out'] as string }),
      })
      return { text: mapLines(done).join('\n'), data: { written: done.project.relative(done.files[0]!.yaml), format: 'map', ...mapData(done), gridVersion: version } }
    } catch (error) {
      if (error instanceof PathRefused || error instanceof PlanRefused || error instanceof ExportWriteFailed) throw new ToolRefusal(error.message, { cause: error })
      throw error
    }
  },
}

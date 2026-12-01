import { inflateSync } from 'zlib'
import { describe, expect, it } from 'vitest'
import { withTolerances, type FloorPlan } from '@ongrid/floorplan/geometry'
import { twoFloorHouse } from '@ongrid/floorplan/test-support/plans'
import { crc32 } from '../../distribution/zip'
import { surveyPlan } from '../../quantities/survey'
import { planData, type PlanData } from '../planData'
import { MAP_FREE, MAP_OCCUPIED, MAP_UNKNOWN, mapPgm, mapPng, MapRefused, mapYaml, robotMap, type MapOptions, type RobotMap } from '../robotMap'

/**
 * VEW-103: a robot map, an occupancy grid of the plan. The two-floor house: a hall at x 0..4,
 * y 0..4 with a door into the kitchen in the wall at x 4 (`d_hk`, at y 1.5..2.4), a window in the
 * kitchen's south wall (`win_k`, x 6..7.2), the bathroom kept out, and a fixture in the hall.
 */
function house(change: (plan: FloorPlan) => FloorPlan = (plan) => plan): FloorPlan {
  const plan = twoFloorHouse()
  return change({
    ...plan,
    rooms: plan.rooms.map((r) => (r.id === 'bathroom' ? { ...r, properties: { 'keep out': true } } : r)),
    items: [{ id: 'wc', kind: 'toilet', at: [2, 2], size: [0.4, 0.7], height: 0.8 }],
  })
}

const OPTIONS: MapOptions = { resolution: 0.05, obstacles: 'fixtures', doors: 'stated' }

function mapOf(plan: FloorPlan, options: Partial<MapOptions> = {}): RobotMap {
  return robotMap(planData(surveyPlan(plan), plan), [], { ...OPTIONS, ...options })!
}

/** The cell at a plan point on a floor. */
function at(map: RobotMap, floor: string, x: number, y: number): number {
  const i = Math.floor((x - map.origin[0]) / map.resolution)
  const j = Math.floor((y - map.origin[1]) / map.resolution)
  return map.floors.find((one) => one.floor === floor)!.cells[(map.height - 1 - j) * map.width + i]!
}

describe('a robot map (VEW-103)', () => {
  it('draws every floor over one frame: the building less a margin, on the resolution\'s grid', () => {
    const map = mapOf(house())
    expect(map.floors.map((floor) => [floor.floor, floor.elevation])).toEqual([['ground', 0], ['first', 2.95]])
    // The exterior walls are 0.2 thick: the building runs from -0.1 to 10.1 and 8.1; the margin is 0.5.
    expect(map.origin).toEqual([-0.6, -0.6])
    expect([map.width, map.height]).toEqual([224, 184])
    for (const floor of map.floors) expect(floor.cells.length).toBe(map.width * map.height)
  })

  it('marks the rooms\' floors free, the walls occupied and outside every room unknown', () => {
    const map = mapOf(house())
    expect(at(map, 'ground', 2, 1)).toBe(MAP_FREE)
    expect(at(map, 'ground', 4, 1)).toBe(MAP_OCCUPIED)
    expect(at(map, 'ground', 0, 6)).toBe(MAP_OCCUPIED)
    expect(at(map, 'ground', -0.4, -0.4)).toBe(MAP_UNKNOWN)
    expect(at(map, 'first', 2, 6)).toBe(MAP_FREE)
    expect(at(map, 'first', 5, 2)).toBe(MAP_OCCUPIED)
  })

  it('blocks windows and kept-out rooms, and fixtures unless obstacles is walls', () => {
    const map = mapOf(house())
    expect(at(map, 'ground', 6.6, 0)).toBe(MAP_OCCUPIED)
    expect(at(map, 'ground', 7.5, 6)).toBe(MAP_OCCUPIED)
    expect(at(map, 'ground', 2, 2)).toBe(MAP_OCCUPIED)
    expect(at(mapOf(house(), { obstacles: 'walls' }), 'ground', 2, 2)).toBe(MAP_FREE)
  })

  it('leaves a door free when open, fills it when closed, and follows its door state when stated', () => {
    expect(at(mapOf(house()), 'ground', 4, 1.95)).toBe(MAP_FREE)
    expect(at(mapOf(house(), { doors: 'open' }), 'ground', 4, 1.95)).toBe(MAP_FREE)
    expect(at(mapOf(house(), { doors: 'closed' }), 'ground', 4, 1.95)).toBe(MAP_OCCUPIED)
    const shut = house((plan) => ({ ...plan, openings: plan.openings.map((o) => (o.id === 'd_hk' ? { ...o, properties: { 'door state': 'Closed' } } : o)) }))
    expect(at(mapOf(shut), 'ground', 4, 1.95)).toBe(MAP_OCCUPIED)
    expect(at(mapOf(shut, { doors: 'open' }), 'ground', 4, 1.95)).toBe(MAP_FREE)
  })

  it('never leaves a gap in a wall thinner than a cell, however it runs', () => {
    // A wall 2 cm thick running at a slant across cells 10 cm wide, with a room on both sides.
    const run = [[0, 0.03], [5, 4.03], [5, 4.05], [0, 0.05]] as const
    const data = {
      grid: { version: 1, units: 'm', frame: 'plan', floors: [{ id: 'f', name: 'F', level: 0, elevation: 0 }] },
      rooms: [{ floor: 'f', keepOut: false, polygon: [[-1, -1], [6, -1], [6, 5], [-1, 5]], holes: [] }],
      walls: [{ floor: 'f', virtual: false, polygons: [run] }],
      openings: [],
      items: [],
    } as unknown as PlanData
    const map = robotMap(data, [], { ...OPTIONS, resolution: 0.1 })!
    const cells = map.floors[0]!.cells
    const occupied = new Set<number>()
    cells.forEach((cell, k) => { if (cell === MAP_OCCUPIED) occupied.add(k) })
    // The occupied cells from one end of the wall reach the other through cells that share a side.
    const key = (x: number, y: number): number => (map.height - 1 - Math.floor((y - map.origin[1]) / 0.1)) * map.width + Math.floor((x - map.origin[0]) / 0.1)
    const seen = new Set([key(0, 0.04)])
    const queue = [...seen]
    while (queue.length > 0) {
      const k = queue.pop()!
      for (const next of [k - 1, k + 1, k - map.width, k + map.width]) {
        if (occupied.has(next) && !seen.has(next)) {
          seen.add(next)
          queue.push(next)
        }
      }
    }
    expect(seen.has(key(5, 4.04))).toBe(true)
  })

  it('takes a stated origin and resolution, and refuses an origin that cuts the building off', () => {
    const map = mapOf(house(), { resolution: 0.1, origin: [-2, -1] })
    expect(map.origin).toEqual([-2, -1])
    expect(map.width).toBe(Math.ceil((10.1 + 0.5 + 2) / 0.1))
    expect(() => mapOf(house(), { origin: [1, 0] })).toThrow(MapRefused)
    expect(() => mapOf(house(), { origin: [1, 0] })).toThrow('origin 1,0 would cut the building off')
  })

  it('refuses a map of more cells than a floor may hold, with the resolution it fits at', () => {
    withTolerances({ mapCellsMost: 10_000 }, () => {
      expect(() => mapOf(house())).toThrow(/more than the 10000 cells a floor may hold: give resolution 0\.\d+ or coarser/)
    })
  })

  it('writes a binary PGM and a greyscale PNG of the cells, top row first', () => {
    const map = mapOf(house())
    const cells = map.floors[0]!.cells
    const pgm = Buffer.from(mapPgm(map, cells))
    const header = `P5\n${map.width} ${map.height}\n255\n`
    expect(pgm.subarray(0, header.length).toString('latin1')).toBe(header)
    expect(pgm.length).toBe(header.length + cells.length)
    expect(pgm.subarray(header.length).equals(Buffer.from(cells))).toBe(true)

    const png = Buffer.from(mapPng(map, cells))
    expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    expect(png.subarray(12, 16).toString('latin1')).toBe('IHDR')
    expect([png.readUInt32BE(16), png.readUInt32BE(20), png[24], png[25]]).toEqual([map.width, map.height, 8, 0])
    expect(png.readUInt32BE(29)).toBe(crc32(png.subarray(12, 29)))
    const idatLength = png.readUInt32BE(33)
    expect(png.subarray(37, 41).toString('latin1')).toBe('IDAT')
    const rows = inflateSync(png.subarray(41, 41 + idatLength))
    expect(rows.length).toBe((map.width + 1) * map.height)
    expect(rows[0]).toBe(0)
    expect(rows.subarray(1, map.width + 1).equals(Buffer.from(cells.subarray(0, map.width)))).toBe(true)
    expect(png.subarray(png.length - 8, png.length - 4).toString('latin1')).toBe('IEND')
  })

  it('writes the YAML a navigation stack reads, naming the image beside it', () => {
    const map = mapOf(house())
    const yaml = mapYaml('house-map-ground-floor.pgm', map, map.floors[0]!)
    expect(yaml.split('\n').filter((line) => !line.startsWith('#'))).toEqual([
      'image: "house-map-ground-floor.pgm"',
      'mode: trinary',
      'resolution: 0.05',
      'origin: [-0.6, -0.6, 0.0]',
      'negate: 0',
      'occupied_thresh: 0.65',
      'free_thresh: 0.196',
      '',
    ])
    expect(yaml).toContain('(occupancy grid) of floor "ground"')
  })
})

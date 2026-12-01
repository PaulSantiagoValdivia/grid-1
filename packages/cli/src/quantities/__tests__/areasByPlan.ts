/** ARE-120: a tower of mixed use for the areas per kind of building and per zone. */
import { towerPlan } from './lettablePlans'

type Raw = { floors: Record<string, unknown>[]; walls: Record<string, unknown>[]; rooms: Record<string, unknown>[]; openings: Record<string, unknown>[] } & Record<string, unknown>

/**
 * Three floors of the lettable tower (a main room, a corridor and a core of lift, stair and plant
 * on each): a shop on the ground floor, a hotel on the first and flats on the second, each floor
 * stating its kind. With `zones`, the main rooms state a zone fact, the first floor states one for
 * its corridor, and the ground floor's corridor has none.
 */
export function mixedTower(options: { zones?: boolean; kinds?: boolean } = {}): Raw {
  const raw = towerPlan() as Raw
  const copy = (list: Record<string, unknown>[], match: (part: Record<string, unknown>) => boolean) =>
    list.filter(match).map((part) => JSON.parse(JSON.stringify(part).replaceAll('f1', 'f2')) as Record<string, unknown>)
  raw.floors.push({ id: 'f2', name: 'Second', level: 2 })
  raw.walls.push(...copy(raw.walls, (w) => w['floor'] === 'f1'))
  raw.rooms.push(...copy(raw.rooms, (r) => r['floor'] === 'f1'))
  raw.openings.push(...copy(raw.openings, (o) => String(o['id']).startsWith('f1-')))
  const main = (floor: string) => raw.rooms.find((r) => r['id'] === `${floor}-main`)!
  main('f1')['name'] = 'Bedrooms'
  main('f1')['use'] = 'bedroom'
  main('f2')['name'] = 'Flat'
  main('f2')['use'] = 'living'
  if (options.kinds !== false) {
    const kinds: Record<string, string> = { g: 'shop', f1: 'hotel', f2: 'flats' }
    for (const floor of raw.floors) floor['building'] = kinds[floor['id'] as string]
  }
  if (options.zones) {
    main('g')['properties'] = { zone: 'Retail' }
    main('f1')['properties'] = { zone: 'Hotel' }
    main('f2')['properties'] = { Zone: 'Residences' }
    raw.floors[1]!['properties'] = { zone: 'Hotel' }
  }
  return raw
}

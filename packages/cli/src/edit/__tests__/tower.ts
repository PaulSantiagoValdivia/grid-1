/**
 * MSG-38: the lab's block of seven floors (`fixtures/edits/block-588.json`), stacked `copies`
 * times with its ids made unique per copy: a tall plan of many floors and rooms to change.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'

/** The lab's block of seven floors, stacked `copies` times. */
export function tower(copies: number): Record<string, unknown> {
  const base = JSON.parse(readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/edits/block-588.json'), 'utf8')) as {
    floors: Array<{ id: string; name: string; level: number }>
    walls: Array<{ id: string; floor: string }>
    rooms: Array<{ id: string; boundary: string[]; floor: string }>
    openings: Array<{ id: string; wall: string; floor?: string }>
  }
  const each = <T>(make: (c: number) => T[]): T[] => Array.from({ length: copies }, (_, c) => make(c)).flat()
  const p = (c: number, id: string): string => `c${c}-${id}`
  return {
    ...base,
    floors: each((c) => base.floors.map((f) => ({ ...f, id: p(c, f.id), name: `${f.name} ${c}`, level: f.level + c * base.floors.length }))),
    walls: each((c) => base.walls.map((w) => ({ ...w, id: p(c, w.id), floor: p(c, w.floor) }))),
    rooms: each((c) => base.rooms.map((r) => ({ ...r, id: p(c, r.id), boundary: r.boundary.map((id) => p(c, id)), floor: p(c, r.floor) }))),
    openings: each((c) => base.openings.map((o) => ({ ...o, id: p(c, o.id), wall: p(c, o.wall), ...(o.floor === undefined ? {} : { floor: p(c, o.floor) }) }))),
  }
}

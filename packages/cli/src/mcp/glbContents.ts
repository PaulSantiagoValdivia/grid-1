/**
 * VEW-102: what a GLB `grid_export` wrote holds, read back from the file itself so the answer and
 * the file's `asset.extras.gridContents` are one record. `grid_export` calls `glbAnswer` with the
 * files it wrote; a format that is not a GLB gives nothing.
 */
import { readFileSync } from 'fs'
import { readGlbContents, type GlbContents } from '@ongrid/floorplan/geometry'
import { english, said } from '@ongrid/floorplan/messages'
import { objectSchema, listSchema, STRING, NUMBER } from './toolkit'

/** One GLB's contents, with the path it was written to. */
export interface GlbHeld extends GlbContents {
  readonly written: string
}

const POINT = { type: 'array', items: { type: 'number' } } as const

/** The output schema's entry for `contents`: a list, one record per GLB written. */
export const GLB_CONTENTS_SCHEMA = {
  ...listSchema(
    objectSchema({
      written: STRING,
      bytes: { ...NUMBER, description: "The file's length, a count of bytes." },
      units: STRING,
      upAxis: { ...STRING, description: 'The axis that points up in the file: Y.' },
      north: { type: ['object', 'null'] },
      origin: objectSchema({ x: NUMBER, y: NUMBER }, ['x', 'y']),
      bounds: {
        description: "How far the model reaches, in metres in the file's axes (x east, y up, z the plan's -y); null for a file with no mesh.",
        anyOf: [
          { type: 'null' },
          objectSchema(
            {
              min: { ...POINT, description: 'The lowest point on each axis, in metres.' },
              max: { ...POINT, description: 'The highest point on each axis, in metres.' },
              size: POINT,
            },
            ['min', 'max', 'size']
          ),
        ],
      },
      nodes: {
        description: 'The parts the file holds: how many in all, and how many of each kind (wall, room, door, window, stair, column, item and so on).',
        ...objectSchema({ total: NUMBER, byKind: { type: 'object', description: 'Parts by kind, a count each.', additionalProperties: { type: 'number' } } }, ['total', 'byKind']),
      },
      materials: listSchema(STRING),
      leftOut: objectSchema({ count: NUMBER, byKind: { type: 'object', description: 'Parts the file leaves out by kind, a count each.', additionalProperties: { type: 'number' } } }, ['count', 'byKind']),
    })
  ),
  description: 'One record for each GLB written (empty for another format): what the file holds, the same as its asset.extras.gridContents, so its binary need not be opened.',
}

const point = (p: readonly number[]): string => `(${p.join(', ')})`

/** The line the answer's text says of a GLB's contents. */
export function glbContentsLine(held: GlbContents): string {
  const bounds = held.bounds
  const zero = [0, 0, 0] as const
  return english(
    said('drawing.export.glbContents', {
      bytes: held.bytes,
      nodes: held.nodes.total,
      kinds: Object.entries(held.nodes.byKind).map(([kind, count]) => `${count} ${kind}`).join(', '),
      materials: held.materials.length,
      min: point(bounds?.min ?? zero),
      max: point(bounds?.max ?? zero),
      size: point(bounds?.size ?? zero),
    })
  )
}

/** The contents of every GLB written, in order; empty when the files are not GLBs or carry none. */
export function glbAnswer(files: readonly { readonly written: string; readonly relative: string }[]): readonly GlbHeld[] {
  return files.flatMap((file) => {
    if (!file.written.endsWith('.glb')) return []
    let held: GlbContents | null
    try {
      held = readGlbContents(readFileSync(file.written))
    } catch {
      return []
    }
    return held === null ? [] : [{ written: file.relative, ...held }]
  })
}

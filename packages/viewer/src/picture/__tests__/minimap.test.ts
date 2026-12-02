import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { limit } from '@ongrid/floorplan/geometry'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { fileHeight, pictureToSvg } from '../planSvg'
import { LIGHT_LOOK, LOOK_NAMES, USE_FILLS } from '../look'
import { MINIMAP_LOOKS, isMinimapLook, minimapFrame, minimapPicture } from '../minimap'

/**
 * VEW-109: a floor as a map for a program: `minimap` (rooms by use, solid walls, no text, a
 * transparent background) and `bare` (black walls on white, nothing else), at a set number of
 * pixels per metre, with rooms left out drawn as solid wall and their doors as wall.
 */
const written = compileRoomsText([
  'walls outside 0.3 inside 0.1 height 2.7',
  'room hall "Hall" corridor 2 x 4 at 0,0',
  'room living "Living room" living 5 x 4 east of hall',
  'room vault "Secret Room" storage 2 x 4 east of living',
  'door d-living between hall and living, centred, 0.9 wide, opens into living',
  'door d-vault between living and vault, centred, 0.8 wide, opens into vault',
  'door front in hall south, centred, 0.9 wide, opens in',
  'window w-living in living south, centred, 1.8 wide, sill 0.6, height 1.5',
  'window w-vault in vault east, centred, 0.6 wide, sill 1.2, height 0.6',
].join('\n'))

function home(): FloorPlan {
  expect(written.problems).toEqual([])
  return parseFloorPlan(written.plan)
}

const tags = (svg: string, part: string): string[] => [...svg.matchAll(/<[a-z]+ [^>]*>/g)].map(([tag]) => tag).filter((tag) => tag.includes(`data-part="${part}"`))
const attr = (tag: string, name: string): string | undefined => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1]

describe('the minimap look (VEW-109)', () => {
  it('is a look of its own, kept out of the drawing looks', () => {
    expect(isMinimapLook('minimap')).toBe(true)
    expect(isMinimapLook('bare')).toBe(true)
    expect(isMinimapLook('working')).toBe(false)
    expect(LOOK_NAMES).not.toContain('minimap')
  })

  it('draws no text at all: no names, areas, title or caption band', () => {
    const picture = minimapPicture(home(), { look: 'minimap' })
    const svg = pictureToSvg(picture)
    expect(svg).not.toContain('<text')
    expect(svg).not.toContain('Secret Room')
    expect(svg).not.toContain('Living room')
    expect(fileHeight(picture)).toBe(picture.height)
  })

  it('fills each room by its use, on a transparent background', () => {
    const svg = pictureToSvg(minimapPicture(home(), { look: 'minimap' }))
    const rooms = tags(svg, 'room')
    expect(rooms.map((tag) => attr(tag, 'fill'))).toEqual([USE_FILLS.corridor, USE_FILLS.living, USE_FILLS.storage])
    expect(tags(svg, 'paper')).toEqual([])
    expect(new Set(tags(svg, 'wall').map((tag) => attr(tag, 'fill')))).toEqual(new Set([LIGHT_LOOK.wallExterior]))
  })

  it('is drawn at exactly the pixels per metre asked, the floor and its margin framed', () => {
    const margin = limit('minimapMargin')
    const picture = minimapPicture(home(), { look: 'minimap', pxPerMetre: 10 })
    const frame = minimapFrame(home(), { pxPerMetre: 10 })
    expect(picture.width).toBe(frame.width)
    expect(picture.height).toBe(frame.height)
    expect(picture.width / picture.view.width).toBeCloseTo(10, 9)
    expect(picture.height / picture.view.height).toBeCloseTo(10, 9)
    // The hall's outside wall (0.3 thick, outside the room) has its face the margin in from the picture's left edge.
    expect(picture.view.x).toBeCloseTo(-0.3 - margin, 6)
    expect(picture.width).toBe(Math.ceil((frame.frame.width) * 10 - 1e-9))
    expect(minimapPicture(home(), { look: 'minimap' }).pxPerMetre).toBe(limit('minimapPxPerMetre'))
  })

  it('refuses no pixels per metre', () => {
    expect(() => minimapPicture(home(), { look: 'minimap', pxPerMetre: 0 })).toThrow(RangeError)
  })

  it('draws a window as wall and a doorway open in the floor colour', () => {
    const svg = pictureToSvg(minimapPicture(home(), { look: 'minimap' }))
    // Three doors, no window: each doorway filled in the floor colour.
    const doorways = tags(svg, 'doorway')
    expect(doorways).toHaveLength(3)
    expect(new Set(doorways.map((tag) => attr(tag, 'fill')))).toEqual(new Set([LIGHT_LOOK.room]))
  })

  it('draws a room left out as solid wall, its door and window as wall, and says which', () => {
    const plain = minimapPicture(home(), { look: 'minimap' })
    const secret = minimapPicture(home(), { look: 'minimap', leaveOut: ['vault', 'not-here'] })
    expect(secret.leftOut).toEqual(['vault'])
    expect([...secret.hiddenOpenings].sort()).toEqual(['d-vault', 'w-vault'])
    const svg = pictureToSvg(secret)
    expect(tags(svg, 'left-out').map((tag) => attr(tag, 'fill'))).toEqual([LIGHT_LOOK.wallExterior])
    expect(tags(svg, 'room')).toHaveLength(2)
    expect(tags(svg, 'doorway')).toHaveLength(2)
    expect(svg).not.toContain('storage')
    // The frame is the same: the map does not shrink round the secret.
    expect(secret.width).toBe(plain.width)
    expect(secret.rooms).toBe(2)
  })

  it('draws a bare map as black walls on white, with no room fill and crisp edges', () => {
    const picture = minimapPicture(home(), { look: 'bare', leaveOut: ['vault'] })
    const svg = pictureToSvg(picture)
    expect(svg).not.toContain('<text')
    expect(tags(svg, 'room')).toEqual([])
    expect(tags(svg, 'doorway')).toEqual([])
    expect(attr(tags(svg, 'paper')[0]!, 'fill')).toBe('#ffffff')
    expect(new Set([...tags(svg, 'wall'), ...tags(svg, 'left-out')].map((tag) => attr(tag, 'fill')))).toEqual(new Set(['#000000']))
    expect(attr(tags(svg, 'bare')[0]!, 'shape-rendering')).toBe('crispEdges')
    expect(MINIMAP_LOOKS.bare.colors.paper).toBe('#ffffff')
    expect(picture.plain).toEqual({ transparent: false })
  })
})

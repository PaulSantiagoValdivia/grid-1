/**
 * VEW-113: an interior elevation drawn: the face, its band, its window, the items against it, its
 * chains and its title.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { pictureToSvg } from '../planSvg'
import { interiorElevationPicture } from '../interiorElevation'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.2, height: 2.7 })

const kitchen = parseFloorPlan({
  walls: [wall('s', [0, 0], [4, 0]), wall('e', [4, 0], [4, 3]), wall('n', [4, 3], [0, 3]), wall('w', [0, 3], [0, 0])],
  rooms: [{ id: 'kitchen', name: 'Kitchen', boundary: ['s', 'e', 'n', 'w'], height: 2.5, finishes: { walls: 'White paint', bands: [{ finish: 'Tile', wall: 'e', from: 0.9, height: 0.6 }] } }],
  openings: [{ id: 'w1', wall: 'e', type: 'window', offset: 1, width: 1.2, height: 1.1, sill: 1.0 }],
  items: [{ id: 'run', kind: 'kitchen-run', at: [3.6, 0.8], size: [1.2, 0.6], height: 0.9, turn: 90 }],
})

describe('an interior elevation picture', () => {
  beforeAll(async () => {
    await loadLanguage('es')
  })

  it('draws the face, its band, its window, the run and the chains, under its title', () => {
    const picture = interiorElevationPicture(kitchen, 'kitchen', 'east', { look: 'technical' })
    const svg = pictureToSvg(picture)
    expect(svg).toContain('data-part="interior-face"')
    expect(svg).toContain('data-part="interior-band" data-finish="Tile"')
    expect(svg).toMatch(/data-part="interior-opening" data-id="w1" data-type="window"/)
    expect(svg).toMatch(/data-part="interior-item" data-id="run"/)
    expect(svg).toContain('data-part="interior-outline"')
    expect(svg.match(/data-part="section-chain"/g)?.length).toBe(4)
    expect(picture.title).toBe('Kitchen, east wall: interior elevation')
    expect(svg).toContain('Kitchen, east wall: interior elevation')
  })

  it('leaves the chains off when asked, and writes its title in the language asked', () => {
    const picture = interiorElevationPicture(kitchen, 'kitchen', 'east', { dimensions: false, language: 'es' })
    expect(pictureToSvg(picture)).not.toContain('data-part="section-chain"')
    expect(picture.title).toBe('Kitchen, pared este: alzado interior')
  })

  it('throws for a face the room does not have', () => {
    expect(() => interiorElevationPicture(kitchen, 'kitchen', 'north-east')).toThrow('no-face')
  })
})

/**
 * VEW-93: the presentation look of an exterior still: a sky, a tinted roof, walls in their type's
 * material, and a soft shadow on the ground from the still's light; every other still as before.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { cameraRecord, finishTint } from '@ongrid/floorplan/geometry'
import { LIGHT_COLORS_3D, PRESENTATION_COLORS_3D, planStill, stillScene } from '..'

const flat = JSON.parse(readFileSync(resolve(__dirname, '../../../../cli/fixtures/two-bed-flat.json'), 'utf8')) as FloorPlan

/** The flat with its first wall of a brick type. */
function bricked(): FloorPlan {
  const first = flat.walls[0]!.id
  return {
    ...flat,
    types: { walls: [{ id: 'brick', name: 'Brick wall', material: 'Brick' }] },
    walls: flat.walls.map((wall) => (wall.id === first ? { ...wall, wallType: 'brick' } : wall))
  } as FloorPlan
}

const hexOf = (object: THREE.Object3D): string | null => {
  const material = (object as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
  return material?.color ? `#${material.color.getHexString()}` : null
}

function colours(scene: THREE.Scene): Set<string> {
  const out = new Set<string>()
  scene.traverse((object) => {
    const hex = hexOf(object)
    if (hex !== null) out.add(hex)
  })
  return out
}

/** The average colour of a row of pixels. */
function row(image: { width: number; data: Uint8ClampedArray }, y: number): [number, number, number] {
  const sum = [0, 0, 0]
  for (let x = 0; x < image.width; x++) for (let c = 0; c < 3; c++) sum[c]! += image.data[(y * image.width + x) * 4 + c]!
  return sum.map((v) => v / image.width) as [number, number, number]
}

describe('VEW-93: a presentation still', () => {
  it('draws a sky over the building where a working still draws the page', () => {
    // A low eye, 10° down, so the top of the picture is above the horizon.
    const camera = cameraRecord(flat, { target: { room: null, point: [4, 1.2, 3] }, bearing: 160, tilt: 10, distance: 25, focalLength: 28, cut: null })
    const shown = planStill(flat, { look: 'presentation', width: 120, height: 80, supersample: 1, camera })
    const working = planStill(flat, { width: 120, height: 80, supersample: 1, camera })
    const [r, , b] = row(shown, 0)
    expect(b).toBeGreaterThan(r + 20)
    const [wr, , wb] = row(working, 0)
    expect(wr).toBeGreaterThanOrEqual(wb)
  })

  it('tints the roof, and the walls in the tone their type\'s material names', () => {
    const plan = bricked()
    const brick = new THREE.Color(finishTint('Brick')!).getHexString()
    const shown = stillScene(plan, { colors: PRESENTATION_COLORS_3D, width: 120, height: 80, roof: true })
    const working = stillScene(plan, { colors: LIGHT_COLORS_3D, width: 120, height: 80, roof: true })
    try {
      expect(colours(shown.scene)).toContain(`#${new THREE.Color(PRESENTATION_COLORS_3D.roof!).getHexString()}`)
      expect(colours(shown.scene)).toContain(`#${brick}`)
      expect(colours(working.scene)).not.toContain(`#${brick}`)
    } finally {
      shown.close()
      working.close()
    }
  })

  it('lays a soft shadow on the ground, in nine faint layers, only when asked', () => {
    const shown = stillScene(flat, { colors: PRESENTATION_COLORS_3D, width: 120, height: 80, groundShadow: true })
    const working = stillScene(flat, { colors: LIGHT_COLORS_3D, width: 120, height: 80 })
    try {
      const layers = shown.scene.getObjectByName('shadow')
      expect(layers?.children.length).toBe(9)
      expect(working.scene.getObjectByName('shadow')).toBeUndefined()
    } finally {
      shown.close()
      working.close()
    }
  })

  it('darkens the ground away from the light', () => {
    // From above, so the ground round the building is in the picture on every side.
    const above = { look: 'presentation' as const, width: 160, height: 160, supersample: 1, roof: true }
    const shown = planStill(flat, above)
    const unshaded = planStill(flat, { ...above, look: { ...PRESENTATION_COLORS_3D } })
    let darker = 0
    for (let i = 0; i < shown.data.length; i += 4) if (shown.data[i]! + 12 < unshaded.data[i]!) darker++
    expect(darker).toBeGreaterThan(50)
  })
})

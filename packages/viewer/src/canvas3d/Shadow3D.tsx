import { useEffect, useMemo } from 'react'
import { tolerance } from '@ongrid/floorplan/geometry'
import type { BuildingGround } from './building'
import { GROUND_FILL, groundGeometry } from './Ground3D'

/**
 * VEW-93: the soft shadow a presentation still lays on the ground. The core casts it
 * (`softGroundShadow`): a few shadows from the light turned a little each way, which are drawn here
 * faintly over each other, so where they all fall the shadow is darkest and its edge fades. Each
 * lies on the ground (on a slope, tilted with it) just over the paving, and hides nothing.
 */
export const SHADOW_LOOK = {
  color: '#26303a',
  /** How dark one layer is: nine laid over each other make about a third. */
  opacity: 0.047
} as const

/** Nothing is picked on a shadow. */
const NO_RAYCAST = (): void => {}

export function Shadow3D({ ground, layers }: { ground: BuildingGround; layers: readonly BuildingGround['pieces'][] }): JSX.Element {
  const geometries = useMemo(() => {
    // Over the paving, which stands `siteLift` on the ground: as far over it again, clear of the ground's own sheet.
    const lift = 2 * tolerance('siteLift') - GROUND_FILL.y
    return layers.map((pieces) => groundGeometry({ ...ground, pieces }).translate(0, lift, 0))
  }, [ground, layers])
  useEffect(() => () => geometries.forEach((g) => g.dispose()), [geometries])
  return (
    <group name="shadow">
      {geometries.map((geometry, i) => (
        <mesh key={i} geometry={geometry} raycast={NO_RAYCAST}>
          <meshBasicMaterial color={SHADOW_LOOK.color} transparent opacity={SHADOW_LOOK.opacity} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

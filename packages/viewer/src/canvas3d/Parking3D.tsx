import { useEffect, useMemo } from 'react'
import type { SceneBay, SceneRamp } from '@ongrid/floorplan/geometry'
import { shellGeometries } from './Shell3D'

/**
 * VEW-101: the ramps that rise from a storey and its parking bays, as the core makes them solid
 * (`parkingSolids.ts`): a ramp its sloping slab, each piece raised onto its plane, and a bay the
 * ring of its painted lines on the floor. The 3D view works out nothing of its own. Heights are
 * local to the storey's group, whose y is its floor level.
 */
export function Parking3D({ ramps, bays, rampColor, bayColor, castShadow = false, glow = 0 }: {
  ramps: readonly SceneRamp[]
  bays: readonly SceneBay[]
  rampColor: string
  bayColor: string
  castShadow?: boolean
  glow?: number
}): JSX.Element {
  const rampGeometries = useMemo(() => ramps.map((ramp) => ({ id: ramp.id, geometries: shellGeometries(ramp.solid) })), [ramps])
  const bayGeometries = useMemo(() => bays.map((bay) => ({ id: bay.id, geometries: shellGeometries(bay.solid) })), [bays])
  useEffect(() => () => rampGeometries.forEach((r) => r.geometries.forEach((g) => g.dispose())), [rampGeometries])
  useEffect(() => () => bayGeometries.forEach((b) => b.geometries.forEach((g) => g.dispose())), [bayGeometries])
  return (
    <group name="parking">
      {rampGeometries.map(({ id, geometries }) => (
        <group key={`ramp:${id}`} name={`ramp:${id}`}>
          {geometries.map((geometry, i) => (
            <mesh key={i} geometry={geometry} castShadow={castShadow} receiveShadow>
              <meshStandardMaterial color={rampColor} emissive={rampColor} emissiveIntensity={glow} roughness={1} />
            </mesh>
          ))}
        </group>
      ))}
      {bayGeometries.map(({ id, geometries }) => (
        <group key={`bay:${id}`} name={`bay:${id}`}>
          {geometries.map((geometry, i) => (
            <mesh key={i} geometry={geometry} receiveShadow>
              <meshStandardMaterial color={bayColor} emissive={bayColor} emissiveIntensity={glow} roughness={1} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

import type { OrthographicCamera, Vector3 } from 'three'
import { car, kerb } from '@/lib/street/simulation'

// Align the inset with the street so turning the Myvi cannot hide the waiting lane.
export function frameRearView(
  camera: OrthographicCamera,
  player: Vector3,
  waiting: Vector3,
  aspect: number,
  nearKerb = kerb,
  dimensions: { length: number; width: number } = car
) {
  const reach = Math.hypot(dimensions.length, dimensions.width) / 2 + 0.45
  const x = (player.x + waiting.x) / 2
  const nearZ = Math.min(player.z, waiting.z) - reach
  const farZ = Math.max(nearKerb + 0.55, player.z + reach, waiting.z + reach)
  const z = (farZ + nearZ) / 2
  const halfHeight = Math.max((farZ - nearZ) / 2 + 0.8, (Math.abs(player.x - waiting.x) / 2 + reach) / aspect)
  camera.top = halfHeight
  camera.bottom = -halfHeight
  camera.right = halfHeight * aspect
  camera.left = -camera.right
  camera.position.set(x, 18, z + 6)
  camera.lookAt(x, 0.65, z)
  camera.updateProjectionMatrix()
}

import { expect, it } from 'vitest'
import { OrthographicCamera, Vector3 } from 'three'
import { car, kerb, start } from '@/lib/street/simulation'
import { frameRearView } from './rear-view'

it('keeps the Myvi, waiting car and adjacent kerb inside the inset throughout turn-in', () => {
  const mirror = new OrthographicCamera(-1, 1, 1, -1, 0.1, 65)
  const waiting = new Vector3(-start().waitingX, 0, -0.3)
  for (const aspect of [0.8, 1.4, 2.2]) {
    for (const [x, z, heading] of [
      [-5.3, -0.3, 0],
      [-3, 0.5, -0.55],
      [0, 1.6, -0.22]
    ]) {
      const player = new Vector3(x, 0, z)
      frameRearView(mirror, player, waiting, aspect)
      mirror.updateMatrixWorld()
      const points = [new Vector3(x, 0, kerb)]
      for (const [centre, angle] of [
        [player, heading],
        [waiting, 0]
      ] as const)
        for (const dx of [-car.length / 2, car.length / 2])
          for (const dz of [-car.width / 2, car.width / 2])
            for (const y of [0, car.height]) {
              const corner = new Vector3(dx, y, dz).applyAxisAngle(new Vector3(0, 1, 0), angle).add(centre)
              points.push(corner)
            }
      for (const point of points) {
        point.project(mirror)
        expect(Math.abs(point.x)).toBeLessThan(1)
        expect(Math.abs(point.y)).toBeLessThan(1)
        expect(Math.abs(point.z)).toBeLessThan(1)
      }
    }
  }
})

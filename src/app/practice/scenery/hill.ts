import * as T from 'three'
import { courses, hill } from '@/lib/street/courses'
import { heightAt } from '@/lib/street/hill'
import type { Look } from './look'
import { surface } from './surfaces'

// The hill start lane in the training-range look: a ramp between kerbs, a painted STOP line mid-slope,
// a FINISH line on the top, striped poles at both, and the yard sign. World x is the road's -x.
export function buildHill(scene: T.Scene, look: Look, anisotropy = 1): T.Mesh[] {
  const { bounds } = courses['range-hill']
  const signs: T.Mesh[] = []
  const yellow = 0xf2c230
  const white = 0xf4f2ec
  const steel = 0x8a9295

  // A flat sheet over road x0..x1 and z0..z1, bent to follow heightAt and lifted a little.
  function deck(x0: number, x1: number, z0: number, z1: number, lift: number, material: T.Material) {
    const segments = Math.max(1, Math.ceil((x1 - x0) / 0.5))
    const geometry = new T.PlaneGeometry(x1 - x0, z1 - z0, segments, 1).rotateX(-Math.PI / 2)
    geometry.translate(-(x0 + x1) / 2, 0, (z0 + z1) / 2)
    const position = geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) position.setY(i, heightAt(-position.getX(i)) + lift)
    geometry.computeVertexNormals()
    const mesh = new T.Mesh(geometry, material)
    mesh.receiveShadow = true
    scene.add(mesh)
    return mesh
  }
  const plain = (color: number, roughness = 0.9) => new T.MeshStandardMaterial({ color, roughness })

  // The ground rises with the lane, so the yard reads as one hill.
  deck(-70, 70, -40, 40, -0.06, plain(0x889376, 1))
  const asphalt =
    look === 'real' ? surface('asphalt', 60, 8, 4.2, anisotropy, 0xe4e0d8, 1.1, Math.PI / 2) : plain(0x4a4e50, 1)
  deck(bounds.minX - 6, bounds.maxX + 6, bounds.minZ - 0.5, bounds.maxZ + 0.5, 0, asphalt)
  // Kerbs on both sides, striped like the training range.
  const stripes = [plain(yellow), plain(0x1d1f20)]
  for (const z of [bounds.minZ - 0.25, bounds.maxZ + 0.25])
    for (let x = bounds.minX - 6; x < bounds.maxX + 6; x += 1)
      deck(x, x + 1, z - 0.25, z + 0.25, 0.12, stripes[Math.abs(Math.round(x)) % 2])
  // Lane edge lines, then the STOP and FINISH lines across the lane.
  for (const z of [bounds.minZ + 0.15, bounds.maxZ - 0.15])
    deck(bounds.minX, bounds.maxX, z - 0.05, z + 0.05, 0.015, plain(white))
  deck(hill.stopX - 0.15, hill.stopX + 0.15, bounds.minZ + 0.1, bounds.maxZ - 0.1, 0.02, plain(white, 0.6))
  deck(hill.finishX - 0.15, hill.finishX + 0.15, bounds.minZ + 0.1, bounds.maxZ - 0.1, 0.02, plain(yellow, 0.6))
  for (const [x, word] of [
    [hill.stopX - 1.1, 'STOP'],
    [hill.finishX - 1.1, 'FINISH']
  ] as const) {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 96
    const ctx = canvas.getContext('2d')
    if (!ctx) continue
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 72px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(word, 128, 50)
    const texture = new T.CanvasTexture(canvas)
    texture.colorSpace = T.SRGBColorSpace
    const material = new T.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.6 })
    // Read from the driver's seat: the word's top points up the hill.
    const mesh = deck(x - 0.6, x + 0.6, -1.3, 1.3, 0.02, material)
    const uv = mesh.geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getY(i), uv.getX(i))
  }

  // Striped poles at both ends of each line.
  const pole = new T.CylinderGeometry(0.06, 0.06, 0.15, 12)
  for (const x of [hill.stopX, hill.finishX])
    for (const z of [bounds.minZ - 0.65, bounds.maxZ + 0.65])
      for (let band = 0; band < 8; band++) {
        const mesh = new T.Mesh(pole, stripes[band % 2])
        mesh.position.set(-x, heightAt(x) + (band + 0.5) * 0.15, z)
        mesh.castShadow = true
        scene.add(mesh)
      }

  // The yard sign beside the top of the slope.
  const signX = -(hill.finishX + 3),
    signY = heightAt(hill.finishX) + 2.4,
    signZ = bounds.minZ - 4
  for (const offset of [-1.45, 1.45]) {
    const post = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, signY, 10), plain(steel))
    post.position.set(signX + offset, signY / 2, signZ - 0.08)
    scene.add(post)
  }
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 192
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#1f4d3f'
    ctx.fillRect(0, 0, 768, 192)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2
    ctx.strokeRect(10, 10, 748, 172)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 54px sans-serif'
    ctx.fillText('Litar Latihan Memandu', 384, 92)
    ctx.font = '32px sans-serif'
    ctx.fillText('Mendaki Bukit  •  Hill Start', 384, 148)
    const texture = new T.CanvasTexture(canvas)
    texture.colorSpace = T.SRGBColorSpace
    texture.anisotropy = anisotropy
    const sign = new T.Mesh(new T.PlaneGeometry(4, 1), new T.MeshStandardMaterial({ map: texture, roughness: 0.8 }))
    sign.position.set(signX, signY, signZ)
    scene.add(sign)
    signs.push(sign)
  }
  return signs
}

import * as T from 'three'
import type { Look } from './look'
import { surface } from './surfaces'
import { courses } from '@/lib/street/courses'

function grainAsphalt() {
  const grain = new Uint8Array(128 * 128 * 4)
  let seed = 37
  for (let i = 0; i < grain.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const value = 61 + (seed >>> 27)
    grain.set([value, value + 3, value + 4, 255], i)
  }
  const asphalt = new T.DataTexture(grain, 128, 128)
  asphalt.colorSpace = T.SRGBColorSpace
  asphalt.wrapS = asphalt.wrapT = T.RepeatWrapping
  asphalt.repeat.set(90, 20)
  asphalt.generateMipmaps = true
  asphalt.minFilter = T.LinearMipmapLinearFilter
  asphalt.magFilter = T.LinearFilter
  asphalt.needsUpdate = true
  return new T.MeshStandardMaterial({ map: asphalt, roughness: 1 })
}

// The yard around the parallel box, or with turn set, the straight two-kerb road of the three-point turn.
export function buildRange(scene: T.Scene, look: Look, anisotropy = 1, turn = false): T.Mesh[] {
  const signs: T.Mesh[] = []
  const box = new T.BoxGeometry(1, 1, 1)
  const cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 12)
  const cone = new T.ConeGeometry(0.5, 1, 12)
  const stripe = new T.CylinderGeometry(0.085, 0.12, 0.1, 12, 1, true)
  const foliage = new T.IcosahedronGeometry(1, 1)
  const staticMaterial = new T.MeshStandardMaterial({ roughness: 0.88 })
  const transform = new T.Object3D()
  type Batch = { matrix: T.Matrix4; color: T.Color }[]
  const batches = new Map<T.Material, Map<T.BufferGeometry, Batch>>()
  function part(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    colour: number,
    geometry: T.BufferGeometry = box,
    angle = 0,
    material: T.Material = staticMaterial
  ) {
    transform.position.set(x, y, z)
    transform.scale.set(w, h, d)
    transform.rotation.set(0, angle, 0)
    transform.updateMatrix()
    const byGeometry = batches.get(material) ?? new Map<T.BufferGeometry, Batch>()
    const batch = byGeometry.get(geometry) ?? []
    batch.push({ matrix: transform.matrix.clone(), color: new T.Color(colour) })
    byGeometry.set(geometry, batch)
    batches.set(material, byGeometry)
  }

  const asphalt =
    look === 'real' ? surface('asphalt', 150, 34, 4.2, anisotropy, 0xe4e0d8, 1.1, Math.PI / 2) : grainAsphalt()
  const yard = new T.Mesh(new T.PlaneGeometry(150, 34), asphalt)
  yard.rotation.x = -Math.PI / 2
  yard.position.z = -4
  yard.receiveShadow = true
  scene.add(yard)
  part(0, -0.18, 0, 240, 0.15, 220, 0x889376)

  const yellow = 0xf2c230
  const white = 0xf4f2ec
  const steel = 0x8a9295
  function paint(x: number, z: number, w: number, d: number, colour: number) {
    part(x, 0.018, z, w, 0.012, d, colour)
  }
  // The outer edges of the four strips define the full painted footprint.
  function outline(x: number, z: number, w: number, d: number, line: number, colour: number) {
    for (const side of [-1, 1]) {
      paint(x, z + (side * (d - line)) / 2, w, line, colour)
      paint(x + (side * (w - line)) / 2, z, line, d - 2 * line, colour)
    }
  }
  // Striped kerbs on both edges, white edge lines, a dashed centre line and striped poles at the road edges.
  function turningRoad() {
    const { minZ, maxZ } = courses['range-three-point'].bounds
    for (const kerb of [maxZ + 0.08, minZ - 0.08])
      for (let x = -54; x <= 54; x++) part(x, 0.04, kerb, 0.977, 0.08, 0.16, x % 2 ? 0x1d1f20 : yellow)
    for (const edge of [maxZ - 0.25, minZ + 0.25]) paint(0, edge, 72, 0.1, white)
    for (let start = -34; start < 34; start += 3.5) {
      const dash = Math.min(1.7, 34 - start)
      paint(start + dash / 2, (minZ + maxZ) / 2, dash, 0.1, white)
    }
    for (const z of [maxZ + 0.45, minZ - 0.45])
      for (let x = -12; x <= 12; x += 6)
        for (let band = 0; band < 8; band++)
          part(x, (band + 0.5) * 0.15, z, 0.07, 0.15, 0.07, band % 2 ? yellow : 0x111111, cylinder)
  }
  if (turn) turningRoad()
  else parallelBox()
  function parallelBox() {
    outline(0, 1.695, 6.3, 2.07, 0.12, yellow)
    const length = 3.895
    const depth = 1.735
    for (const centre of [-5.25, 5.25]) {
      outline(centre, 1.8, length, depth, 0.1, white)
      for (let i = -2; i <= 2; i++) {
        part(centre + i * 0.55, 0.017, 1.8, 1.72, 0.01, 0.055, 0x848987, box, -Math.PI / 3)
      }
      for (const dx of [-1, 1]) {
        for (const dz of [-1, 1]) {
          const x = centre + dx * (length / 2 - 0.04)
          const z = 1.8 + dz * (depth / 2 - 0.04)
          part(x, 0.02, z, 0.08, 0.04, 0.08, 0x111111, cylinder)
          for (let band = 0; band < 8; band++) {
            part(x, (band + 0.5) * 0.15, z, 0.07, 0.15, 0.07, band % 2 ? yellow : 0x111111, cylinder)
          }
        }
      }
    }
    for (let x = -54; x <= 54; x++) part(x, 0.04, 2.88, 0.977, 0.08, 0.16, x % 2 ? 0x1d1f20 : yellow)
    paint(0, -4.2, 72, 0.1, white)
    for (let start = -34; start < 34; start += 3.5) {
      const dash = Math.min(1.7, 34 - start)
      paint(start + dash / 2, -2.2, dash, 0.1, white)
    }
    for (const x of [-36, 36]) part(x, 0.022, -0.7, 0.12, 0.012, 7, yellow)
    outline(14, 6.4, 6.3, 2.07, 0.12, yellow)
    for (let x = -33; x <= 33; x += 3) paint(x, 5, 1.4, 0.1, white)
  }

  function trafficCone(x: number, z: number) {
    part(x, 0.025, z, 0.4, 0.05, 0.4, 0x242728)
    part(x, 0.3, z, 0.34, 0.5, 0.34, 0xe8622a, cone)
    part(x, 0.25, z, 1.015, 1, 1.015, white, stripe)
  }
  for (const x of [-37.2, 37.2]) {
    for (let i = 0; i < 5; i++) trafficCone(x, -4 + i * 1.65)
  }
  for (const [x, z] of [
    [-18, 6],
    [-12, 7.4],
    [-6, 6],
    [10, 7.8],
    [18, 7.8],
    [-21, -6.8],
    [12, -7.2],
    [17, -8]
  ]) {
    trafficCone(x, z)
  }

  const wire = new T.MeshStandardMaterial({
    color: 0x9aa3a6,
    transparent: true,
    opacity: 0.35,
    side: T.DoubleSide,
    depthWrite: false
  })
  const tile = document.createElement('canvas')
  tile.width = tile.height = 64
  const wireCtx = tile.getContext('2d')
  if (wireCtx) {
    wireCtx.strokeStyle = '#ffffff'
    wireCtx.lineWidth = 3
    wireCtx.beginPath()
    wireCtx.moveTo(0, 0)
    wireCtx.lineTo(64, 64)
    wireCtx.moveTo(64, 0)
    wireCtx.lineTo(0, 64)
    wireCtx.stroke()
    wire.map = new T.CanvasTexture(tile)
    wire.map.wrapS = wire.map.wrapT = T.RepeatWrapping
    wire.map.anisotropy = anisotropy
    wire.opacity = 0.85
    wire.alphaTest = 0.02
  }
  function fence(x: number, z: number, span: number, angle: number) {
    const panel = new T.PlaneGeometry(span, 2)
    const uv = panel.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * span) / 0.24, (uv.getY(i) * 2) / 0.3)
    const mesh = new T.Mesh(panel, wire)
    mesh.position.set(x, 1, z)
    mesh.rotation.y = angle
    scene.add(mesh)
    part(x, 2, z, span, 0.055, 0.055, steel, box, angle)
  }
  for (const z of [-12, 10]) {
    fence(0, z, 120, 0)
    for (let x = -60; x <= 60; x += 3) part(x, 1, z, 0.08, 2, 0.08, steel, cylinder)
  }
  for (const x of [-60, 60]) {
    fence(x, -1, 22, Math.PI / 2)
    for (let z = -9; z < 10; z += 3) part(x, 1, z, 0.08, 2, 0.08, steel, cylinder)
  }

  const trim = 0x2f6f6a
  part(-14, 1.25, -8.5, 3, 2.5, 2.4, 0xe9e4d6)
  part(-14, 0.15, -8.5, 3.02, 0.3, 2.42, trim)
  part(-14, 2.55, -8.5, 3.5, 0.15, 2.95, 0x3b4a52)
  part(-14.55, 1.52, -7.28, 1.42, 0.96, 0.08, trim)
  part(-14.55, 1.52, -7.23, 1.29, 0.82, 0.035, 0x92b6ba)
  part(-14.55, 1.52, -7.2, 0.045, 0.82, 0.035, trim)
  part(-13.28, 1.04, -7.27, 0.88, 2.08, 0.1, trim)
  part(-13.57, 0.98, -7.2, 0.055, 0.15, 0.045, steel)
  part(-11.1, 2.32, -8.5, 2.9, 0.12, 2.3, 0x3b4a52)
  for (const z of [-9.48, -7.52]) part(-9.8, 1.14, z, 0.08, 2.28, 0.08, trim)
  for (const x of [-11.85, -10.35]) part(x, 0.23, -8.65, 0.11, 0.46, 0.48, trim)
  part(-11.1, 0.48, -8.65, 1.85, 0.09, 0.48, 0x98724d)
  part(-11.1, 0.69, -8.87, 1.85, 0.35, 0.07, 0x98724d)

  function yardSign(x: number, y: number, z: number) {
    for (const offset of [-1.45, 1.45]) part(x + offset, y / 2, z - 0.08, 0.09, y, 0.09, steel, cylinder)
    part(x, y, z, 4, 1, 0.08, 0x1f4d3f)
    const canvas = document.createElement('canvas')
    canvas.width = 768
    canvas.height = 192
    const ctx = canvas.getContext('2d')
    if (!ctx) return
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
    ctx.fillText('Kawasan Latihan  •  Training Yard', 384, 148)
    const texture = new T.CanvasTexture(canvas)
    texture.colorSpace = T.SRGBColorSpace
    texture.anisotropy = anisotropy
    const sign = new T.Mesh(new T.PlaneGeometry(4, 1), new T.MeshStandardMaterial({ map: texture, roughness: 0.8 }))
    sign.position.set(x, y, z + 0.045)
    scene.add(sign)
    signs.push(sign)
  }
  yardSign(6, 2.4, -9.5)

  for (const [x, z] of [
    [-26, -8],
    [24, -8.5],
    [-30, 7],
    [32, 6.5]
  ]) {
    part(x, 1.3, z, 0.24, 2.6, 0.24, 0x745c49, cylinder)
    for (let i = 0; i < 5; i++) {
      part(
        x + 0.8 * Math.cos(i * 2),
        2.7 + (i % 2) * 0.4,
        z + 0.65 * Math.sin(i * 2),
        1.25,
        0.95,
        1.1,
        i % 2 ? 0x71875d : 0x596f50,
        foliage,
        i
      )
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * 2 * Math.PI) / 16
    part(105 * Math.cos(a), -5, 76 * Math.sin(a), 28 + (i % 3) * 4, 10 + (i % 4) * 2, 24, 0x789887, foliage, a)
  }

  for (const [material, byGeometry] of batches) {
    for (const [geometry, items] of byGeometry) {
      const mesh = new T.InstancedMesh(geometry, material, items.length)
      items.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, color)
      })
      mesh.castShadow = mesh.receiveShadow = true
      scene.add(mesh)
    }
  }
  return signs
}

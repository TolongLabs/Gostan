import * as T from 'three'
import { courses, type CourseId } from '@/lib/street/courses'
import { roadMarkings } from '@/lib/street/markings'
import type { Look } from './scenery/look'
import { surface } from './scenery/surfaces'
import { buildShophouseRow, type ShopUnit } from './scenery/shophouses'
import { buildRange } from './scenery/range'
import { buildHill } from './scenery/hill'

export function buildDistrict(scene: T.Scene, id: CourseId, look: Look = 'classic', anisotropy = 1) {
  // The driving-school yard has its own scenery around the parallel street's geometry.
  if (id === 'training-range') return buildRange(scene, look, anisotropy)
  if (id === 'range-three-point') return buildRange(scene, look, anisotropy, true)
  if (id === 'range-hill') return buildHill(scene, look, anisotropy)
  const real = look === 'real'
  const { bounds } = courses[id]
  const market = id === 'reverse-bay'
  const backShift = bounds.minZ + 4.2,
    frontShift = bounds.maxZ - 2.8
  const signs: T.Mesh[] = []
  function shopSign(x: number, title: string, subtitle: string, z = -5.46, y = 2.14, width = 3.2, ink = '#254a44') {
    const surface = document.createElement('canvas')
    surface.width = 512
    surface.height = 112
    const ctx = surface.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, 512, 112)
    ctx.strokeStyle = '#e9cf95'
    ctx.lineWidth = 4
    ctx.strokeRect(6, 6, 500, 100)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#f8e6b2'
    ctx.font = 'bold 39px Georgia'
    ctx.fillText(title, 256, 55)
    ctx.font = '21px sans-serif'
    ctx.fillText(subtitle, 256, 87)
    const tex = new T.CanvasTexture(surface)
    tex.colorSpace = T.SRGBColorSpace
    const sign = new T.Mesh(
      new T.PlaneGeometry(width, width * 0.235),
      new T.MeshStandardMaterial({ map: tex, roughness: 0.8 })
    )
    sign.position.set(x, y, z)
    scene.add(sign)
    signs.push(sign)
  }
  const box = new T.BoxGeometry(1, 1, 1)
  const foliage = new T.IcosahedronGeometry(1, 1)
  const archShape = new T.Shape()
  archShape.moveTo(-0.5, 0)
  archShape.lineTo(-0.41, 0)
  archShape.bezierCurveTo(-0.4, 0.98, 0.4, 0.98, 0.41, 0)
  archShape.lineTo(0.5, 0)
  archShape.lineTo(0.5, 1)
  archShape.lineTo(-0.5, 1)
  archShape.closePath()
  const arch = new T.ExtrudeGeometry(archShape, { depth: 1, bevelEnabled: false, curveSegments: 12 })
  const roofSection = new T.Shape()
  roofSection.moveTo(-0.55, 0)
  roofSection.lineTo(0, 1)
  roofSection.lineTo(0.55, 0)
  roofSection.closePath()
  const pitchedRoof = new T.ExtrudeGeometry(roofSection, { depth: 1, bevelEnabled: false })
  pitchedRoof.translate(0, 0, -0.5).rotateY(Math.PI / 2)

  const staticMaterial = new T.MeshStandardMaterial({ roughness: 0.88 })
  // Kerb paint: 1 m black and white blocks drawn once on a power-of-two strip with soft edges.
  // Mipmaps and anisotropy let the far kerb fade to grey instead of breaking into stair-steps.
  const stripes = document.createElement('canvas')
  stripes.width = 256
  stripes.height = 16
  const stripeInk = stripes.getContext('2d')
  if (stripeInk) {
    const paint = stripeInk.createLinearGradient(0, 0, 256, 0)
    const white = '#f4f2ec',
      black = '#1d1f20',
      mid = '#888884'
    for (const [at, colour] of [
      [0, mid],
      [3, white],
      [125, white],
      [128, mid],
      [131, black],
      [253, black],
      [256, mid]
    ] as const)
      paint.addColorStop(at / 256, colour)
    stripeInk.fillStyle = paint
    stripeInk.fillRect(0, 0, 256, 16)
  }
  const kerbLength = 109
  const kerbMap = new T.CanvasTexture(stripes)
  kerbMap.colorSpace = T.SRGBColorSpace
  kerbMap.wrapS = T.RepeatWrapping
  kerbMap.repeat.set(kerbLength / 2, 1)
  kerbMap.anisotropy = anisotropy
  kerbMap.minFilter = T.LinearMipmapLinearFilter
  // In the real look the concrete photo's relief stays under the paint.
  const kerb = real
    ? surface('pavement', kerbLength, 0.19, 0.42, anisotropy, 0xffffff, 1)
    : new T.MeshStandardMaterial({ roughness: 0.88 })
  kerb.map?.dispose()
  kerb.map = kerbMap
  const transform = new T.Object3D()
  const batches = new Map<T.Material, Map<T.BufferGeometry, { matrix: T.Matrix4; color: T.Color }[]>>()
  function part(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    geometry: T.BufferGeometry = box,
    angle = 0,
    material: T.Material = staticMaterial
  ) {
    transform.position.set(x, y, z)
    transform.scale.set(w, h, d)
    transform.rotation.set(0, angle, 0)
    transform.updateMatrix()
    const byGeometry = batches.get(material) ?? new Map()
    const batch = byGeometry.get(geometry) ?? []
    batch.push({ matrix: transform.matrix.clone(), color: new T.Color(color) })
    byGeometry.set(geometry, batch)
    batches.set(material, byGeometry)
  }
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
  asphalt.repeat.set(90, 4)
  asphalt.generateMipmaps = true
  asphalt.minFilter = T.LinearMipmapLinearFilter
  asphalt.magFilter = T.LinearFilter
  asphalt.needsUpdate = true
  const roadGeometry = new T.PlaneGeometry(150, bounds.maxZ - bounds.minZ)
  const roadMaterial = real
    ? surface('asphalt', 150, bounds.maxZ - bounds.minZ, 4.2, anisotropy, 0xe4e0d8, 1.1, Math.PI / 2)
    : new T.MeshStandardMaterial({ map: asphalt, roughness: 1 })
  const road = new T.Mesh(roadGeometry, roadMaterial)
  road.rotation.x = -Math.PI / 2
  road.position.z = (bounds.minZ + bounds.maxZ) / 2
  road.receiveShadow = true
  scene.add(road)
  part(0, -0.18, 0, 240, 0.15, 220, 0x889376)
  for (const side of [-1, 1]) {
    const edge = side > 0 ? bounds.maxZ : bounds.minZ
    if (real) {
      // Concrete pavers on the pavement and a sawn concrete kerb, both from CC0 photo textures.
      const pavement = new T.Mesh(box, surface('pavement', 150, 4, 2.4, anisotropy, 0xf4eadb, 2.1))
      pavement.position.set(0, 0.04, edge + side * 2)
      pavement.scale.set(150, 0.18, 4)
      pavement.receiveShadow = true
      scene.add(pavement)
    } else part(0, 0.04, edge + side * 2, 150, 0.18, 4, 0xbdb6a3)
    // One kerb per side. Its road face sits 8 mm proud of the pavement's side face, so the two never z-fight.
    const kerbLine = new T.Mesh(box, kerb)
    kerbLine.position.set(0, 0.12, edge + side * 0.072)
    kerbLine.scale.set(kerbLength, 0.19, 0.16)
    kerbLine.castShadow = kerbLine.receiveShadow = true
    scene.add(kerbLine)
    for (let x = -54; x <= 54; x++) {
      if (x % 2 === 0 && !real) part(x, 0.134, edge + side * 2, 0.016, 0.006, 3.96, 0x9b9588)
    }
  }
  for (const mark of roadMarkings(id)) {
    const dx = mark.x2 - mark.x1,
      dz = mark.z2 - mark.z1
    const tint = mark.kind === 'target' ? 0xffdc72 : mark.kind === 'stall' ? 0xd9d9c6 : 0xc5c2aa
    part(
      -(mark.x1 + mark.x2) / 2,
      0.018,
      (mark.z1 + mark.z2) / 2,
      Math.hypot(dx, dz),
      0.018,
      mark.kind === 'target' ? 0.125 : 0.075,
      tint,
      box,
      Math.atan2(dz, dx)
    )
  }
  for (const x of [-26, -8, 2.6, 12, 26]) {
    part(x, 0.014, bounds.maxZ - 0.16, 0.56, 0.018, 0.28, 0x3e4847)
    for (let i = -2; i <= 2; i++) part(x + i * 0.095, 0.028, bounds.maxZ - 0.16, 0.035, 0.012, 0.23, 0x868d81)
  }
  // Physical street ends read as temporary road works in both directions.
  for (const x of [bounds.minX, bounds.maxX]) {
    const count = Math.ceil((bounds.maxZ - bounds.minZ) / 2)
    for (let i = 0; i < count; i++) {
      const z = bounds.minZ + ((i + 0.5) * (bounds.maxZ - bounds.minZ)) / count
      part(x, 0.28, z, 0.29, 0.49, 1.77, 0xe5d3ab)
      part(x, 0.54, z, 0.26, 0.15, 1.75, 0xad533c)
      part(x, 0.55, z, 0.27, 0.16, 0.53, 0xe8d8b5)
    }
  }
  const pastel = [0xddc69e, 0xb3c5b4, 0xc4afb1, 0xdac695]
  const hex = (colour: number) => '#' + colour.toString(16).padStart(6, '0')
  const names = [
    ['KEDAI KOPI', 'George Town Coffee House'],
    ['KEDAI BASIKAL', 'Bicycle Repair'],
    ['KEDAI ROTI', 'Penang Bakery']
  ]
  // The detailed rows are built around the parallel street's frontage (+z faces the road).
  function shophouseRow(units: ShopUnit[], z: number, turn: number) {
    const row = buildShophouseRow(units, { anisotropy })
    row.group.position.z = z
    row.group.rotation.y = turn
    scene.add(row.group)
    signs.push(...row.signs)
  }
  const backRow: ShopUnit[] = []
  // The repeated five-foot way, shutters and party walls read as a continuous shop row.
  for (let i = -14; i <= 14; i++) {
    const x = i * 3.85,
      paint = pastel[(i + 16) % 4]
    if (market && Math.abs(x) < 19) continue
    if (!market && (i === -4 || i === 7)) continue
    const n = i % 3 === 0 ? names[Math.abs(i / 3) % 3] : null
    if (real && !market) {
      backRow.push({ x, width: 3.85, paint: hex(paint), sign: n ? { title: n[0], subtitle: n[1] } : undefined })
      continue
    }
    if (n) shopSign(x, n[0], n[1], -5.46 + backShift)
    part(x, 1.9, backShift - 8.1, 3.82, 3.8, 3.4, paint)
    part(x, 3.9, backShift - 8.1, 3.87, 1.08, 3.78, 0x984e38, pitchedRoof)
    part(x, 3.88, backShift - 6.19, 3.86, 0.14, 0.17, 0xbd855a)
    part(x, 4.99, backShift - 8.1, 3.87, 0.1, 0.13, 0xb86e4d)
    part(x, 1.48, backShift - 5.6, 3.56, 0.58, 0.17, 0xe9d6b3, arch)
    part(x, 2.22, backShift - 6.3, 3.8, 0.12, 0.23, 0xe9d6b3)
    for (const side of [-1.66, 1.66]) {
      part(x + side, 0.24, backShift - 5.58, 0.4, 0.46, 0.42, 0xb5a88e)
      part(x + side, 1.52, backShift - 5.58, 0.36, 0.14, 0.37, 0xe9d6b3)
      part(x + side, 3.03, backShift - 6.33, 0.15, 1.3, 0.14, 0xf0d8b2)
    }
    for (let rib = -1.76; rib < 1.9; rib += 0.26) {
      part(x + rib, 3.925, backShift - 8.09, 0.045, 1.08, 3.8, 0xb5684b, pitchedRoof)
    }
    for (const offset of [-0.95, 0.95]) {
      part(x + offset, 2.86, backShift - 6.35, 1.1, 1.34, 0.1, 0xe5d7b5)
      part(x + offset, 2.21, backShift - 6.25, 1.22, 0.1, 0.3, 0xc5ae85)
      part(x + offset, 2.9, backShift - 6.37, 0.87, 1.18, 0.1, 0x405b54)
      for (let r = 0; r < 5; r++) part(x + offset, 2.48 + r * 0.19, backShift - 6.29, 0.74, 0.05, 0.09, 0x768b78)
    }
    part(x, 0.78, backShift - 6.35, 2.96, 1.55, 0.13, 0x595849)
    part(x, 1.94, backShift - 5.99, 3.78, 0.14, 1, 0xc9af80)
    for (const offset of [-1.68, 1.68]) part(x + offset, 0.92, backShift - 5.58, 0.22, 1.83, 0.26, paint)
    part(x, 3.62, backShift - 6.3, 3.84, 0.13, 0.27, 0xf2dfb9)
  }
  if (backRow.length) shophouseRow(backRow, backShift, 0)
  const frontRow: ShopUnit[] = []
  // Continue the neighbourhood past the working bay and leave its sightlines clear.
  for (let i = -16; i <= 16; i++) {
    const x = i * 4.5
    if (Math.abs(x) < 21) continue
    if (real && !market) {
      // Turned to face the road; the five-foot way starts at the back of the far pavement.
      frontRow.push({ x: -x, width: 4.5, paint: hex(pastel[Math.abs(i) % 4]) })
      continue
    }
    part(x, 2, frontShift + 8.9, 4.45, 4, 4.3, pastel[Math.abs(i) % 4])
    part(x, 4.02, frontShift + 8.9, 4.5, 0.95, 4.6, 0xa05842, pitchedRoof)
    for (const off of [-1.05, 1.05]) part(x + off, 2.76, frontShift + 6.72, 0.9, 1.12, 0.09, 0x405953)
    part(x, 1.95, frontShift + 6.23, 4.45, 0.18, 1.1, 0xd2ba8c)
    part(x, 0.87, frontShift + 6.66, 3.3, 1.68, 0.14, 0x584e46)
  }
  if (frontRow.length) shophouseRow(frontRow, bounds.maxZ - 1.4, Math.PI)
  for (const x of [-42, -30, -18, -7.8, 6.25, 18, 30, 42]) {
    if (market && Math.abs(x) < 19) continue
    part(x, 0.45, backShift - 4.95, 0.53, 0.63, 0.53, 0xa77351)
    part(x, 1.25, backShift - 4.95, 0.14, 1.9, 0.15, 0x745c49)
    for (let i = 0; i < 5; i++)
      part(
        x + 0.72 * Math.cos(i * 2),
        2.45 + 0.24 * (i % 2),
        backShift - 4.95 + 0.45 * Math.sin(i * 2),
        0.93,
        0.67,
        0.81,
        i % 2 ? 0x71875d : 0x596f50,
        foliage,
        i
      )
  }
  const pole = new T.CylinderGeometry(0.43, 0.5, 1, 8)
  const canopyPanel = new T.BufferGeometry()
  canopyPanel.setAttribute(
    'position',
    new T.Float32BufferAttribute([0, 0.5, 0, 0.35355, -0.5, 0.35355, 0.5, -0.5, 0], 3)
  )
  canopyPanel.computeVertexNormals()
  function parasol(x: number, z: number, colour: number) {
    part(x, 1.18, z, 0.065, 2.16, 0.065, 0x5a5145, pole)
    for (let i = 0; i < 8; i++)
      part(x, 2.3, z, 2.45, 0.56, 2.45, i % 2 ? 0xe2caa1 : colour, canopyPanel, (i * Math.PI) / 4)
    part(x, 0.86, z, 0.98, 0.08, 0.72, 0xb07c50)
    for (const side of [-1, 1]) part(x + side * 0.44, 0.42, z, 0.056, 0.82, 0.43, 0x53605b)
  }
  function bench(x: number, z: number) {
    for (let i = 0; i < 3; i++) part(x, 0.49, z + i * 0.11, 1.58, 0.06, 0.09, 0x926e49)
    for (const off of [-0.65, 0.65]) part(x + off, 0.29, z + 0.12, 0.1, 0.42, 0.34, 0x54615d)
    part(x, 0.78, z + 0.3, 1.56, 0.17, 0.07, 0xa38159)
  }
  function streetLamp(x: number, z: number) {
    part(x, 0.26, z, 0.37, 0.5, 0.37, 0x45534c, pole)
    part(x, 2.21, z, 0.105, 3.9, 0.105, 0x45534c, pole)
    part(x, 4.09, z + 0.2, 0.085, 0.12, 0.48, 0x435252)
    part(x, 3.98, z + 0.39, 0.37, 0.13, 0.27, 0x394f4d)
    part(x, 3.9, z + 0.39, 0.31, 0.045, 0.21, 0xf3dca3)
  }
  // A folded, drooping palm leaflet faces the street from beyond the kerb.
  const frond = new T.BufferGeometry()
  frond.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        0, 0, 0, 0.53, 0.31, -0.13, 0.53, 0.39, 0, 0, 0, 0, 0.53, 0.39, 0, 0.53, 0.31, 0.13, 0.53, 0.31, -0.13, 1,
        -0.24, 0, 0.53, 0.39, 0, 0.53, 0.39, 0, 1, -0.24, 0, 0.53, 0.31, 0.13
      ],
      3
    )
  )
  frond.computeVertexNormals()
  function palm(x: number, z: number, height: number) {
    part(x, height / 2, z, 0.22, height, 0.22, 0x92785c, pole)
    for (let i = 0; i < 9; i++)
      part(x, height, z, 1.5 + (i % 3) * 0.21, 0.88, 1.75, i % 2 ? 0x617d4d : 0x496d4e, frond, i * 2.39)
  }
  for (const x of [-30, -12, 16, 32]) streetLamp(x, bounds.minZ - 0.48)
  for (const x of [-23, 21]) {
    bench(x, bounds.maxZ + 1.08)
    palm(x + 2.6, bounds.maxZ + 2.4, 3.7)
  }
  // Shophouse and market furniture sits on pavement. The aisle stays clear for both colliders.
  if (market) {
    const wallZ = bounds.minZ - 5.7
    const steel = 0x4c6864,
      brick = 0xa86951,
      cream = 0xdec7a0
    part(0, 1.88, wallZ, 34, 3.76, 4.25, brick)
    part(0, 3.8, wallZ, 34.5, 0.24, 4.65, cream)
    for (const x of [-11, 0, 11]) {
      part(x, 4.35, wallZ, 11.2, 1.12, 5.5, 0x8b4c3f, pitchedRoof)
      for (let rib = -5; rib <= 5; rib += 0.55) part(x + rib, 4.37, wallZ, 0.038, 1.13, 5.54, 0xb67857, pitchedRoof)
    }
    for (let x = -15; x <= 15; x += 3) {
      part(x, 1.45, wallZ + 2.16, 2.55, 2.65, 0.1, 0x3e5351)
      part(x, 2.59, wallZ + 2.25, 2.75, 0.62, 0.15, cream, arch)
      part(x - 1.4, 1.62, wallZ + 2.2, 0.25, 3.16, 0.35, cream)
      for (let k = -1; k <= 1; k++) part(x + k * 0.56, 3.36, wallZ + 2.15, 0.32, 0.23, 0.12, 0x6c5948)
    }
    part(0, 4.28, wallZ + 1.87, 7.2, 1.33, 0.42, cream)
    part(0, 4.97, wallZ + 1.87, 7.44, 0.15, 0.55, brick)
    shopSign(0, 'PASAR PAGI', 'MEDAN PASAR  •  GEORGE TOWN', wallZ + 2.12, 4.35, 5.65, '#324f49')
    for (const [index, x] of [-12, -7, 4, 10].entries()) {
      const z = bounds.minZ - 1.72
      const colour = [0x926048, 0x527a74, 0xb07550, 0x71794a][index]
      part(x, 1.96, z, 3.55, 0.14, 1.52, colour)
      for (let stripe = -3; stripe <= 3; stripe++) {
        part(x + stripe * 0.46, 2.04, z, 0.23, 0.055, 1.54, 0xe1c9a1)
        part(x + stripe * 0.46, 1.85, z + 0.74, 0.23, 0.26, 0.065, 0xe1c9a1)
      }
      for (const dx of [-1.55, 1.55]) part(x + dx, 0.99, z + 0.54, 0.07, 1.9, 0.07, steel)
      part(x, 0.48, z, 3.05, 0.77, 0.78, 0x9a6a47)
      part(x, 0.91, z, 3.2, 0.11, 0.9, cream)
      for (let crate = -1; crate <= 1; crate++) {
        part(x + crate * 0.9, 1.0, z, 0.74, 0.16, 0.55, 0x775d43)
        for (let j = 0; j < 6; j++)
          part(
            x + crate * 0.9 + ((j % 3) - 1) * 0.17,
            1.12,
            z + (Math.floor(j / 3) - 0.5) * 0.19,
            0.19,
            0.19,
            0.19,
            [0xc67f3f, 0x8b9a52, 0xb9a65d][(crate + 1 + index) % 3],
            foliage,
            j
          )
      }
    }
    parasol(-16, bounds.minZ - 1.7, 0xb35b47)
    parasol(15, bounds.minZ - 2.1, 0x687b70)
    palm(-19, bounds.minZ - 3, 4.45)
    palm(18.6, bounds.minZ - 3.5, 4.0)
  } else {
    // Two open lanes interrupt the long frontage. Bunting, a kopi terrace and a corner clock give wayfinding cues.
    for (const [i, x] of [-15.4, 26.95].entries()) {
      part(x, 0.11, -10.9, 3.66, 0.08, 9.5, 0x776e5f)
      for (const dx of [-1.69, 1.69]) part(x + dx, 1.21, -11.5, 0.19, 2.36, 8, 0xb49b7f)
      shopSign(x, i ? 'LORONG KEDAI' : 'LORONG KOPI', 'GEORGE TOWN', -9.1, 2.92, 2.95, '#465e5a')
    }
    parasol(9.5, -5.23, 0x9e5646)
    parasol(13, -5.32, 0x557b70)
    for (let row = 0; row < 3; row++) {
      const x = -11.5 + row * 4
      for (let n = 0; n < 7; n++) {
        const y = 2.9 + (0.16 * Math.abs(n - 3)) / 3
        part(x + n * 0.53, y, -5.16, 0.5, 0.022, 0.032, 0x6a6655)
        part(x + n * 0.53, y - 0.11, -5.16, 0.115, 0.24, 0.06, n % 2 ? 0xad4c37 : 0xcc9b51)
      }
    }
    part(-18, 2.7, -13.7, 2.13, 5.4, 2.13, 0xcdb595)
    part(-18, 5.45, -13.7, 2.45, 0.21, 2.45, 0xd9c6a5)
    part(-18, 6.22, -13.7, 1.72, 1.42, 1.66, 0xab7159)
    part(-18, 7.03, -13.7, 1.94, 0.85, 1.93, 0x647c74, pitchedRoof)
    shopSign(-18, '◷', '', -12.82, 6.28, 1.35, '#665c4b')
  }
  // The distant ridge is interrupted by low residential blocks and a slim city tower.
  for (let i = 0; i < 10; i++) {
    const x = (i - 5) * 7.6,
      z = -26 - (i % 3) * 3.4,
      h = 4.2 + ((i * 7) % 5) * 0.83
    part(x, h / 2, z, 4.4, h, 3.9, i % 2 ? 0xb1aa98 : 0x9ca9a3)
    for (let floor = 1; floor < h - 1; floor += 1.15) part(x, floor, z + 1.98, 4.1, 0.2, 0.12, 0x758b87)
  }
  part(31, 9.8, -45, 3.1, 19.6, 3.0, 0xa6b2ad, pole)
  part(31, 19.9, -45, 3.48, 0.65, 3.38, 0x829598, pole)
  part(31, 20.6, -45, 0.32, 1.9, 0.32, 0x838d86, pole)
  // Distant tree-covered ridges frame the street in Follow view.
  for (let i = 0; i < 16; i++) {
    const a = (i * 2 * Math.PI) / 16
    part(66 * Math.cos(a), -5, 60 * Math.sin(a), 28 + (i % 3) * 4, 10 + (i % 4) * 2, 24, 0x789887, foliage, a)
  }
  for (const [material, byGeometry] of batches)
    for (const [geometry, items] of byGeometry) {
      const mesh = new T.InstancedMesh(geometry, material, items.length)
      items.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, color)
      })
      mesh.castShadow = mesh.receiveShadow = true
      scene.add(mesh)
    }
  return signs
}

import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { finishes } from '@/lib/street/vehicle-appearance'
import { courses, vehicles, type VehicleId, type CourseId } from '@/lib/street/courses'
import type { Look } from './scenery/look'

// Part colours that name a finish in the real look: lamps, rubber and bright metal.
const headlamps = new Set([0xffe3b1, 0xffe6ba, 0xffe8be])
const taillamps = new Set([0xb94e43, 0x893b3b, 0xac453f, 0xab463c, 0xc85545])
const brightwork = new Set([
  0x6b7576, 0xb5bdbc, 0xacb2ad, 0xa3adb0, 0xb4c2c4, 0xc2c7c2, 0xb4bdb6, 0xadbbba, 0xbbc5bf, 0xd2cbb6, 0xd3cbb2, 0xddcfaf
])

export function addVehicles(scene: T.Scene, id: CourseId, model: VehicleId, look: Look = 'classic') {
  const real = look === 'real'
  // The real look uses clearcoat paint and glossy tinted glass that mirror the sky's environment map.
  const paint = real
    ? new T.MeshPhysicalMaterial({ roughness: 0.45, metalness: 0.12, clearcoat: 0.8, clearcoatRoughness: 0.08 })
    : new T.MeshStandardMaterial({ roughness: 0.31, metalness: 0.27 })
  const glazing = real
    ? new T.MeshPhysicalMaterial({
        color: 0x9fb4bb,
        roughness: 0.04,
        metalness: 0.2,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
        envMapIntensity: 1.8
      })
    : new T.MeshStandardMaterial({ roughness: 0.18, metalness: 0.45, envMapIntensity: 2.5 })
  const trim = real
    ? new T.MeshStandardMaterial({ roughness: 0.48, metalness: 0.1 })
    : new T.MeshStandardMaterial({ roughness: 0.62, metalness: 0.08 })
  const rubber = new T.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.93, metalness: 0 })
  const chrome = new T.MeshStandardMaterial({ roughness: 0.22, metalness: 1, envMapIntensity: 1.4 })
  const headlamp = new T.MeshStandardMaterial({
    roughness: 0.1,
    metalness: 0.2,
    emissive: 0xfff1d6,
    emissiveIntensity: 0.55
  })
  const taillamp = new T.MeshPhysicalMaterial({
    roughness: 0.12,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    emissive: 0xc8281e,
    emissiveIntensity: 0.4
  })
  const reflector = new T.MeshPhysicalMaterial({ color: 0x9e2a22, roughness: 0.2, clearcoat: 1 })
  // A soft dark footprint under each car seats it on the road.
  const footprint = (() => {
    if (!real || typeof document === 'undefined') return null
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const shade = ctx.createRadialGradient(64, 64, 8, 64, 64, 64)
    shade.addColorStop(0, 'rgba(0,0,0,0.55)')
    shade.addColorStop(0.6, 'rgba(0,0,0,0.35)')
    shade.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, 128, 128)
    const map = new T.CanvasTexture(canvas)
    return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  })()
  const brakeStrip = new T.MeshStandardMaterial({ color: 0xff5a40, emissive: 0xff3020, emissiveIntensity: 1.1 })
  // A Malaysian plate: white characters on black, set on the rear bumper.
  const plate = (() => {
    if (!real || typeof document === 'undefined') return null
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 64
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#111214'
    ctx.fillRect(0, 0, 256, 64)
    ctx.strokeStyle = '#3a3c3f'
    ctx.lineWidth = 4
    ctx.strokeRect(2, 2, 252, 60)
    ctx.fillStyle = '#f4f4f0'
    ctx.font = 'bold 40px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('PKR 3127', 128, 34)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    return new T.MeshStandardMaterial({ map, roughness: 0.35 })
  })()
  function finish(c: number, color: number) {
    if (c === color) return paint
    if (c === 0x2d4857 || c === 0x2c434a || c === 0x253940 || c === 0x263840 || c === 0x26383a) return glazing
    if (!real) return trim
    if (headlamps.has(c)) return headlamp
    if (c === 0xff6a50) return brakeStrip
    if (c === 0x9e2a22) return reflector
    if (taillamps.has(c)) return taillamp
    if (brightwork.has(c)) return chrome
    if (c === 0x2b3031) return rubber
    return trim
  }
  const shell = new RoundedBoxGeometry(1, 1, 1, 1, 0.14)
  const wheel = new T.CylinderGeometry(0.5, 0.5, 1, 16).rotateX(Math.PI / 2)
  // Cross-sections trace the bonnet, windscreen and tapered hatch in metres.
  function hull(stations: number[][]) {
    const vertices: number[] = []
    const indices: number[] = []
    for (const [x, bottom, top, sill, crown] of stations) {
      vertices.push(x, bottom, -sill, x, bottom, sill, x, top, crown, x, top, -crown)
    }
    for (let i = 0; i < stations.length - 1; i++) {
      for (let side = 0; side < 4; side++) {
        const a = 4 * i + side,
          b = 4 * i + ((side + 1) % 4)
        indices.push(a, b, a + 4, b, b + 4, a + 4)
      }
    }
    const end = 4 * (stations.length - 1)
    indices.push(0, 2, 1, 0, 3, 2, end, end + 1, end + 2, end, end + 2, end + 3)
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    // The clockwise cross-section faces inward on the left-handed road map.
    geometry.setIndex(indices.reverse())
    geometry.computeVertexNormals()
    return geometry
  }
  const lowerHull = hull([
    [-1.946, 0.29, 0.74, 0.72, 0.77],
    [-1.69, 0.26, 0.88, 0.84, 0.846],
    [-0.69, 0.24, 0.91, 0.862, 0.865],
    [0.58, 0.24, 0.84, 0.863, 0.847],
    [1.56, 0.25, 0.71, 0.843, 0.825],
    [1.946, 0.31, 0.6, 0.73, 0.713]
  ])
  const cabin = hull([
    [-1.72, 0.81, 0.87, 0.78, 0.77],
    [-1.44, 0.83, 1.26, 0.82, 0.686],
    [-1.2, 0.84, 1.34, 0.818, 0.67],
    [0.24, 0.84, 1.34, 0.824, 0.67],
    [0.54, 0.82, 1.23, 0.82, 0.687],
    [1.1, 0.745, 0.774, 0.78, 0.746]
  ])
  const sedanBody =
    model === 'sedan'
      ? hull([
          [-2.095, 0.34, 0.66, 0.69, 0.74],
          [-1.86, 0.26, 0.79, 0.815, 0.825],
          [-1.41, 0.24, 0.86, 0.854, 0.866],
          [-0.77, 0.23, 0.875, 0.869, 0.873],
          [0.65, 0.23, 0.83, 0.87, 0.857],
          [1.49, 0.25, 0.74, 0.85, 0.827],
          [2.095, 0.32, 0.6, 0.69, 0.73]
        ])
      : lowerHull
  const sedanGlass =
    model === 'sedan'
      ? hull([
          [-1.43, 0.825, 0.845, 0.779, 0.774],
          [-0.85, 0.85, 1.26, 0.81, 0.667],
          [-0.53, 0.86, 1.37, 0.808, 0.644],
          [0.31, 0.84, 1.36, 0.803, 0.65],
          [0.54, 0.835, 1.27, 0.8, 0.67],
          [1.12, 0.77, 0.792, 0.756, 0.745]
        ])
      : cabin
  const mpvBody =
    model === 'mpv'
      ? hull([
          [-2.2, 0.32, 0.87, 0.76, 0.79],
          [-1.89, 0.25, 0.99, 0.844, 0.851],
          [-0.8, 0.24, 1.0, 0.867, 0.864],
          [0.76, 0.24, 0.92, 0.865, 0.859],
          [1.68, 0.27, 0.76, 0.83, 0.825],
          [2.2, 0.33, 0.65, 0.73, 0.745]
        ])
      : lowerHull
  const mpvGlass =
    model === 'mpv'
      ? hull([
          [-2.04, 0.88, 1.06, 0.79, 0.74],
          [-1.87, 0.92, 1.55, 0.81, 0.7],
          [-1.5, 0.95, 1.59, 0.821, 0.716],
          [0.45, 0.89, 1.59, 0.82, 0.704],
          [0.78, 0.86, 1.48, 0.805, 0.66],
          [1.48, 0.77, 0.81, 0.764, 0.752]
        ])
      : cabin
  function buildVehicle(color: number, model: VehicleId = 'myvi') {
    const group = new T.Group()
    // Keep each vehicle independently movable, with one draw call per geometry and finish.
    const batches = new Map<T.BufferGeometry, Map<T.Material, { part: T.Object3D; color: T.Color }[]>>()
    function body(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      c: number,
      geo: T.BufferGeometry = shell
    ) {
      const material = real ? finish(c, color) : c === color ? paint : c === 0x2d4857 || c === 0x2c434a ? glazing : trim
      const byMaterial = batches.get(geo) ?? new Map<T.Material, { part: T.Object3D; color: T.Color }[]>()
      const instances = byMaterial.get(material) ?? []
      const part = new T.Object3D()
      part.position.set(x, y, z)
      part.scale.set(w, h, d)
      instances.push({ part, color: new T.Color(c) })
      byMaterial.set(material, instances)
      batches.set(geo, byMaterial)
      return part
    }
    const profile = vehicles[model]
    if (model === 'mpv') {
      body(0, 0, 0, 1, 1, 1, color, mpvBody)
      body(0, 0, 0, 1, 1, 1, 0x2d4857, mpvGlass)
      body(-0.52, 1.591, 0, 2.14, 0.055, 1.4, color)
      body(-1.89, 1.54, 0, 0.3, 0.085, 1.44, color)
      body(-2.11, 0.76, 0, 0.12, 0.29, 1.44, color)
      body(-2.18, 0.46, 0, 0.066, 0.16, 1.44, 0x323d3f)
      if (!real) body(-2.203, 0.62, 0, 0.032, 0.11, 0.42, 0xddcfaf)
      body(2.15, 0.54, 0, 0.078, 0.24, 1.02, 0x303b3d)
      for (const y of [0.48, 0.56, 0.63]) body(2.19, y, 0, 0.023, 0.017, 0.89, 0xacb2ad)
      for (const side of [-1, 1]) {
        body(-1.02, 1.27, side * 0.765, 0.085, 0.54, 0.055, color)
        body(-0.06, 1.25, side * 0.766, 0.107, 0.58, 0.045, 0x253940)
        body(0.91, 1.18, side * 0.739, 0.075, 0.45, 0.045, color).rotation.z = 0.65
        body(0.76, 1.025, side * 0.85, 0.22, 0.12, 0.098, color)
        body(-0.52, 1.675, side * 0.61, 1.88, 0.05, 0.055, 0x3e4848)
        for (const x of [-1.35, 0.3]) body(x, 1.635, side * 0.61, 0.086, 0.07, 0.065, 0x333e41)
        for (const x of [-0.63, 0.45]) body(x, 0.91, side * 0.865, 0.175, 0.033, 0.033, 0xbbc5bf)
        body(-0.46, 0.74, side * 0.861, 0.83, 0.025, 0.018, 0x535851)
        body(-2.045, 1.04, side * 0.737, 0.135, 0.42, 0.115, 0xb94e43)
        body(1.94, 0.731, side * 0.662, 0.34, 0.086, 0.3, 0xffe3b1)
        body(-0.13, 0.33, side * 0.85, 2.5, 0.065, 0.045, 0x394547)
      }
    } else if (model === 'sedan') {
      // Long boot deck, low sloping C-pillar and separate bonnet distinguish the three-box body.
      body(0, 0, 0, 1, 1, 1, color, sedanBody)
      body(0, 0, 0, 1, 1, 1, 0x2d4857, sedanGlass)
      body(-0.11, 1.367, 0, 0.87, 0.038, 1.29, color)
      body(-1.73, 0.792, 0, 0.66, 0.065, 1.56, color)
      body(-2.03, 0.67, 0, 0.076, 0.09, 1.34, 0x893b3b)
      body(-2.07, 0.44, 0, 0.055, 0.12, 1.35, 0x29383e)
      if (!real) body(-2.086, 0.53, 0, 0.029, 0.12, 0.41, 0xd3cbb2)
      body(2.035, 0.495, 0, 0.073, 0.22, 0.92, 0x29343a)
      for (const y of [0.44, 0.495, 0.55]) body(2.075, y, 0, 0.014, 0.014, 0.77, 0xa3adb0)
      for (const side of [-1, 1]) {
        body(-1.91, 0.728, side * 0.649, 0.27, 0.107, 0.3, 0xac453f)
        body(1.87, 0.642, side * 0.648, 0.35, 0.075, 0.286, 0xffe6ba)
        body(-0.11, 1.096, side * 0.743, 0.068, 0.47, 0.048, 0x263840)
        body(-0.91, 1.095, side * 0.734, 0.11, 0.47, 0.058, color).rotation.z = -0.55
        body(0.79, 1.038, side * 0.737, 0.076, 0.39, 0.047, color).rotation.z = 0.64
        body(0.53, 0.96, side * 0.843, 0.2, 0.11, 0.095, color)
        body(-0.03, 0.829, side * 0.857, 1.9, 0.025, 0.017, 0xb4c2c4)
        for (const x of [-0.67, 0.32]) body(x, 0.773, side * 0.868, 0.145, 0.027, 0.021, 0xc2c7c2)
        body(-0.04, 0.57, side * 0.867, 0.014, 0.33, 0.009, 0x405460)
        body(-0.04, 0.312, side * 0.844, 2.23, 0.042, 0.026, 0x34474e)
      }
    } else {
      body(0, 0, 0, 1, 1, 1, color, lowerHull)
      body(0, 0, 0, 1, 1, 1, 0x2c434a, cabin)
      body(-0.46, 1.337, 0, 1.65, 0.046, 1.34, color)
      body(-1.43, 1.275, 0, 0.22, 0.058, 1.38, color)
      body(-1.8, 0.73, 0, 0.13, 0.23, 1.48, color)
      body(-1.904, 0.48, 0, 0.065, 0.25, 0.78, 0x303b3c)
      if (!real) body(-1.942, 0.52, 0, 0.018, 0.105, 0.43, 0xd2cbb6)
      body(-1.917, 0.34, 0, 0.056, 0.1, 1.35, 0x334040)
      body(1.922, 0.485, 0, 0.054, 0.22, 1.1, 0x273439)
      body(1.945, 0.57, 0, 0.024, 0.05, 0.91, 0xadbbba)
      body(1.941, 0.41, 0, 0.037, 0.105, 0.44, 0x394247)
      if (real) {
        // A darker lower bumper with reflectors, a rear wiper and slatted grille bars.
        body(-1.9, 0.36, 0, 0.11, 0.16, 1.44, 0x1e2022)
        for (const side of [-1, 1]) body(-1.957, 0.4, side * 0.56, 0.01, 0.035, 0.13, 0x9e2a22)
        body(-1.635, 1.01, 0.08, 0.025, 0.018, 0.5, 0x1b1d1f).rotation.z = -0.62
        for (const y of [0.45, 0.5, 0.55]) body(1.95, y, 0, 0.012, 0.012, 0.86, 0x15181a)
      }
      for (const side of [-1, 1]) {
        if (real) {
          body(-1.772, 0.855, side * 0.68, 0.16, 0.28, 0.27, 0x1b1d1f)
          body(1.7, 0.678, side * 0.616, 0.34, 0.08, 0.34, 0x1b1d1f)
          body(1.86, 0.69, side * 0.66, 0.02, 0.045, 0.1, 0xb5bdbc)
          // One rounded lamp cluster per corner: red lens, a brighter inner strip and a clear reverse lens.
          body(-1.78, 0.86, side * 0.68, 0.17, 0.29, 0.25, 0xab463c)
          body(-1.867, 0.9, side * 0.68, 0.012, 0.05, 0.19, 0xff6a50)
          body(-1.867, 0.78, side * 0.68, 0.012, 0.05, 0.13, 0x2c434a)
        } else {
          body(-1.71, 0.91, side * 0.761, 0.3, 0.28, 0.102, 0xab463c)
          body(-1.884, 0.79, side * 0.58, 0.073, 0.125, 0.39, 0xc85545)
        }
        body(1.71, 0.686, side * 0.616, 0.34, 0.09, 0.32, 0xffe8be)
        body(0.4, 1.017, side * 0.831, 0.22, 0.11, 0.12, color)
        body(-0.46, 1.1, side * 0.752, 0.095, 0.4, 0.065, 0x26383a)
        body(-1.22, 1.06, side * 0.745, 0.09, 0.32, 0.09, color)
        for (const x of [-0.74, 0.23]) body(x, 0.813, side * 0.86, 0.15, 0.028, 0.036, 0xb4bdb6)
      }
    }
    for (const side of [-1, 1]) {
      for (const x of [-profile.wheelbase / 2, profile.wheelbase / 2]) {
        body(x, 0.301, side * 0.815, 0.606, 0.606, 0.127, 0x2b3031, wheel)
        body(x, 0.301, side * 0.879, 0.36, 0.36, 0.022, 0x6b7576, wheel)
        body(x, 0.301, side * 0.896, 0.18, 0.18, 0.02, 0xb5bdbc, wheel)
      }
    }
    // Wheels stay on the road; everything else hangs from a chassis that can pitch.
    const chassis = new T.Group()
    group.add(chassis)
    group.userData.chassis = chassis
    for (const [geometry, byMaterial] of batches) {
      for (const [material, parts] of byMaterial) {
        const mesh = new T.InstancedMesh(geometry, material, parts.length)
        parts.forEach(({ part, color }, index) => {
          part.updateMatrix()
          mesh.setMatrixAt(index, part.matrix)
          mesh.setColorAt(index, color)
        })
        mesh.castShadow = mesh.receiveShadow = true
        ;(geometry === wheel ? group : chassis).add(mesh)
      }
    }
    if (plate) {
      const [x, y] = model === 'mpv' ? [-2.222, 0.62] : model === 'sedan' ? [-2.104, 0.53] : [-1.952, 0.52]
      const number = new T.Mesh(new T.PlaneGeometry(0.43, 0.11), plate)
      number.position.set(x, y, 0)
      number.rotation.y = -Math.PI / 2
      chassis.add(number)
    }
    if (footprint) {
      const ground = new T.Mesh(new T.PlaneGeometry(profile.length + 0.5, profile.width + 0.45), footprint)
      ground.rotation.x = -Math.PI / 2
      ground.position.y = 0.012
      ground.renderOrder = -1
      group.add(ground)
    }
    group.scale.y = profile.height / (model === 'mpv' ? 1.7 : model === 'sedan' ? 1.386 : 1.36)
    group.rotation.y = Math.PI
    scene.add(group)
    return group
  }
  // The training range marks its obstacles with painted outlines and poles instead of cars.
  for (const [i, p] of id === 'training-range' ? [] : courses[id].parked.entries()) {
    const car = buildVehicle(i ? 0x5f8881 : 0xb5b0a4)
    car.position.set(-p.x, 0, p.z)
    car.rotation.y = Math.PI + p.heading
  }
  const player = buildVehicle(finishes[model].paint, model)
  const waiting = buildVehicle(0x865849)
  return { player, waiting }
}

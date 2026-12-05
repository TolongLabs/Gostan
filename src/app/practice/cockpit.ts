import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { vehicles, type VehicleId } from '@/lib/street/courses'

// The seated head position the cabin is laid out from, in car-local metres.
function anchor(vehicle: VehicleId) {
  const { length, width, height } = vehicles[vehicle]
  return new T.Vector3(-length * 0.08, height * 0.8, width * 0.22)
}

// The driver's eye: about 1.2 m up in the Myvi, on the right, with the wheel hub 0.6 m ahead.
export function seatEye(vehicle: VehicleId): T.Vector3 {
  return anchor(vehicle)
}

type Point = [number, number]
type Point3 = [number, number, number]

function outline(points: Point[]) {
  const shape = new T.Shape()
  shape.moveTo(...points[0])
  for (const point of points.slice(1)) shape.lineTo(...point)
  shape.closePath()
  return shape
}

function extrude(shape: T.Shape, depth: number) {
  return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 5 })
}

const dialLimit = T.MathUtils.degToRad(125)

function dialMarkings() {
  const marks: T.Shape[] = []
  for (let i = 0; i <= 24; i++) {
    const angle = -dialLimit + (2 * dialLimit * i) / 24
    const radial = new T.Vector2(Math.sin(angle), Math.cos(angle))
    const major = i % 4 === 0
    const inner = major ? 0.034 : 0.039
    const edge = major ? 0.0014 : 0.0008
    const tick: Point[] = []
    for (const [radius, offset] of [
      [inner, -edge],
      [0.044, -edge],
      [0.044, edge],
      [inner, edge]
    ]) {
      tick.push([radial.x * radius + radial.y * offset, radial.y * radius - radial.x * offset])
    }
    marks.push(outline(tick))
  }
  return new T.ShapeGeometry(marks)
}

export function buildCockpit(vehicle: VehicleId) {
  const { length, width, height } = vehicles[vehicle]
  const eye = anchor(vehicle)
  const group = new T.Group()
  // Cabin x and y are offsets from the eye. Its z stays on the car centreline.
  const cabin = new T.Group()
  cabin.position.set(eye.x, eye.y, 0)
  group.add(cabin)
  const side = width / 2 - 0.07
  const roofSide = width / 2 - 0.17
  const roof = height - 0.06 - eye.y
  const header = 0.6 + 0.19 * (height - 1.47)
  const floor = height * 0.17 - eye.y
  const back = -length * 0.28

  // A mild self-light keeps the cabin readable in the car's shade without touching the street's lights.
  const plastic = (color: number, roughness = 0.85, metalness = 0) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, emissive: color, emissiveIntensity: 0.3 })
  const leather = plastic(0x34362f, 0.45)
  const fascia = plastic(0x5b5e57, 0.8)
  const moulding = plastic(0x7a7d74)
  const beige = plastic(0xc9c0ad)
  const liner = plastic(0x7f7b71)
  const trim = plastic(0xc3c8c8, 0.3, 0.55)
  // Placeholder glass until the caller gives each pane its own mirror image.
  const glass = new T.MeshBasicMaterial({ color: 0x5d6f78 })
  const screen = new T.MeshStandardMaterial({ color: 0x232b2b, emissive: 0x10191c, roughness: 0.22 })
  const paper = new T.MeshBasicMaterial({ color: 0xf4f0e5 })
  const ink = new T.MeshBasicMaterial({ color: 0x23261f })
  const needleTint = new T.MeshBasicMaterial({ color: 0xd2552c })
  const cube = new T.BoxGeometry()
  const rounded = new RoundedBoxGeometry(1, 1, 1, 1, 0.14)

  function mesh(parent: T.Group, geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) {
    const part = new T.Mesh(geometry, material)
    part.position.set(x, y, z)
    part.castShadow = part.receiveShadow = false
    parent.add(part)
    return part
  }

  function box(
    parent: T.Group,
    material: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    geometry: T.BufferGeometry = rounded
  ) {
    const part = mesh(parent, geometry, material, x, y, z)
    part.scale.set(w, h, d)
    return part
  }

  function strut(
    parent: T.Group,
    material: T.Material,
    start: Point3,
    end: Point3,
    r0: number,
    r1: number,
    sides = 10
  ) {
    const a = new T.Vector3(...start)
    const b = new T.Vector3(...end)
    const axis = b.clone().sub(a)
    const part = mesh(parent, new T.CylinderGeometry(r1, r0, axis.length(), sides), material, 0, 0, 0)
    part.position.copy(a).lerp(b, 0.5)
    part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize())
    return part
  }

  // On these panels, local +x reads right and local +z faces the occupants.
  function panel(x: number, y: number, z: number, tilt = 0, yaw = 0) {
    const frame = new T.Group()
    frame.position.set(x, y, z)
    frame.rotation.set(tilt, -Math.PI / 2 + yaw, 0, 'YXZ')
    cabin.add(frame)
    return frame
  }

  function crossSection(points: Point[], z: number, span: number, material: T.Material) {
    return mesh(cabin, extrude(outline(points), span), material, 0, 0, z)
  }

  // The cowl, toe board and floor overlap the door skins at both ends.
  crossSection(
    [
      [0.71, -0.355],
      [0.715, -0.319],
      [0.748, -0.291],
      [0.8, -0.272],
      [0.89, -0.271],
      [1.065, -0.295],
      [1.075, -0.325],
      [1.075, -0.57],
      [0.8, -0.57],
      [0.734, -0.465]
    ],
    -side - 0.025,
    2 * side + 0.05,
    fascia
  )
  crossSection(
    [
      [0.81, -0.54],
      [1.075, -0.54],
      [1.075, floor],
      [0.68, floor]
    ],
    -side - 0.025,
    2 * side + 0.05,
    leather
  )
  box(cabin, leather, (back + 1.075) / 2, floor, 0, 1.075 - back, 0.055, 2 * side + 0.08, cube)
  box(cabin, fascia, back, (floor - 0.22) / 2, 0, 0.065, -0.22 - floor, 2 * side + 0.08, cube)

  crossSection(
    [
      [back, roof],
      [header - 0.17, roof],
      [header - 0.04, roof + 0.019],
      [header, roof + 0.036],
      [header, roof + 0.055],
      [back, roof + 0.055]
    ],
    -roofSide - 0.042,
    2 * roofSide + 0.084,
    liner
  )

  function roundedRect(w: number, h: number, r: number, shape: T.Path = new T.Shape()) {
    const x = w / 2,
      y = h / 2
    shape.moveTo(-x + r, -y)
    shape.lineTo(x - r, -y)
    shape.quadraticCurveTo(x, -y, x, -y + r)
    shape.lineTo(x, y - r)
    shape.quadraticCurveTo(x, y, x - r, y)
    shape.lineTo(-x + r, y)
    shape.quadraticCurveTo(-x, y, -x, y - r)
    shape.lineTo(-x, -y + r)
    shape.quadraticCurveTo(-x, -y, -x + r, -y)
    return shape
  }
  function ring(w: number, h: number, r: number, inset: number) {
    const shape = roundedRect(w, h, r) as T.Shape
    shape.holes.push(roundedRect(w - 2 * inset, h - 2 * inset, Math.max(0.004, r - inset), new T.Path()))
    return shape
  }
  const shade = new T.MeshBasicMaterial({ color: 0x0b1012, transparent: true, opacity: 0.38, depthWrite: false })
  const sheen = new T.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.07,
    roughness: 0.15,
    metalness: 0.9,
    depthWrite: false
  })

  // The caller renders each mirror camera into its pane's map at pane.userData.aspect. The glass follows
  // the housing outline inside a thin dark lip, 4 mm back, and its u is flipped as a mirror swaps sides.
  function mirror(x: number, y: number, z: number, w: number, h: number, depth: number, yaw: number) {
    const frame = panel(x, y, z, 0, yaw)
    const r = Math.min(w, h) * 0.3,
      bezel = 0.011
    mesh(frame, extrude(roundedRect(w, h, r) as T.Shape, depth), leather, 0, 0, -depth - 0.002)
    mesh(frame, extrude(ring(w, h, r, bezel), 0.006), leather, 0, 0, -0.002)
    const gw = w - 2 * bezel,
      gh = h - 2 * bezel
    const surface = new T.ShapeGeometry(roundedRect(gw, gh, r - bezel) as T.Shape, 6)
    const position = surface.getAttribute('position'),
      uv = surface.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 - position.getX(i) / gw, 0.5 + position.getY(i) / gh)
    const pane = mesh(frame, surface, glass, 0, 0, 0)
    pane.userData.aspect = gw / gh
    // A darker edge band and a faint sheen read as glass rather than a flat picture.
    mesh(frame, new T.ShapeGeometry(ring(gw, gh, r - bezel, 0.012), 6), shade, 0, 0, 0.001)
    mesh(frame, surface, sheen, 0, 0, 0.0015)
    return { position: frame.getWorldPosition(new T.Vector3()), pane }
  }

  function door(sign: number) {
    const sill = sign * side
    const rail = sign * roofSide
    const skin = sign * (side + 0.015)
    box(cabin, beige, (back + 1.045) / 2, (floor - 0.225) / 2, skin, 1.045 - back, -0.225 - floor, 0.075, cube)
    box(cabin, moulding, (back + 1.045) / 2, -0.239, sill, 1.045 - back, 0.039, 0.08)
    box(cabin, beige, 0.09, -0.458, sign * (side - 0.019), 1.12, 0.31, 0.06)
    box(cabin, fascia, -0.015, -0.432, sign * (side - 0.056), 0.57, 0.064, 0.105)
    box(cabin, leather, 0.341, -0.337, sign * (side - 0.048), 0.162, 0.065, 0.025)
    box(cabin, trim, 0.345, -0.329, sign * (side - 0.062), 0.109, 0.016, 0.014).rotation.z = 0.09
    strut(cabin, liner, [1.035, -0.282, sign * (side - 0.028)], [header - 0.008, roof + 0.032, rail], 0.049, 0.037)
    strut(cabin, moulding, [-0.48, -0.23, sill], [-0.43, roof + 0.021, rail], 0.062, 0.05)
    box(cabin, liner, (back + header) / 2, roof + 0.009, rail, header - back, 0.056, 0.092)
    // Sail-mounted at the A-pillar base, slightly larger than life so the glass reads on a small screen.
    // The nearside one sits a little further back, clear of the left A-pillar from the leaning-in eye.
    const reach = sign < 0 ? 0.9 : 1.05
    // The stalk meets the housing ahead of the glass, so it never crosses the driver's view of it.
    strut(cabin, leather, [reach + 0.08, -0.25, skin], [reach + 0.06, -0.2, sign * (side + 0.12)], 0.037, 0.021)
    // Each glass is angled toward the driver; the far nearside one turns the most.
    return mirror(reach, -0.14, sign * (width / 2 + 0.17), 0.3, 0.19, 0.1, sign < 0 ? 0.45 : -0.3)
  }

  const left = door(-1)
  const right = door(1)
  // Top centre, slightly toward the driver and clear of the docked coach, on a stalk from the header.
  strut(cabin, leather, [header - 0.01, roof + 0.03, 0.2], [0.63, roof - 0.085, 0.2], 0.017, 0.012)
  const rear = mirror(0.62, roof - 0.12, 0.2, 0.26, 0.085, 0.037, 0.15)

  function vent(frame: T.Group, x: number, y: number, w: number, h: number) {
    box(frame, leather, x, y, 0, w, h, 0.016)
    for (const offset of [-0.22, 0.22]) box(frame, trim, x, y + offset * h, 0.009, w * 0.88, 0.004, 0.006)
  }

  const stack = panel(0.694, -0.375, 0, -0.2)
  box(stack, moulding, 0, 0, -0.037, 0.27, 0.188, 0.082)
  box(stack, trim, 0, -0.02, 0.009, 0.209, 0.116, 0.012)
  box(stack, screen, 0, -0.02, 0.016, 0.2, 0.106, 0.01)
  vent(stack, -0.057, 0.061, 0.102, 0.029)
  vent(stack, 0.057, 0.061, 0.102, 0.029)
  const passenger = panel(0.71, -0.35, -side / 2)
  vent(passenger, -side / 2 + 0.132, 0.012, 0.128, 0.045)
  box(passenger, trim, 0.066, 0.015, 0, side - 0.35, 0.007, 0.008)
  box(cabin, leather, 0.72, -0.401, -side / 2, 0.02, 0.007, side - 0.2)
  box(cabin, beige, 0.07, floor + 0.095, 0, 1.07, 0.2, 0.237)
  const consoleTop = floor + 0.195
  box(cabin, trim, 0.288, consoleTop, 0, 0.181, 0.015, 0.13)
  box(cabin, leather, 0.288, consoleTop + 0.01, 0, 0.154, 0.014, 0.102)
  strut(cabin, trim, [0.31, consoleTop, 0], [0.28, consoleTop + 0.12, 0], 0.018, 0.012)
  box(cabin, leather, 0.28, consoleTop + 0.127, 0, 0.067, 0.054, 0.051)
  strut(cabin, leather, [-0.12, consoleTop, 0.057], [0.048, consoleTop + 0.063, 0.057], 0.026, 0.021)

  // The cluster's lower edge sits just above the top of the rim, as seen from the eye.
  const cluster = panel(0.8, -0.185, eye.z, T.MathUtils.degToRad(-15))
  function arch(shape: T.Shape, w: number, h: number) {
    shape.lineTo(-w, 0.013)
    shape.quadraticCurveTo(-w, h, -0.081, h)
    shape.quadraticCurveTo(0, h + 0.01, 0.081, h)
    shape.quadraticCurveTo(w, h, w, 0.013)
  }
  const pod = new T.Shape()
  pod.moveTo(-0.157, -0.085)
  arch(pod, 0.157, 0.066)
  pod.lineTo(0.157, -0.085)
  pod.closePath()
  mesh(cluster, extrude(pod, 0.113), leather, 0, 0, -0.127)
  const hood = new T.Shape()
  hood.moveTo(-0.162, -0.081)
  arch(hood, 0.162, 0.074)
  hood.lineTo(0.162, -0.081)
  hood.lineTo(0.152, -0.081)
  hood.lineTo(0.152, 0.013)
  hood.quadraticCurveTo(0.152, 0.064, 0.081, 0.064)
  hood.quadraticCurveTo(0, 0.074, -0.081, 0.064)
  hood.quadraticCurveTo(-0.152, 0.064, -0.152, 0.013)
  hood.lineTo(-0.152, -0.081)
  hood.closePath()
  mesh(cluster, extrude(hood, 0.135), fascia, 0, 0, -0.116)

  const dialFace = new T.CircleGeometry(0.049, 40)
  const dialRing = new T.RingGeometry(0.0485, 0.052, 40)
  const boss = new T.CircleGeometry(0.005, 12)
  const ticks = dialMarkings()
  const pointer = new T.ShapeGeometry(
    outline([
      [-0.002, -0.008],
      [-0.0026, 0.006],
      [0, 0.04],
      [0.0026, 0.006],
      [0.002, -0.008]
    ])
  )
  function dial(x: number) {
    mesh(cluster, dialFace, paper, x, 0, 0)
    mesh(cluster, dialRing, trim, x, 0, 0.0005)
    mesh(cluster, ticks, ink, x, 0, 0.001)
    const needle = mesh(cluster, pointer, needleTint, x, 0, 0.002)
    mesh(cluster, boss, trim, x, 0, 0.003)
    return needle
  }
  const speed = dial(0.073)
  const revs = dial(-0.073)
  box(cluster, screen, 0, 0.003, 0, 0.033, 0.046, 0.008)
  // The middle and lower-left segments are shared by r, n and d.
  box(cluster, paper, 0, 0.003, 0.005, 0.015, 0.0026, 0.002)
  box(cluster, paper, -0.008, -0.004, 0.005, 0.0026, 0.012, 0.002)
  const lowerRight = box(cluster, paper, 0.008, -0.004, 0.005, 0.0026, 0.012, 0.002)
  const upperRight = box(cluster, paper, 0.008, 0.011, 0.005, 0.0026, 0.012, 0.002)
  const bottom = box(cluster, paper, 0, -0.011, 0.005, 0.015, 0.0026, 0.002)

  // Hub 0.6 m ahead of and 0.37 m below the eye. The column rakes forward and down into the dash, so the
  // wheel face leans back 23 degrees from vertical and points at the driver's chest.
  const column = panel(0.6, -0.37, eye.z, T.MathUtils.degToRad(-23))
  strut(column, leather, [0, 0, -0.076], [0, 0, -0.014], 0.041, 0.033)
  strut(column, fascia, [0, 0, -0.06], [0, 0, -0.3], 0.042, 0.05)
  strut(column, leather, [0.026, 0, -0.069], [0.155, 0.035, -0.079], 0.009, 0.014)
  const steeringWheel = new T.Group()
  column.add(steeringWheel)
  // A 0.37 m rim on a 0.03 m tube.
  mesh(steeringWheel, new T.TorusGeometry(0.17, 0.015, 12, 56), leather, 0, 0, 0)
  const spoke = outline([
    [0.042, 0.023],
    [0.161, 0.022],
    [0.166, 0.005],
    [0.142, -0.015],
    [0.063, -0.04],
    [0.04, -0.026]
  ])
  const spokeGeometry = extrude(spoke, 0.018)
  for (const sign of [-1, 1]) {
    mesh(steeringWheel, spokeGeometry, trim, 0, 0, -0.009).scale.x = sign
    box(steeringWheel, trim, sign * 0.111, -0.007, 0.01, 0.078, 0.005, 0.004).rotation.z = sign * 0.19
  }
  mesh(
    steeringWheel,
    extrude(
      outline([
        [-0.038, -0.034],
        [0.038, -0.034],
        [0.017, -0.168],
        [-0.017, -0.168]
      ]),
      0.018
    ),
    trim,
    0,
    0,
    -0.01
  )
  const hub = new T.Shape()
  hub.moveTo(-0.048, 0.043)
  hub.quadraticCurveTo(-0.076, 0.043, -0.071, 0.014)
  hub.quadraticCurveTo(-0.064, -0.054, -0.028, -0.057)
  hub.quadraticCurveTo(0, -0.063, 0.028, -0.057)
  hub.quadraticCurveTo(0.064, -0.054, 0.071, 0.014)
  hub.quadraticCurveTo(0.076, 0.043, 0.048, 0.043)
  hub.closePath()
  const cushion = new T.ExtrudeGeometry(hub, {
    depth: 0.026,
    bevelSize: 0.005,
    bevelThickness: 0.006,
    bevelSegments: 2,
    curveSegments: 5
  })
  mesh(steeringWheel, cushion, fascia, 0, 0, -0.006)
  mesh(steeringWheel, cushion, leather, 0, 0.001, 0.017).scale.set(0.92, 0.9, 0.65)
  mesh(steeringWheel, new T.TorusGeometry(0.168, 0.018, 10, 4, 0.058), trim, 0, 0, 0).rotation.z = Math.PI / 2 - 0.029

  function update(wheel: number, speedKmh: number) {
    steeringWheel.rotation.z = -wheel
    const magnitude = Math.min(Math.abs(speedKmh), 60) / 60
    speed.rotation.z = dialLimit * (1 - 2 * magnitude)
    revs.rotation.z = dialLimit * (0.76 - 1.12 * magnitude)
    lowerRight.visible = speedKmh >= 0
    upperRight.visible = bottom.visible = speedKmh > 0
  }
  update(0, 0)
  return {
    group,
    mirrors: { left: left.position, rear: rear.position, right: right.position },
    panes: { left: left.pane, rear: rear.pane, right: right.pane },
    update
  }
}

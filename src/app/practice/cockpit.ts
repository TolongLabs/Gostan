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

function mould(shape: T.Shape, depth: number, radius: number) {
  return new T.ExtrudeGeometry(shape, {
    depth,
    bevelSize: radius,
    bevelThickness: radius,
    bevelSegments: 3,
    curveSegments: 12
  })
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
  const liner = plastic(0x7f7b71)
  const trim = plastic(0xc3c8c8, 0.3, 0.55)
  const charcoal = plastic(0x2f3230)
  const lowerDash = plastic(0xb9b3a6)
  charcoal.side = lowerDash.side = trim.side = T.DoubleSide
  const upholstery = plastic(0x373b3c, 0.45)
  const recess = plastic(0x171c1d)
  const carpet = plastic(0x373936, 0.98)
  // Placeholder glass until the caller gives each pane its own mirror image.
  const glass = new T.MeshBasicMaterial({ color: 0x5d6f78 })
  const screen = plastic(0x23343c, 0.16, 0.18)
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

  // Sweep the dash between the door skins. Each transverse row shares vertices with its
  // neighbours so the brow blends into the passenger shelf and catches a continuous highlight.
  const span = side + 0.035
  const sweep = (z: number) => 0.038 * (1 - (z / span) ** 2)
  function dashSurface(material: T.Material, profile: (z: number) => T.Path) {
    const vertices: number[] = []
    const indices: number[] = []
    for (let i = 0; i <= 96; i++) {
      const z = span * (i / 48 - 1)
      const row = profile(z).getPoints(8)
      for (let j = 0; j < row.length; j++) {
        vertices.push(row[j].x + sweep(z), row[j].y, z)
        if (i === 0 || j === 0) continue
        const d = i * row.length + j
        const a = d - row.length - 1
        indices.push(a, d - 1, d, a, d, a + 1)
      }
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    mesh(cabin, geometry, material, 0, 0, 0)
  }
  dashSurface(charcoal, (z) => {
    const brow = 1 - T.MathUtils.smootherstep(Math.abs(z - eye.z), 0.076, 0.226)
    const lip = -0.287 + 0.185 * brow
    const path = new T.Path()
    path.moveTo(0.722, -0.354)
    path.bezierCurveTo(0.723, -0.331, 0.727 + 0.122 * brow, -0.321, 0.731 + 0.126 * brow, -0.301)
    path.bezierCurveTo(0.733 + 0.126 * brow, lip - 0.02, 0.718 + 0.025 * brow, lip - 0.024, 0.718 + 0.025 * brow, lip)
    path.bezierCurveTo(0.718 + 0.025 * brow, lip + 0.019, 0.778, lip + 0.024, 0.825, lip + 0.022)
    path.bezierCurveTo(0.925, lip + 0.018, 0.998, -0.272, 1.09, -0.283)
    path.lineTo(1.09, -0.355)
    return path
  })
  dashSurface(trim, () => {
    const path = new T.Path()
    path.moveTo(0.725, -0.362)
    path.bezierCurveTo(0.715, -0.362, 0.715, -0.353, 0.723, -0.353)
    return path
  })
  dashSurface(lowerDash, () => {
    const path = new T.Path()
    path.moveTo(1.09, -0.555)
    path.lineTo(0.855, -0.555)
    path.bezierCurveTo(0.797, -0.555, 0.752, -0.51, 0.735, -0.461)
    path.bezierCurveTo(0.721, -0.422, 0.718, -0.384, 0.724, -0.36)
    return path
  })
  crossSection(
    [
      [0.81, -0.54],
      [1.075, -0.54],
      [1.075, floor],
      [0.68, floor]
    ],
    -side - 0.025,
    2 * side + 0.05,
    carpet
  )
  box(cabin, carpet, (back + 1.075) / 2, floor, 0, 1.075 - back, 0.055, 2 * side + 0.08, cube)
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
    box(cabin, lowerDash, (back + 1.045) / 2, (floor - 0.24) / 2, skin, 1.045 - back, -0.24 - floor, 0.075, cube)
    // The belt rolls over the sill and drops into a padded elbow rest towards the back.
    const belt = new T.Shape()
    belt.moveTo(back, -0.23)
    belt.lineTo(1.04, -0.23)
    belt.lineTo(1.04, -0.353)
    belt.bezierCurveTo(0.7, -0.369, 0.44, -0.299, 0.28, -0.324)
    belt.bezierCurveTo(-0.03, -0.352, -0.13, -0.442, -0.43, -0.448)
    belt.lineTo(back, -0.448)
    belt.closePath()
    mesh(cabin, mould(belt, 0.054, 0.009), charcoal, 0, 0, sill - 0.027)
    const armrest = new T.Shape()
    armrest.moveTo(-0.49, -0.433)
    armrest.bezierCurveTo(-0.44, -0.414, -0.12, -0.435, 0.14, -0.424)
    armrest.quadraticCurveTo(0.32, -0.418, 0.405, -0.367)
    armrest.quadraticCurveTo(0.453, -0.364, 0.423, -0.406)
    armrest.bezierCurveTo(0.29, -0.49, 0.05, -0.507, -0.43, -0.492)
    armrest.quadraticCurveTo(-0.51, -0.482, -0.49, -0.433)
    mesh(cabin, mould(armrest, 0.093, 0.013), upholstery, 0, 0, sign * (side - 0.056) - 0.0465)
    box(cabin, recess, 0.353, -0.342, sign * (side - 0.035), 0.168, 0.05, 0.016)
    const pull = new T.CatmullRomCurve3([
      new T.Vector3(0.278, -0.337, sign * (side - 0.037)),
      new T.Vector3(0.293, -0.349, sign * (side - 0.07)),
      new T.Vector3(0.391, -0.335, sign * (side - 0.073)),
      new T.Vector3(0.418, -0.329, sign * (side - 0.037))
    ])
    mesh(cabin, new T.TubeGeometry(pull, 20, 0.0065, 10), trim, 0, 0, 0)
    if (sign > 0) {
      box(cabin, recess, 0.108, -0.414, side - 0.061, 0.131, 0.009, 0.053).rotation.z = 0.04
      for (const x of [0.082, 0.136]) {
        for (const z of [side - 0.074, side - 0.05]) {
          box(cabin, fascia, x, -0.407 + 0.04 * (x - 0.108), z, 0.038, 0.011, 0.017).rotation.z = -0.12
        }
      }
    }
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

  // A shallow bezel follows the swept dash face. The blades share one piece of geometry.
  function vent(z: number, w: number) {
    const yaw = Math.atan((-0.076 * z) / (span * span))
    const frame = panel(0.715 + sweep(z), -0.325, z, -0.045, yaw)
    mesh(frame, mould(roundedRect(w, 0.036, 0.016) as T.Shape, 0.012, 0.0015), fascia, 0, 0, -0.012)
    mesh(frame, new T.ShapeGeometry(roundedRect(w - 0.006, 0.03, 0.013) as T.Shape), recess, 0, 0, 0.001)
    const blades = [-0.0075, 0, 0.0075].map((y) => {
      const half = w / 2 - 0.009 - Math.abs(y) * 0.34
      return outline([
        [-half, y - 0.0012],
        [half, y - 0.0012],
        [half, y + 0.0012],
        [-half, y + 0.0012]
      ])
    })
    mesh(frame, new T.ShapeGeometry(blades), trim, 0, 0, 0.0024)
    box(frame, fascia, w * 0.14, 0, 0.004, 0.022, 0.007, 0.005)
  }
  vent(-0.074, 0.142)
  vent(0.074, 0.142)
  vent(-side + 0.098, 0.132)
  vent(side - 0.098, 0.132)

  // A slim bonded-glass display stands on a short plinth just above the dash.
  const display = panel(0.805, -0.203, 0, -0.12, 0.12)
  box(display, charcoal, 0, -0.067, -0.014, 0.121, 0.048, 0.033)
  mesh(display, mould(roundedRect(0.238, 0.116, 0.012) as T.Shape, 0.012, 0.0035), recess, 0, 0, -0.012)
  mesh(display, new T.ShapeGeometry(roundedRect(0.225, 0.102, 0.008) as T.Shape), screen, 0, 0.001, 0.004)

  // The tunnel climbs into the centre stack. The lever sits in an oval, tapered gaiter.
  const deck = floor + 0.235
  const tunnel = new T.Shape()
  tunnel.moveTo(-0.48, floor)
  tunnel.quadraticCurveTo(-0.499, deck - 0.01, -0.399, deck)
  tunnel.bezierCurveTo(-0.16, deck + 0.007, 0.155, deck, 0.36, deck)
  tunnel.bezierCurveTo(0.558, deck, 0.654, -0.474, 0.775, -0.442)
  tunnel.lineTo(0.855, -0.459)
  tunnel.lineTo(0.855, floor)
  tunnel.closePath()
  mesh(cabin, mould(tunnel, 0.196, 0.016), charcoal, 0, 0, -0.098)
  box(cabin, trim, 0.275, deck + 0.016, 0, 0.164, 0.01, 0.122)
  box(cabin, recess, 0.275, deck + 0.021, 0, 0.152, 0.011, 0.11)
  const folds = [
    new T.Vector2(0.069, 0),
    new T.Vector2(0.066, 0.009),
    new T.Vector2(0.047, 0.023),
    new T.Vector2(0.041, 0.04),
    new T.Vector2(0.021, 0.055),
    new T.Vector2(0.014, 0.076)
  ]
  const boot = mesh(cabin, new T.LatheGeometry(folds, 32), upholstery, 0.276, deck + 0.024, 0)
  boot.scale.z = 0.73
  boot.rotation.z = 0.17
  strut(cabin, trim, [0.264, deck + 0.093, 0], [0.255, deck + 0.151, 0], 0.013, 0.011)
  box(cabin, upholstery, 0.253, deck + 0.153, 0, 0.065, 0.047, 0.051).rotation.z = 0.16
  box(cabin, recess, -0.073, deck + 0.02, 0.05, 0.226, 0.013, 0.058)
  strut(cabin, charcoal, [-0.169, deck + 0.019, 0.05], [-0.073, deck + 0.069, 0.05], 0.026, 0.017)
  strut(cabin, upholstery, [-0.076, deck + 0.067, 0.05], [0.046, deck + 0.098, 0.05], 0.019, 0.016)
  strut(cabin, trim, [0.044, deck + 0.098, 0.05], [0.053, deck + 0.1, 0.05], 0.01, 0.009)

  // The dial carrier beds into the recess under the brow. Its face and both needles look along panel +z.
  const cluster = panel(0.8, -0.185, eye.z, T.MathUtils.degToRad(-15))
  mesh(cluster, mould(roundedRect(0.281, 0.139, 0.064) as T.Shape, 0.081, 0.003), recess, 0, -0.003, -0.087)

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
  strut(column, recess, [0, 0, -0.075], [0, 0, -0.012], 0.044, 0.036)
  box(column, charcoal, 0, -0.004, -0.173, 0.117, 0.092, 0.234)
  for (const sign of [-1, 1]) {
    strut(column, charcoal, [sign * 0.046, 0.005, -0.084], [sign * 0.119, 0.022, -0.09], 0.008, 0.01)
    strut(column, upholstery, [sign * 0.117, 0.022, -0.09], [sign * 0.176, 0.034, -0.076], 0.013, 0.015)
  }
  const steeringWheel = new T.Group()
  column.add(steeringWheel)
  // Thicken only the inside of the rim for the two thumb rests, preserving its 370 mm outer diameter.
  const rim = new T.TorusGeometry(0.17, 0.015, 20, 96)
  const rimPoints = rim.getAttribute('position')
  for (let i = 0; i < rimPoints.count; i++) {
    const x = rimPoints.getX(i)
    const y = rimPoints.getY(i)
    const radius = Math.hypot(x, y)
    const grip = Math.exp(-(((Math.atan2(y, Math.abs(x)) - 0.36) / 0.19) ** 2))
    const taper = 1 - (0.009 * grip * Math.max(0, (0.17 - radius) / 0.015)) / radius
    rimPoints.setXY(i, x * taper, y * taper)
  }
  rim.computeVertexNormals()
  mesh(steeringWheel, rim, upholstery, 0, 0, 0)

  // The padded side spokes carry thumb switches. A narrow satin return follows their lower edge.
  const wing = new T.Shape()
  wing.moveTo(0.041, 0.021)
  wing.bezierCurveTo(0.074, 0.033, 0.124, 0.015, 0.159, 0.036)
  wing.quadraticCurveTo(0.168, 0.028, 0.166, -0.005)
  wing.bezierCurveTo(0.147, -0.015, 0.093, -0.021, 0.054, -0.045)
  wing.closePath()
  const wingPad = mould(wing, 0.014, 0.004)
  const inlay = new T.Shape()
  inlay.moveTo(0.053, -0.035)
  inlay.quadraticCurveTo(0.105, -0.01, 0.155, -0.006)
  inlay.quadraticCurveTo(0.147, -0.015, 0.119, -0.019)
  inlay.quadraticCurveTo(0.084, -0.025, 0.052, -0.043)
  inlay.closePath()
  const silverWing = mould(inlay, 0.002, 0.0008)
  for (const sign of [-1, 1]) {
    mesh(steeringWheel, wingPad, charcoal, 0, 0, -0.012).scale.x = sign
    mesh(steeringWheel, silverWing, trim, 0, 0, 0.006).scale.x = sign
    box(steeringWheel, recess, sign * 0.108, 0.006, 0.007, 0.046, 0.023, 0.006)
    box(steeringWheel, fascia, sign * 0.109, 0.007, 0.012, 0.022, 0.009, 0.005)
  }

  // An open lower spoke leaves daylight between its two cast arms above the lower rim.
  const fork = new T.Shape()
  fork.moveTo(-0.048, -0.033)
  fork.quadraticCurveTo(-0.036, -0.082, -0.019, -0.16)
  fork.quadraticCurveTo(0, -0.171, 0.019, -0.16)
  fork.quadraticCurveTo(0.036, -0.082, 0.048, -0.033)
  fork.closePath()
  const opening = new T.Path()
  opening.moveTo(-0.027, -0.052)
  opening.quadraticCurveTo(-0.017, -0.101, 0, -0.138)
  opening.quadraticCurveTo(0.017, -0.101, 0.027, -0.052)
  opening.closePath()
  fork.holes.push(opening)
  mesh(steeringWheel, mould(fork, 0.01, 0.0025), trim, 0, 0, -0.009)

  // Taper the lower half of the domed airbag cover into a rounded shield.
  const pad = new T.SphereGeometry(1, 48, 28)
  const padPoints = pad.getAttribute('position')
  for (let i = 0; i < padPoints.count; i++) {
    const y = padPoints.getY(i)
    padPoints.setX(i, padPoints.getX(i) * (1 + 0.29 * y))
  }
  pad.computeVertexNormals()
  mesh(steeringWheel, pad, recess, 0, -0.004, 0.002).scale.set(0.084, 0.068, 0.024)
  mesh(steeringWheel, pad, upholstery, 0, -0.003, 0.011).scale.set(0.081, 0.065, 0.028)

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

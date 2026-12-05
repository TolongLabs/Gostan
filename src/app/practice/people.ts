import * as T from 'three'

export type Gait = {
  leftHip: number
  rightHip: number
  leftKnee: number
  rightKnee: number
  leftShoulder: number
  rightShoulder: number
  leftElbow: number
  rightElbow: number
  bob: number
  sway: number
}

export const stride: number = 1.4
const restingElbow = -0.25

export function gait(distance: number, moving: boolean): Gait {
  const phase = (distance / stride) * 2 * Math.PI
  const swing = moving ? Math.sin(phase) : 0
  const advance = moving ? Math.cos(phase) : 0
  return {
    leftHip: 0.45 * swing,
    rightHip: moving ? -0.45 * swing : 0,
    leftKnee: 0.6 * Math.max(0, advance),
    rightKnee: 0.6 * Math.max(0, -advance),
    leftShoulder: moving ? -0.35 * swing : 0,
    rightShoulder: 0.35 * swing,
    leftElbow: restingElbow + 0.1 * swing,
    rightElbow: restingElbow - 0.1 * swing,
    bob: 0.03 * Math.abs(swing),
    sway: 0.012 * swing
  }
}

const outfits = [
  { height: 1.58, skin: 0xc99773, shirt: 0x1f7a78, bottom: 0x184e58, shoe: 0x502e39 },
  { height: 1.72, skin: 0x8d5a3b, shirt: 0x8fb8e0, bottom: 0x26324a, shoe: 0x332723 },
  { height: 1.66, skin: 0xe6c09a, shirt: 0xe0a526, bottom: 0x3a5a8c, shoe: 0xf2eee2 },
  { height: 1.68, skin: 0xb07a52, shirt: 0x3f8a4f, bottom: 0xb59a6a, shoe: 0x48352c }
]

const ball = new T.SphereGeometry(1, 12, 8)
const dome = new T.SphereGeometry(1, 12, 5, 0, 2 * Math.PI, 0, Math.PI / 2)
const box = new T.BoxGeometry()
const materials = new Map<number, T.MeshStandardMaterial>()

function mesh(parent: T.Group, geometry: T.BufferGeometry, color: number, x: number, y: number, z = 0) {
  let material = materials.get(color)
  if (!material) {
    material = new T.MeshStandardMaterial({ color, roughness: 0.84 })
    materials.set(color, material)
  }
  const part = new T.Mesh(geometry, material)
  part.castShadow = true
  part.position.set(x, y, z)
  parent.add(part)
  return part
}

function pivot(parent: T.Group, name: string, x: number, y: number, z = 0) {
  const joint = new T.Group()
  joint.name = name
  joint.position.set(x, y, z)
  parent.add(joint)
  return joint
}

// Rings run from hem to neckline, each given as [height, radius].
function profile(parent: T.Group, color: number, depth: number, rings: [number, number][]) {
  const geometry = new T.LatheGeometry(
    rings.map(([y, r]) => new T.Vector2(r, y)),
    12
  )
  geometry.scale(1, 1, depth)
  return mesh(parent, geometry, color, 0, 0)
}

// Each side of the loose hem follows its own ankle, fading to zero at the waist.
function drape(part: T.Mesh) {
  const points = part.geometry.getAttribute('position')
  part.geometry.morphTargetsRelative = true
  part.geometry.morphAttributes.position = [1, -1].map((side) => {
    const offsets = new Float32Array(points.count * 3)
    for (let i = 0; i < points.count; i++) {
      const sideWeight = T.MathUtils.clamp(0.5 + (side * points.getX(i)) / 0.18, 0, 1)
      offsets[i * 3 + 2] = Math.max(0, -points.getY(i) / 0.8) * sideWeight
    }
    return new T.BufferAttribute(offsets, 3)
  })
  part.updateMorphTargets()
  return part.morphTargetInfluences!
}

export function makePerson(variant: number): {
  group: T.Group
  height: number
  pose(distance: number, moving: boolean): void
} {
  const style = ((Math.trunc(variant) % 4) + 4) % 4
  const { height, skin, shirt, bottom, shoe } = outfits[style]
  const kurung = style === 0
  const office = style === 1
  const student = style === 2
  const polo = style === 3
  const group = new T.Group()
  group.userData.variant = variant
  const scale = height / 1.7
  const hips = pivot(group, 'hips', 0, 0.86 * scale)
  hips.scale.setScalar(scale)
  const torso = profile(hips, shirt, 0.71, [
    [kurung ? -0.37 : office ? 0.065 : -0.015, kurung ? 0.224 : 0.16],
    [0.16, kurung ? 0.169 : 0.143],
    [0.39, 0.18],
    [0.49, 0.185],
    [0.53, 0.084],
    [0.535, 0.062]
  ])
  const hems: number[][] = []
  if (kurung) {
    const skirt = profile(hips, bottom, 0.76, [
      [-0.765, 0.205],
      [-0.45, 0.188],
      [-0.05, 0.174],
      [0.12, 0.144]
    ])
    hems.push(drape(skirt), drape(torso))
  } else {
    profile(hips, bottom, 0.73, [
      [-0.068, 0.135],
      [0.005, 0.164],
      [0.095, 0.148],
      [0.1, 0.13]
    ])
    if (office)
      profile(hips, 0x252126, 0.76, [
        [0.064, 0.161],
        [0.094, 0.157]
      ])
  }
  if (office || polo) {
    const collar = office ? 0xc2d8ed : 0x2d6342
    for (const side of [1, -1]) {
      const tip = mesh(hips, box, collar, side * 0.047, 0.495, 0.077)
      tip.scale.set(0.055, 0.064, 0.014)
      tip.rotation.set(-0.52, side * 0.25, -side * 0.48)
    }
  }
  if (student) {
    mesh(hips, box, 0x284c54, 0, 0.287, -0.14).scale.set(0.275, 0.345, 0.122)
    for (const side of [1, -1]) {
      const strap = mesh(hips, box, 0x284c54, side * 0.111, 0.396, 0.096)
      strap.scale.set(0.031, 0.203, 0.014)
      strap.rotation.z = side * 0.085
      const loop = mesh(hips, dome, 0x284c54, side * 0.102, 0.488, -0.008)
      loop.scale.set(0.018, 0.032, 0.113)
    }
  }

  mesh(hips, new T.CylinderGeometry(0.052, 0.064, 0.135, 10), skin, 0, 0.555)
  mesh(hips, ball, skin, 0, 0.713, 0.009).scale.set(0.094, 0.119, 0.096)
  mesh(hips, ball, skin, 0, 0.702, 0.097).scale.set(0.017, 0.025, 0.023)
  for (const side of [1, -1]) {
    mesh(hips, ball, 0x392c28, side * 0.038, 0.73, 0.094).scale.set(0.008, 0.005, 0.005)
  }
  const hair = polo ? 0x9a9a9a : 0x272123
  const headwear = kurung ? 0xd98c9a : hair
  mesh(hips, dome, headwear, 0, 0.748, 0.002).scale.set(0.1, 0.092, 0.103)
  mesh(hips, ball, headwear, 0, kurung ? 0.686 : 0.727, -0.031).scale.set(0.098, kurung ? 0.139 : 0.094, 0.083)
  if (kurung) {
    const scarf = profile(hips, headwear, 0.83, [
      [0.427, 0.171],
      [0.496, 0.164],
      [0.614, 0.093],
      [0.666, 0.082]
    ])
    const edge = scarf.geometry.getAttribute('position')
    for (let i = 0; i < edge.count; i++) {
      if (edge.getY(i) < 0.43) edge.setY(i, edge.getY(i) - 0.5 * Math.max(0, edge.getZ(i)))
    }
    scarf.geometry.computeVertexNormals()
    scarf.rotation.x = -0.16
    scarf.position.z = 0.087
  }
  if (student) {
    mesh(hips, dome, 0x923d30, 0, 0.756, 0).scale.set(0.104, 0.09, 0.106)
    mesh(hips, box, 0x793327, 0, 0.759, 0.101).scale.set(0.17, 0.014, 0.11)
  }

  function limbs(side: number, name: string) {
    const hip = pivot(hips, name + 'Hip', side * 0.083, 0)
    const knee = pivot(hip, name + 'Knee', 0, -0.4)
    profile(hip, bottom, 0.97, [
      [-0.412, 0.06],
      [-0.18, 0.078],
      [-0.03, 0.086],
      [0.025, 0.075]
    ])
    profile(knee, bottom, 0.97, [
      [-0.397, 0.052],
      [-0.16, 0.067],
      [-0.022, 0.061],
      [0.01, 0.056]
    ])
    const foot = pivot(knee, name + 'Foot', 0, -0.4)
    mesh(foot, box, shoe, 0, polo ? -0.051 : -0.043, 0.038).scale.set(0.109, polo ? 0.018 : 0.034, 0.231)
    mesh(foot, ball, polo ? skin : shoe, 0, -0.016, 0.034).scale.set(0.054, 0.036, 0.113)
    if (polo) mesh(foot, box, shoe, 0, 0.002, 0.075).scale.set(0.107, 0.026, 0.044)

    const shoulder = pivot(hips, name + 'Shoulder', side * 0.178, 0.474)
    shoulder.rotation.z = side * 0.078
    mesh(shoulder, ball, shirt, 0, -0.014).scale.set(0.072, 0.068, 0.077)
    profile(shoulder, shirt, 1.05, [
      [kurung ? -0.27 : -0.166, kurung ? 0.051 : 0.061],
      [-0.04, 0.072],
      [0, 0.065]
    ])
    if (!kurung)
      profile(shoulder, skin, 1, [
        [-0.27, 0.043],
        [-0.157, 0.051]
      ])
    const elbow = pivot(shoulder, name + 'Elbow', 0, -0.26)
    profile(elbow, kurung ? shirt : skin, 1.08, [
      [-0.224, kurung ? 0.041 : 0.03],
      [-0.065, 0.049],
      [0.01, 0.044]
    ])
    mesh(elbow, ball, skin, 0, -0.255, 0.004).scale.set(0.032, 0.057, 0.041)
    return { hip, knee, shoulder, elbow }
  }
  const left = limbs(1, 'left')
  const right = limbs(-1, 'right')

  function pose(distance: number, moving: boolean) {
    const g = gait(distance, moving)
    hips.position.set(g.sway, 0.86 * scale + g.bob, 0)
    // A hanging segment rotates towards +Z around negative X.
    left.hip.rotation.x = -g.leftHip
    right.hip.rotation.x = -g.rightHip
    left.knee.rotation.x = g.leftKnee
    right.knee.rotation.x = g.rightKnee
    left.shoulder.rotation.x = -g.leftShoulder
    right.shoulder.rotation.x = -g.rightShoulder
    left.elbow.rotation.x = g.leftElbow
    right.elbow.rotation.x = g.rightElbow
    for (let i = 0; i < hems.length; i++) {
      hems[i][0] = 0.4 * (Math.sin(g.leftHip) + Math.sin(g.leftHip - g.leftKnee))
      hems[i][1] = 0.4 * (Math.sin(g.rightHip) + Math.sin(g.rightHip - g.rightKnee))
    }
  }
  pose(0, false)
  return { group, height, pose }
}

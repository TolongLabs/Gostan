import * as T from 'three'

export type ShopUnit = {
  x: number
  width: number
  paint: string
  sign?: { title: string; subtitle: string }
}

type Painter = (ctx: CanvasRenderingContext2D) => void

function noise(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 0x100000000
  }
}

// Neutral limewash takes the unit's plaster colour through the instance tint.
function limewash(ctx: CanvasRenderingContext2D) {
  const random = noise(67)
  const shade = ctx.createLinearGradient(0, 0, 0, 256)
  shade.addColorStop(0, '#c7c0ac')
  shade.addColorStop(0.12, '#f7f4e9')
  shade.addColorStop(0.72, '#fffdf6')
  shade.addColorStop(1, '#d2c9b7')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = 'rgba(112,94,69,0.045)'
  for (let i = 0; i < 950; i++) ctx.fillRect(random() * 512, random() * 256, 1 + random() * 6, 1 + random() * 2)
  for (let i = 0; i < 65; i++) {
    const y = 212 + random() * 14
    ctx.fillRect(28 + random() * 456, y, 1 + random() * 3, random() * (256 - y))
  }
}

// The tile channels run down the slope. Each lower lip overlaps the course below it.
function pantiles(ctx: CanvasRenderingContext2D) {
  const random = noise(310)
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const x = col * 32
      const y = row * 32
      const light = Math.floor(random() * 9)
      const clay = ctx.createLinearGradient(x, 0, x + 32, 0)
      clay.addColorStop(0, '#85513e')
      clay.addColorStop(0.19, `hsl(16 38% ${38 + light}%)`)
      clay.addColorStop(0.48, `hsl(19 44% ${55 + light}%)`)
      clay.addColorStop(0.75, `hsl(17 43% ${43 + light}%)`)
      clay.addColorStop(1, '#824b39')
      ctx.fillStyle = clay
      ctx.fillRect(x, y, 32, 32)
      for (const offset of [0, -1.7]) {
        ctx.beginPath()
        ctx.moveTo(x, y + 28 + offset)
        ctx.quadraticCurveTo(x + 16, y + 34 + offset, x + 32, y + 28 + offset)
        ctx.lineWidth = offset === 0 ? 2.5 : 1.2
        ctx.strokeStyle = offset === 0 ? '#814532' : '#d89468'
        ctx.stroke()
      }
    }
  }
}

function floorTiles(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#b6a38a'
  ctx.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 4; i++) {
    ctx.save()
    ctx.translate((i % 2) * 64 + 32, Math.floor(i / 2) * 64 + 32)
    ctx.fillStyle = '#e6d6b4'
    ctx.fillRect(-31, -31, 62, 62)
    for (let petal = 0; petal < 4; petal++) {
      ctx.fillStyle = '#527773'
      ctx.beginPath()
      ctx.moveTo(0, -1)
      ctx.quadraticCurveTo(-15, -14, 0, -26)
      ctx.quadraticCurveTo(15, -14, 0, -1)
      ctx.fill()
      ctx.fillStyle = '#af694d'
      ctx.fillRect(-31, -31, 10, 10)
      ctx.rotate(Math.PI / 2)
    }
    ctx.fillStyle = '#c18c4f'
    ctx.fillRect(-4, -4, 8, 8)
    ctx.restore()
  }
}

function glazedWindow(ctx: CanvasRenderingContext2D) {
  // The fanlight and its radial glazing bars sit above the two timber casements.
  ctx.beginPath()
  ctx.moveTo(4, 380)
  ctx.lineTo(4, 78)
  ctx.ellipse(128, 78, 124, 70, 0, Math.PI, 2 * Math.PI)
  ctx.lineTo(252, 380)
  ctx.closePath()
  ctx.fillStyle = '#474033'
  ctx.fill()
  ctx.save()
  ctx.clip()
  const glass = ctx.createLinearGradient(0, 0, 180, 360)
  glass.addColorStop(0, '#8caaa2')
  glass.addColorStop(0.45, '#526966')
  glass.addColorStop(0.52, '#405550')
  glass.addColorStop(1, '#293c37')
  ctx.fillStyle = glass
  ctx.fillRect(11, 14, 234, 357)
  ctx.strokeStyle = '#cfbf9e'
  ctx.lineWidth = 4
  for (let i = 1; i < 8; i++) {
    const angle = (i * Math.PI) / 8
    ctx.beginPath()
    ctx.moveTo(128, 78)
    ctx.lineTo(128 + 122 * Math.cos(angle), 78 - 67 * Math.sin(angle))
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.ellipse(128, 78, 47, 28, 0, Math.PI, 2 * Math.PI)
  ctx.stroke()
  ctx.fillStyle = '#68513d'
  ctx.fillRect(4, 77, 248, 11)
  ctx.fillRect(124, 84, 8, 290)
  ctx.fillRect(8, 210, 240, 7)
  ctx.restore()
}

function louvres(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#d0cfc5'
  ctx.fillRect(0, 0, 128, 256)
  ctx.fillStyle = '#716f65'
  ctx.fillRect(11, 12, 106, 231)
  for (let i = 0; i < 18; i++) {
    const y = 15 + i * 12.5
    const bevel = ctx.createLinearGradient(0, y, 0, y + 12)
    bevel.addColorStop(0, '#898c84')
    bevel.addColorStop(0.7, '#d4d8c9')
    bevel.addColorStop(0.82, '#edf0df')
    bevel.addColorStop(1, '#73776d')
    ctx.fillStyle = bevel
    ctx.fillRect(14, y, 100, 12)
  }
  ctx.fillStyle = '#d4d3c7'
  ctx.fillRect(7, 164, 114, 10)
}

function joinery(ctx: CanvasRenderingContext2D) {
  // A glazed folding leaf with a fielded lower panel, aged brass and fine wood grain.
  const random = noise(186)
  ctx.fillStyle = '#81593f'
  ctx.fillRect(0, 0, 128, 256)
  ctx.fillStyle = 'rgba(52,30,22,0.12)'
  for (let i = 0; i < 170; i++) ctx.fillRect(random() * 128, random() * 256, 1, random() * 70)
  ctx.fillStyle = '#483b2c'
  ctx.fillRect(11, 12, 106, 134)
  const glass = ctx.createLinearGradient(0, 12, 110, 145)
  glass.addColorStop(0, '#80948a')
  glass.addColorStop(0.42, '#52635b')
  glass.addColorStop(0.44, '#45554d')
  glass.addColorStop(1, '#303a32')
  ctx.fillStyle = glass
  ctx.fillRect(15, 16, 98, 126)
  ctx.fillStyle = '#795a41'
  ctx.fillRect(61, 14, 6, 130)
  ctx.fillRect(14, 64, 100, 6)
  ctx.fillStyle = '#4d382e'
  ctx.fillRect(12, 160, 104, 83)
  ctx.fillStyle = '#ac8059'
  ctx.fillRect(15, 163, 98, 77)
  ctx.fillStyle = '#795239'
  ctx.fillRect(19, 167, 90, 69)
  ctx.fillStyle = '#c2a16a'
  ctx.fillRect(106, 151, 9, 4)
}

function letterSign(ctx: CanvasRenderingContext2D, sign: NonNullable<ShopUnit['sign']>, red: boolean) {
  const lacquer = ctx.createLinearGradient(0, 0, 0, 112)
  lacquer.addColorStop(0, red ? '#854637' : '#355a50')
  lacquer.addColorStop(1, red ? '#512d28' : '#203e38')
  ctx.fillStyle = lacquer
  ctx.fillRect(0, 0, 512, 112)
  ctx.strokeStyle = '#c4a36a'
  ctx.lineWidth = 2
  ctx.strokeRect(5, 5, 502, 102)
  ctx.strokeRect(11, 10, 490, 92)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#f5dfad'
  ctx.font = 'bold 39px Georgia, serif'
  ctx.fillText(sign.title, 256, 55, 448)
  ctx.font = '20px Georgia, serif'
  ctx.fillText(sign.subtitle, 256, 85, 448)
}

export function buildShophouseRow(
  units: ShopUnit[],
  options: { anisotropy: number }
): { group: T.Group; signs: T.Mesh[]; dispose(): void } {
  const group = new T.Group()
  const signs: T.Mesh[] = []
  const resources = new Set<{ dispose(): void }>()
  function own<A extends { dispose(): void }>(resource: A) {
    resources.add(resource)
    return resource
  }
  function material(width: number, height: number, paint: Painter, repeatX = 1, repeatY = 1) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Shophouse textures require a 2D canvas')
    paint(ctx)
    const map = own(new T.CanvasTexture(canvas))
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = options.anisotropy
    map.generateMipmaps = true
    if (repeatX !== 1 || repeatY !== 1) {
      map.wrapS = map.wrapT = T.RepeatWrapping
      map.repeat.set(repeatX, repeatY)
    }
    return own(new T.MeshStandardMaterial({ map, roughness: 0.87 }))
  }

  const solid = own(new T.MeshStandardMaterial({ roughness: 0.88 }))
  const plaster = material(512, 256, limewash)
  const roof = material(256, 256, pantiles, 3, 1.25)
  const tiles = material(128, 128, floorTiles, 11, 3)
  const window = material(256, 384, glazedWindow)
  window.alphaTest = 0.5
  const shutter = material(128, 256, louvres)
  const wood = material(128, 256, joinery)
  const cube = own(new T.BoxGeometry())
  const plane = own(new T.PlaneGeometry())
  function relief(shape: T.Shape) {
    return own(new T.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 12 }))
  }
  const arch = new T.Shape()
  arch.moveTo(-0.5, 0)
  arch.lineTo(-0.46, 0)
  arch.bezierCurveTo(-0.42, 0.99, 0.42, 0.99, 0.46, 0)
  arch.lineTo(0.5, 0)
  arch.lineTo(0.5, 1)
  arch.lineTo(-0.5, 1)
  arch.closePath()
  const arcade = relief(arch)
  const hood = new T.Shape()
  hood.absellipse(0, 0, 0.5, 1, 0, Math.PI, false, 0)
  hood.absellipse(0, 0, 0.435, 0.78, Math.PI, 0, true, 0)
  hood.closePath()
  const archivolt = relief(hood)
  const gable = new T.Shape()
  gable.moveTo(-0.5, 0)
  gable.lineTo(0, 1)
  gable.lineTo(0.5, 0)
  gable.closePath()
  const partyWall = relief(gable)
    .translate(0, 0, -0.5)
    .rotateY(Math.PI / 2)
  const ridge = own(new T.CylinderGeometry(0.5, 0.5, 1, 12).rotateZ(Math.PI / 2))

  // One instanced draw per geometry/material pair across the entire terrace.
  type Instance = { matrix: T.Matrix4; tint: T.Color }
  const batches: { geometry: T.BufferGeometry; surface: T.MeshStandardMaterial; instances: Instance[] }[] = []
  function batch(geometry: T.BufferGeometry, surface = solid) {
    const instances: Instance[] = []
    batches.push({ geometry, surface, instances })
    return instances
  }
  const trim = batch(cube)
  const walls = batch(cube, plaster)
  const arches = batch(arcade)
  const hoods = batch(archivolt)
  const gables = batch(partyWall)
  const caps = batch(ridge)
  const slopes = batch(plane, roof)
  const floors = batch(plane, tiles)
  const lights = batch(plane, window)
  const leaves = batch(cube, shutter)
  const panels = batch(cube, wood)
  const pose = new T.Object3D()
  const bay = new T.Matrix4()
  function part(
    instances: Instance[],
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: T.ColorRepresentation,
    pitch = 0,
    yaw = 0
  ) {
    pose.position.set(x, y, z)
    pose.scale.set(w, h, d)
    pose.rotation.set(pitch, yaw, 0, 'YXZ')
    pose.updateMatrix()
    instances.push({ matrix: pose.matrix.clone().premultiply(bay), tint: new T.Color(color) })
  }
  function add(mesh: T.Mesh) {
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
  const ivory = '#eedfc3'
  const sandstone = '#cfbc9e'
  const teak = '#674a37'
  const shutterPaint = ['#607d72', '#45685f', '#886052', '#647c7b', '#776951']
  units.forEach((unit, index) => {
    bay.makeScale(unit.width / 3.85, 1, 1).setPosition(unit.x, 0, 0)
    const random = noise(Math.imul(index + 1, 2654435761))
    const count = random() < 0.52 ? 2 : 3
    const tint = shutterPaint[Math.floor(random() * shutterPaint.length)]
    const keyed = random() > 0.35
    const brick = random() < 0.5 ? '#fff7ef' : '#eee5d9'

    // The two storeys share a front wall plane. The covered walkway stays open at both ends.
    part(walls, 0, 0.975, -8.07, 3.85, 1.95, 3.44, unit.paint)
    part(walls, 0, 2.91, -8.07, 3.85, 1.92, 3.44, unit.paint)
    part(floors, 0, 0.141, -5.89, 3.85, 1.02, 1, '#ffffff', -Math.PI / 2)
    part(trim, 0, 1.96, -5.9, 3.85, 0.12, 1.04, sandstone)
    part(arches, 0, 1.42, -5.72, 3.59, 0.52, 0.29, ivory)
    part(trim, 0, 2.025, -5.455, 3.85, 0.065, 0.14, teak)
    for (const side of [-1, 1]) {
      const pier = side * 1.74
      part(trim, pier, 0.29, -5.585, 0.36, 0.32, 0.42, sandstone)
      part(trim, pier, 0.465, -5.585, 0.33, 0.055, 0.385, ivory)
      part(walls, pier, 1.01, -5.585, 0.275, 1.07, 0.32, unit.paint)
      part(trim, pier, 1.47, -5.585, 0.305, 0.07, 0.36, sandstone)
      part(trim, pier, 1.55, -5.585, 0.355, 0.12, 0.415, ivory)

      // Glazed shop windows flank a recessed pair of folding timber doors.
      const shopWindow = side * 1.03
      part(trim, shopWindow, 0.99, -6.315, 0.98, 1.24, 0.08, teak)
      for (const half of [-1, 1]) part(panels, shopWindow + half * 0.221, 0.99, -6.264, 0.435, 1.13, 0.045, '#fff6e5')
      part(trim, shopWindow, 0.375, -6.25, 1.04, 0.075, 0.2, sandstone)
      part(panels, side * 0.22, 0.95, -6.315, 0.432, 1.51, 0.055, '#e2c9a9')
      part(trim, side * 0.48, 0.97, -6.265, 0.075, 1.63, 0.18, teak)
      // Pilaster shafts, astragals and capitals mark the party walls upstairs.
      part(trim, pier, 2.87, -6.3, 0.16, 1.4, 0.16, ivory)
      part(trim, pier, 2.86, -6.21, 0.08, 1.12, 0.025, unit.paint)
      part(trim, pier, 3.49, -6.275, 0.24, 0.085, 0.225, sandstone)
      part(trim, pier, 3.56, -6.265, 0.3, 0.065, 0.25, ivory)
    }
    part(trim, 0, 1.76, -6.264, 1.04, 0.1, 0.18, teak)
    part(trim, 0, 0.165, -6.22, 1.03, 0.055, 0.25, sandstone)

    const spacing = 3.14 / count
    const width = count === 2 ? 0.99 : 0.72
    const opening = random() * 0.7 + 0.23
    for (let j = 0; j < count; j++) {
      const x = (j - (count - 1) / 2) * spacing
      part(lights, x, 2.9, -6.312, width, 1.36, 1, '#ffffff')
      part(hoods, x, 3.3, -6.345, width * 1.12, keyed ? 0.305 : 0.274, 0.135, ivory)
      if (keyed) part(trim, x, 3.57, -6.245, 0.12, 0.13, 0.12, sandstone)
      for (const side of [-1, 1]) {
        part(trim, x + side * width * 0.52, 2.79, -6.285, width * 0.085, 1.04, 0.12, ivory)
        // Swing the leaves on their outer hinges to expose a sliver of glass and cast real shadows.
        const leaf = width * 0.469
        const dx = width * 0.48 - (Math.cos(opening) * leaf) / 2
        part(
          leaves,
          x + side * dx,
          2.775,
          -6.234 + (Math.sin(opening) * leaf) / 2,
          leaf,
          1.0,
          0.052,
          tint,
          0,
          side * opening
        )
      }
      part(trim, x, 2.225, -6.24, width * 1.19, 0.095, 0.26, ivory)
      part(trim, x, 2.15, -6.275, width * 0.91, 0.055, 0.16, sandstone)
    }
    part(trim, 0, 3.635, -6.295, 3.85, 0.11, 0.23, ivory)
    part(trim, 0, 3.745, -6.31, 3.85, 0.1, 0.17, unit.paint)
    for (let i = -8; i <= 8; i++) part(trim, i * 0.22, 3.755, -6.225, 0.082, 0.085, 0.1, ivory)
    part(trim, 0, 3.85, -6.275, 3.85, 0.1, 0.29, ivory)

    // Ridge parallel to the street. The gable profile also closes the exposed lane ends.
    const run = 1.79
    const rise = 1.09
    const pitch = -Math.atan2(run, rise)
    for (const side of [-1, 1]) {
      part(
        slopes,
        0,
        3.9 + rise / 2,
        -8.0 + (side * run) / 2,
        3.85,
        Math.hypot(run, rise),
        1,
        brick,
        pitch,
        side === 1 ? 0 : Math.PI
      )
      part(gables, side * 1.89, 3.865, -8, 0.07, 1.26, 3.58, sandstone)
    }
    part(caps, 0, 4.99, -8, 3.85, 0.14, 0.17, '#ac674b')
    part(trim, 0, 3.895, -6.225, 3.85, 0.075, 0.095, '#ab7152')

    if (unit.sign) {
      const label = unit.sign
      const surface = material(512, 112, (ctx) => letterSign(ctx, label, index % 3 === 1))
      part(trim, 0, 2.14, -5.455, 3.24, 0.77, 0.1, teak)
      const sign = new T.Mesh(plane, surface)
      sign.position.set(unit.x, 2.14, -5.4)
      sign.scale.set((3.2 / 3.85) * unit.width, 0.75, 1)
      add(sign)
      signs.push(sign)
    }
  })
  for (const { geometry, surface, instances } of batches) {
    if (!instances.length) continue
    const mesh = own(new T.InstancedMesh(geometry, surface, instances.length))
    instances.forEach(({ matrix, tint }, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, tint)
    })
    add(mesh)
  }
  return {
    group,
    signs,
    dispose() {
      group.clear()
      for (const resource of resources) resource.dispose()
      resources.clear()
    }
  }
}

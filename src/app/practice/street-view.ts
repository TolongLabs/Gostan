import * as T from 'three'
import { analyticSky, districtSky } from './sky'
import { sceneryLook } from './scenery/look'
import { surfacesReady } from './scenery/surfaces'
import { buildDistrict } from './district'
import { addVehicles } from './vehicle-model'
import { frameRearView } from './rear-view'
import { level, settle } from './weight'
import { buildCockpit, seatEye } from './cockpit'
import type { State, WalkerPose } from '@/lib/street/simulation'
import type { Perspective } from './run-street'
import { courses, vehicles, type CourseId, type VehicleId } from '@/lib/street/courses'

// Road-wheel full lock (0.58 rad) is one and a quarter turns of the steering wheel, as on the overlay wheel.
const wheelTurns = (2.5 * Math.PI) / 0.58
// Each mirror camera, in car-local terms: outward yaw and downward pitch (radians), horizontal fov (degrees)
// and image width. The small outward yaw keeps the car's flank in the inner fifth of each wing mirror.
const mirrorAim = { left: [-0.055, 0.12, 22, 448], rear: [0, 0.03, 40, 512], right: [0.055, 0.08, 22, 448] } as const
// The seated view looks straight down the driver's line, pitched 7 degrees down; Q shows the nearside mirror.
const seatYaw = 0,
  seatPitch = 0.122

export function streetView(canvas: HTMLCanvasElement, course: CourseId, vehicle: VehicleId) {
  const layout = courses[course]
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })
  if (!context) throw Error('WebGL2 is unavailable on this device.')
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true })
  const diagnostic = context.getExtension('WEBGL_debug_renderer_info')
  const software =
    diagnostic &&
    /swiftshader|llvmpipe|software rasterizer/i.test(String(context.getParameter(diagnostic.UNMASKED_RENDERER_WEBGL)))
  renderer.setPixelRatio(Math.min(devicePixelRatio, software ? 0.8 : 1.6))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  // The real look (analytic sky, photo textures, detailed shophouses) needs a GPU; software
  // rendering (or an unknown renderer) keeps the classic street. ?look=classic|real overrides.
  const look = sceneryLook(software !== false)
  const sunAt = new T.Vector3(-9, 15, -6)
  const scene = new T.Scene()
  const skies = { day: look === 'real' ? analyticSky(renderer, sunAt) : districtSky(false), night: districtSky(true) }
  const haze = new T.FogExp2(0xd3d1bd, 0.013)
  scene.background = skies.day
  scene.environment = software ? null : skies.day
  scene.environmentIntensity = 0.27
  scene.fog = haze
  const follow = new T.PerspectiveCamera(50, 1, 0.1, 160)
  // Right-hand drive: the eye sits on the offside of the cabin, above the steering column.
  const driver = new T.PerspectiveCamera(64, 1, 0.05, 160)
  const mirror = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 65)
  const target = new T.Vector3(),
    eye = new T.Vector3(),
    focus = new T.Vector3()
  let following = false,
    seated = false,
    weight = level(),
    weighed = performance.now(),
    lastPaint = 0
  const camera = new T.OrthographicCamera(-14, 14, 7, -7, 0.1, 100)
  const centreZ = (layout.bounds.minZ + layout.bounds.maxZ) / 2
  camera.position.set(-2, 21, 13 + centreZ)
  camera.lookAt(0, 0, centreZ)
  const signs = buildDistrict(scene, course, look, renderer.capabilities.getMaxAnisotropy())
  // The street's photo textures arrive after the first frame, and an idle street does not redraw.
  if (look === 'real') void surfacesReady().then(() => context.isContextLost() || paint())
  const { player, waiting } = addVehicles(scene, course, vehicle)
  const chassis = player.userData.chassis as T.Group
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  // The cabin follows the car rigidly (no exterior y scale); only the seated main view shows it.
  const cabin = buildCockpit(vehicle),
    seat = seatEye(vehicle)
  cabin.group.visible = false
  scene.add(cabin.group)
  // Each mirror camera renders into a target with its glass's aspect, so the image is neither cropped nor
  // stretched; the pane flips it like a mirror and tints it slightly cool.
  // The target is flagged like an XR target so the street renders into it already tone-mapped and
  // sRGB-encoded, exactly as on screen. Every material then keeps one shader program for both the
  // mirrors and the screen, instead of switching programs (and making garbage) several times a frame.
  const mirrors = (['left', 'rear', 'right'] as const).map((side) => {
    const [, , across, pixels] = mirrorAim[side]
    const pane = cabin.panes[side]
    const aspect = pane.userData.aspect as number
    const image = new T.WebGLRenderTarget(pixels, Math.round(pixels / aspect), {
      colorSpace: T.SRGBColorSpace,
      samples: software ? 0 : 4
    })
    image.texture.internalFormat = 'RGBA8'
    Object.assign(image, { isXRRenderTarget: true })
    ;(pane.material as T.Material).dispose()
    // The pixels are display-ready, so the glass shows them as they are, with a slight cool tint.
    pane.material = new T.ShaderMaterial({
      uniforms: { map: { value: image.texture } },
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader:
        'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb * vec3(0.88, 0.93, 0.96), 1.0); }'
    })
    const fov = (2 * Math.atan(Math.tan((across * Math.PI) / 360) / aspect) * 180) / Math.PI
    return { side, image, view: new T.PerspectiveCamera(fov, aspect, 0.05, 90) }
  })
  // Compile the cockpit's shaders while the street loads, not on the first seated frame.
  cabin.group.visible = true
  renderer.compile(scene, driver)
  cabin.group.visible = false
  const carFrame = new T.Matrix4(),
    glass = new T.Vector3(),
    aim = new T.Vector3()
  let speedKmh = 0,
    mirrorFrame = 0
  // Two simple walkers, reused: body, head and a bright shirt so they read from every camera.
  const walkers = [0xbc4f2f, 0x2f6fbc].map((shirt) => {
    const figure = new T.Group()
    const body = new T.Mesh(new T.CapsuleGeometry(0.22, 0.85, 4, 10), new T.MeshStandardMaterial({ color: shirt }))
    body.position.y = 0.75
    const head = new T.Mesh(new T.SphereGeometry(0.15, 12, 10), new T.MeshStandardMaterial({ color: 0x8a5a3c }))
    head.position.y = 1.55
    body.castShadow = head.castShadow = true
    figure.add(body, head)
    figure.visible = false
    scene.add(figure)
    return figure
  })
  const ambient = new T.HemisphereLight(0xfff4de, 0x8b9290, 1.45)
  scene.add(ambient)
  const sun = new T.DirectionalLight(0xffe1b0, 2.35)
  sun.position.copy(sunAt)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 16, bottom: -16, far: 55 })
  const shadowSize = software ? 512 : look === 'real' ? 2048 : 1024
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  sun.shadow.normalBias = 0.025
  if (look === 'real') {
    // Softer penumbrae; a small depth bias keeps the textured walls free of acne.
    sun.shadow.radius = 3
    sun.shadow.bias = -0.0004
  }
  scene.add(sun)
  let lastShadow = -Infinity
  function paint() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    renderer.setViewport(0, 0, w, h)
    renderer.setScissorTest(false)
    const now = performance.now()
    if (now - lastShadow >= (software ? 160 : 64)) {
      renderer.shadowMap.needsUpdate = true
      lastShadow = now
    }
    // Refresh the mirror glass every other seated frame (every third on a software renderer).
    if (seated && mirrorFrame++ % (software ? 3 : 2) === 0) paintMirrors()
    // Inside the cabin, swap the body for the cockpit; the mirrors still show the body.
    player.visible = !seated
    cabin.group.visible = seated
    renderer.render(scene, seated ? driver : following ? follow : camera)
    player.visible = true
    cabin.group.visible = false
    if (!following) return
    const left = Math.round(w * 0.014),
      top = Math.round(h * 0.205)
    const width = Math.max(1, Math.round(w * 0.22)),
      height = Math.max(1, Math.round(h * 0.22))
    frameRearView(mirror, player.position, waiting.position, width / height, layout.bounds.maxZ, vehicles[vehicle])
    renderer.setViewport(left, h - top - height, width, height)
    renderer.setScissor(left, h - top - height, width, height)
    renderer.setScissorTest(true)
    renderer.render(scene, mirror)
    renderer.setScissorTest(false)
  }
  // Each camera sits at its glass and looks back. The cabin stays hidden, so no pane samples its own target.
  function paintMirrors() {
    carFrame.makeRotationY(player.rotation.y).setPosition(player.position)
    cabin.group.visible = false
    for (const { side, image, view } of mirrors) {
      const [yaw, pitch] = mirrorAim[side]
      glass.copy(cabin.mirrors[side])
      aim.set(glass.x - 10, glass.y - 10 * Math.tan(pitch), glass.z + 10 * Math.tan(yaw))
      view.position.copy(glass.applyMatrix4(carFrame))
      view.lookAt(aim.applyMatrix4(carFrame))
      // The wing mirrors show the car's flank; the rear-view mirror looks out through the cabin.
      player.visible = side !== 'rear'
      renderer.setRenderTarget(image)
      renderer.render(scene, view)
    }
    renderer.setRenderTarget(null)
    player.visible = true
  }
  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    const half = Math.max(course === 'reverse-bay' ? 11.0 : 8, (14 * h) / w)
    camera.left = (-half * w) / h
    camera.right = -camera.left
    camera.top = half
    camera.bottom = -half
    camera.updateProjectionMatrix()
    follow.aspect = w / h
    follow.updateProjectionMatrix()
    driver.aspect = w / h
    driver.updateProjectionMatrix()
    renderer.setSize(w, h, false)
    paint()
  })
  resize.observe(canvas)
  return {
    theme(dark: boolean) {
      scene.background = dark ? skies.night : skies.day
      scene.environment = software ? null : scene.background
      scene.environmentIntensity = dark ? 0.24 : 0.27
      haze.color.setHex(dark ? 0x6f7684 : 0xe2dbc7)
      ambient.color.setHex(dark ? 0xacc9ff : 0xfff4de)
      ambient.groundColor.setHex(dark ? 0x687579 : 0x8b9290)
      ambient.intensity = dark ? 1.12 : 1.45
      sun.color.setHex(dark ? 0xffcb89 : 0xffe1b0)
      sun.intensity = dark ? 1.05 : 2.35
      for (const sign of signs) {
        const mat = sign.material as T.MeshStandardMaterial
        mat.emissiveMap = mat.map
        mat.emissive.setHex(dark ? 0xe0bb86 : 0)
        mat.emissiveIntensity = 0.45
      }
    },
    draw(s: State, perspective: Perspective = 'Training', look = 0, people: (WalkerPose | null)[] = [], speed = 0) {
      speedKmh = speed
      // Visual weight transfer only: the body dips on braking and squats on take-off.
      const at = performance.now()
      weight = still ? level() : settle(weight, speed / 3.6, (at - weighed) / 1000)
      weighed = at
      chassis.rotation.z = weight.pitch
      cabin.group.rotation.z = weight.pitch
      canvas.dataset.pitch = weight.pitch.toFixed(3)
      // Figure i is always walker i, so a figure never jumps to another person.
      walkers.forEach((figure, i) => {
        const p = people[i]
        figure.visible = !!p
        if (!p) return
        figure.position.set(-p.x, 0, p.z)
        figure.rotation.y = Math.atan2(-Math.cos(p.heading), Math.sin(p.heading))
      })
      player.position.set(-s.x, 0, s.z)
      // Lets browser tests compare how far the car travels in each view.
      canvas.dataset.pose = s.x.toFixed(2) + ' ' + s.z.toFixed(2)
      player.rotation.y = Math.PI + s.heading
      waiting.position.set(-s.waitingX, 0, layout.waitingZ)
      const centreX = -Math.sign(s.x) * Math.max(0, Math.abs(s.x) - 7)
      camera.position.x = centreX - 2
      camera.lookAt(centreX, 0, centreZ)
      const now = performance.now()
      if (perspective === 'Follow') {
        const dx = -Math.cos(s.heading),
          dz = Math.sin(s.heading)
        // Stay behind the hatch while reversing; the high offset exposes the near kerb.
        eye.set(-s.x - 7.0 * dx + dz * 2.1, 3.75, s.z - 7.0 * dz - dx * 2.1)
        target.set(-s.x + 2.1 * dx, 0.56, s.z + 2.1 * dz)
        const t = following ? 1 - Math.exp(-Math.min(now - lastPaint, 100) / 110) : 1
        follow.position.lerp(eye, t)
        focus.lerp(target, t)
        follow.lookAt(focus)
      }
      if (perspective === "Driver's Seat") {
        const dx = -Math.cos(s.heading),
          dz = Math.sin(s.heading)
        // Offside (right) of the cabin, leaning in toward the wheel (see seatEye in cockpit.ts).
        carFrame.makeRotationY(player.rotation.y).setPosition(player.position)
        driver.position.copy(seat).applyMatrix4(carFrame)
        // Positive look turns the head to the right: rotate the heading toward the offside.
        const turn = look + seatYaw
        const lx = dx * Math.cos(turn) - dz * Math.sin(turn),
          lz = dz * Math.cos(turn) + dx * Math.sin(turn)
        // The car's weight pitch (braking, moving off) adds to the seated look-down.
        const { x, y, z } = driver.position
        driver.lookAt(x + 10 * lx, y - 10 * Math.tan(seatPitch + weight.pitch), z + 10 * lz)
        cabin.group.position.copy(player.position)
        cabin.group.rotation.y = player.rotation.y
        const wheel = s.steering * wheelTurns
        cabin.update(wheel, speedKmh)
        canvas.dataset.wheel = String(Math.round((wheel * 180) / Math.PI))
      }
      lastPaint = now
      following = perspective === 'Follow'
      // Fill the mirror glass on the first seated frame.
      if (!seated) mirrorFrame = 0
      seated = perspective === "Driver's Seat"
      paint()
      return weight.pitch !== 0 || weight.rate !== 0
    },
    dispose() {
      resize.disconnect()
      for (const { image } of mirrors) image.dispose()
      const geometries = new Set<T.BufferGeometry>(),
        materials = new Set<T.Material>(),
        textures = new Set<T.Texture>()
      scene.traverse((object) => {
        if (!(object instanceof T.Mesh)) return
        geometries.add(object.geometry)
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          materials.add(material)
          if (material.map instanceof T.Texture) textures.add(material.map)
        }
        if (object instanceof T.InstancedMesh) object.dispose()
      })
      for (const texture of textures) texture.dispose()
      for (const material of materials) material.dispose()
      for (const geometry of geometries) geometry.dispose()
      skies.day.dispose()
      skies.night.dispose()
      sun.shadow.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    }
  }
}

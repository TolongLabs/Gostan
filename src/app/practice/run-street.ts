import {
  advance,
  condition,
  start,
  tick,
  walkerPoses,
  walkersAt,
  type Mix,
  type Trigger,
  type State,
  type WalkerPose
} from '@/lib/street/simulation'
import { courses, hillRules, type CourseId, type VehicleId } from '@/lib/street/courses'
import { hillDrive, rollbackText } from '@/lib/street/hill'
import { begin, record, type Attempt } from '@/lib/street/replay'
import { rampDrive } from '@/lib/street/drive-ramp'
import { planView } from './plan-view'
export type Perspective = 'Training' | 'Follow' | "Driver's Seat"
export const perspectives: Perspective[] = ['Training', 'Follow', "Driver's Seat"]
type Callbacks = {
  input: () => { drive: number; steer: number; hint: boolean; look?: number; brake?: boolean }
  started: () => void
  travel: (moving: boolean) => void
  instrument: (signedKmh: number) => void
  impact: (kind: string) => void
  status: (text: string) => void
  finish: (track: Attempt) => void
}
// One clock drives the active renderer, rules and recorder. Camera changes and
// retries reuse the graphics context; neither advances the simulation.
export async function runStreet(
  host: HTMLDivElement,
  abort: AbortSignal,
  cb: Callbacks,
  course: CourseId,
  vehicle: VehicleId
) {
  const hillLane = courses[course].kind === 'hill'
  let canvas = document.createElement('canvas')
  let view: {
      draw: (
        state: State,
        perspective: Perspective,
        look?: number,
        people?: (WalkerPose | null)[],
        speed?: number
      ) => boolean | void
      theme: (dark: boolean) => void
      dispose: () => void
    },
    is3D = true
  try {
    const { streetView } = await import('./street-view')
    if (abort.aborted) return
    host.replaceChildren(canvas)
    view = streetView(canvas, course, vehicle)
  } catch {
    if (abort.aborted) return
    canvas = document.createElement('canvas')
    host.replaceChildren(canvas)
    view = planView(canvas)
    is3D = false
  }
  let state = start(course, vehicle),
    setting = condition('traffic', 0, course, vehicle),
    track = begin(course, vehicle),
    frame = 0,
    paused = false,
    camera: Perspective = 'Training',
    look = 0,
    crowd = 0
  let previous = performance.now(),
    accumulator = 0,
    raf = 0,
    redraw = true,
    horn = false,
    reviewOnRelease = false,
    hasStarted = false,
    settleUntil = 0
  let lastSpeed = 0,
    drawnSpeed = 0,
    settling = false,
    // The drive that moves the car ramps toward the driver's input, so speed builds up and
    // braking takes distance. Reference parks and replays call advance() directly, unramped.
    applied = 0
  function speed(value: number) {
    if (lastSpeed !== value) {
      lastSpeed = value
      cb.instrument(value)
    }
  }
  function loop(now: number) {
    const elapsed = Math.max(0, Math.min((now - previous) / 1000, 0.1))
    previous = now
    accumulator = paused ? 0 : accumulator + elapsed
    const before = state
    const input = cb.input()
    // Ease the driver's head toward the held look direction (about 70 degrees each way).
    const aim = camera === "Driver's Seat" ? (input.look ?? 0) * 1.22 : 0
    const turned = Math.abs(aim - look) > 0.002
    look = turned ? look + (aim - look) * Math.min(1, elapsed * 9) : aim
    while (accumulator >= tick && !paused) {
      accumulator -= tick
      // On the hill lane gravity joins the ramp: no pedal rolls back, the brake holds, the accelerator climbs.
      const ramped = hillLane
        ? hillDrive(applied, input.drive, !!input.brake, state.x)
        : rampDrive(applied, input.drive)
      const next = advance(state, ramped, input.steer, setting, input.hint)
      // A contact keeps the old pose: the collision stops the car.
      const blocked = ramped !== 0 && next.x === state.x && next.z === state.z
      speed(Math.sign(ramped) * Math.round((Math.hypot(next.x - state.x, next.z - state.z) / tick) * 3.6))
      if (!hasStarted && (next.x !== state.x || next.z !== state.z)) {
        hasStarted = true
        cb.started()
      }
      if (hasStarted) {
        record(track, next, ++frame, ramped, input.steer)
      }
      if (!state.cueFired && next.cueFired) cb.status('Turn in now.')
      if (next.contact && next.contact !== state.contact) {
        cb.status(
          next.contact === 'kerb'
            ? 'Kerb touched · pull clear and keep going, or End and review.'
            : next.contact === 'pedestrian'
              ? 'You reversed into someone crossing. Stop and review.'
              : 'Contact with ' + next.contact + '. Release and pull clear.'
        )
        cb.impact(next.contact)
        // A kerb touch is counted and blocks the car, but the attempt goes on. Reversing into
        // someone is a safety stop: the debrief opens once the drive is released.
        if (next.contact === 'pedestrian') reviewOnRelease = true
      }
      if (!horn && setting.lengths === 1 && input.drive < 0) {
        horn = true
        cb.impact('horn')
        cb.status('Horn · A car is waiting behind you.')
      }
      if (hillLane && next.held >= hillRules.holdTicks && state.held < hillRules.holdTicks)
        cb.status('Held at the STOP line. Move off without rolling back.')
      if (hillLane && next.rollback > hillRules.rollbackLimit && state.rollback <= hillRules.rollbackLimit) {
        cb.status(rollbackText(next.rollback) + '. Retry the hill start.')
        paused = true
        cb.finish(track)
      }
      if (next.complete && !state.complete) {
        cb.status(
          hillLane
            ? 'Hill start complete. ' + rollbackText(next.rollback) + '.'
            : track.contact
              ? 'Parked. Retry for a contact-free park.'
              : 'Parked. Practice drill complete.'
        )
        paused = true
        cb.finish(track)
      }
      if (!paused && reviewOnRelease && !input.drive) {
        reviewOnRelease = false
        paused = true
        cb.finish(track)
      }
      state = next
      applied = blocked ? 0 : ramped
    }
    const people = setting.walkers.length ? walkersAt(setting.walkers, state.clock, course, vehicle) : []
    // Drawn people walk on past the road and off the map; redraw while any is shown and when the crowd changes.
    const shown = setting.walkers.length ? walkerPoses(setting.walkers, state.clock, course, vehicle) : []
    const crowdChanged = people.length !== crowd
    if (crowdChanged) {
      if (people.length > crowd) cb.status('Someone is crossing behind the car. Wait before you reverse.')
      else if (!people.length) cb.status('The road behind is clear.')
      crowd = people.length
    }
    const moved = before.x !== state.x || before.z !== state.z
    if (moved) settleUntil = now + 400
    if (paused) speed(0)
    cb.travel(!paused && moved)
    if (
      redraw ||
      moved ||
      turned ||
      // The seated view draws the cockpit wheel, which turns even while the car stands still.
      (camera === "Driver's Seat" && state.steering !== before.steering) ||
      crowdChanged ||
      shown.some(Boolean) ||
      state.waitingX !== before.waitingX ||
      (camera !== 'Training' && now < settleUntil) ||
      // Keep drawing while the body settles after a speed change (visual only).
      settling ||
      lastSpeed !== drawnSpeed
    ) {
      settling = !!view.draw(state, camera, look, shown, lastSpeed)
      canvas.dataset.walkers = JSON.stringify(shown.flatMap((p) => (p ? [[+p.x.toFixed(2), +p.z.toFixed(2)]] : [])))
      drawnSpeed = lastSpeed
      redraw = false
    }
    raf = requestAnimationFrame(loop)
  }
  const observer = new ResizeObserver(() => {
    redraw = true
  })
  observer.observe(host)
  const syncTheme = () => {
    view.theme(document.documentElement.classList.contains('dark'))
    redraw = true
  }
  const themeObserver = new MutationObserver(syncTheme)
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  syncTheme()
  raf = requestAnimationFrame(loop)
  abort.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      themeObserver.disconnect()
      speed(0)
      cb.travel(false)
      view.dispose()
      host.replaceChildren()
    },
    { once: true }
  )
  return {
    is3D,
    reset(trigger: Trigger | Mix, step: number) {
      state = start(course, vehicle)
      setting = condition(trigger, step, course, vehicle)
      track = begin(course, vehicle)
      frame = 0
      paused = false
      previous = performance.now()
      accumulator = 0
      redraw = true
      horn = false
      reviewOnRelease = false
      hasStarted = false
      crowd = 0
      applied = 0
      speed(0)
      cb.travel(false)
    },
    pause(value: boolean) {
      paused = value || state.complete
      applied = 0
      previous = performance.now()
      accumulator = 0
      speed(0)
      cb.travel(false)
    },
    camera(value: Perspective) {
      camera = value
      redraw = true
      settleUntil = performance.now() + 450
    },
    pose() {
      return state
    },
    track() {
      return track
    }
  }
}

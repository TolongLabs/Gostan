import { courses, hill, hillRules, vehicles, type CourseId, type VehicleId, type Pose } from './courses'
export type { Pose } from './courses'
// Original street exports used by the default scene.
export const car = vehicles.myvi
export const kerb = courses.parallel.bounds.maxZ
export const parked = courses.parallel.parked
export const tick = 1 / 60
export type Trigger = 'traffic' | 'marker' | 'pedestrian'
export type Cue = 'auto' | 'request' | 'off'
export const cues: Cue[] = ['auto', 'request', 'off']
// People cross the road just behind the car's starting position, on the simulation clock.
export type Walker = { startTick: number; speed: number }
/** One step of a composed drill: a full setting, checked before play. */
export type Stage = { lengths: number; cue: Cue; walkers: Walker[] }
/** A composed drill: three stages from easy to hard, with optional names to show. */
export type Mix = { stages: Stage[]; names?: string[] }
/** Bounds on every stage value: up to 3 people, starting within 6 s, walking 0.8 to 1.5 m/s. */
export const stageBounds = { people: 3, lastTick: 360, slowest: 0.8, fastest: 1.5 }
function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
export function validStage(s: unknown): s is Stage {
  return (
    object(s) &&
    typeof s.lengths === 'number' &&
    [1, 2, 3].includes(s.lengths) &&
    (s.cue === 'auto' || s.cue === 'request' || s.cue === 'off') &&
    Array.isArray(s.walkers) &&
    s.walkers.length <= stageBounds.people &&
    Array.from(s.walkers).every(
      (w) =>
        object(w) &&
        typeof w.startTick === 'number' &&
        Number.isInteger(w.startTick) &&
        w.startTick >= 0 &&
        w.startTick <= stageBounds.lastTick &&
        typeof w.speed === 'number' &&
        w.speed >= stageBounds.slowest &&
        w.speed <= stageBounds.fastest
    )
  )
}
export function validMix(m: unknown): m is Pick<Mix, 'stages'> {
  return object(m) && Array.isArray(m.stages) && m.stages.length === 3 && Array.from(m.stages).every(validStage)
}
const fullLock = 0.58
function turnMarkerX(course: CourseId, vehicle: VehicleId) {
  if (courses[course].kind !== 'bay') return courses[course].cueX
  // A quarter turn shifts x by the rear axle offset plus its turning radius.
  const wheelbaseDifference = vehicles[vehicle].wheelbase - car.wheelbase
  return courses[course].cueX + wheelbaseDifference * (0.5 + 1 / Math.tan(fullLock))
}
export function condition(trigger: Trigger | Mix, step: number, course?: CourseId, vehicle: VehicleId = 'myvi') {
  if (!Number.isInteger(step) || step < 0 || step > 2) throw Error('Invalid practice step')
  if (typeof trigger === 'object' && !validMix(trigger)) throw Error('Invalid drill')
  // The three-point turn has no turn-in marker, no people crossing and no waiting car to hurry it.
  const rules: Stage =
    course && courses[course].kind === 'turn'
      ? { lengths: 3, cue: 'off', walkers: [] }
      : typeof trigger === 'object'
        ? trigger.stages[step]
        : {
            lengths: trigger === 'traffic' ? 3 - step : 3,
            cue: trigger === 'marker' ? cues[step] : trigger === 'pedestrian' ? 'auto' : 'off',
            walkers: trigger === 'pedestrian' ? walkerLadder[step] : []
          }
  return {
    lengths: rules.lengths,
    cue: rules.cue,
    walkers: rules.walkers,
    ...(course && { cueX: turnMarkerX(course, vehicle) })
  }
}
// Step 1: one person. Step 2: a second follows. Step 3: three people cross close together.
const walkerLadder: Walker[][] = [
  [{ startTick: 30, speed: 1.3 }],
  [
    { startTick: 30, speed: 1.3 },
    { startTick: 150, speed: 1.3 }
  ],
  [
    { startTick: 30, speed: 1.3 },
    { startTick: 75, speed: 1.15 },
    { startTick: 120, speed: 1 }
  ]
]
export const walkerRadius = 0.3
function crossing(course: CourseId, vehicle: VehicleId) {
  const { start, bounds, bay } = courses[course]
  const x = start.x - vehicles[vehicle].length / 2 - 1.2
  const fromZ = bounds.minZ + 0.5
  // On the parallel street they reach the pavement; at the market they stop at the stall line.
  const toZ = courses[course].kind === 'parallel' ? bounds.maxZ - 0.4 : bay.z - bay.length / 2 - 0.3
  return { x, fromZ, toZ }
}
/** Positions of the people on the road at a simulation tick. Pure, so replays repeat exactly. */
export function walkersAt(walkers: Walker[], clock: number, course: CourseId, vehicle: VehicleId) {
  const { x, fromZ, toZ } = crossing(course, vehicle)
  const people: { x: number; z: number }[] = []
  for (const w of walkers) {
    const walked = (clock - w.startTick) * tick * w.speed
    if (walked < 0 || fromZ + walked > toZ) continue
    people.push({ x, z: fromZ + walked })
  }
  return people
}
/** heading: direction of travel in road coordinates, atan2(dz, dx). walked: metres along the display path. */
export type WalkerPose = { x: number; z: number; heading: number; moving: boolean; walked: number }
// Metres of far pavement a person walks before stepping onto the road.
const lead = 1.2
/**
 * Where each person is drawn, by walker index, or null when off the map. Display only: collisions use walkersAt.
 * They walk from the far pavement across behind the car (the same line as walkersAt), then up onto the near
 * pavement on the street, or along the stall line at the market, and away until they leave the map.
 */
export function walkerPoses(walkers: Walker[], clock: number, course: CourseId, vehicle: VehicleId) {
  const { x, fromZ, toZ } = crossing(course, vehicle)
  const { bounds, bay } = courses[course]
  const kerbZ = courses[course].kind === 'parallel' ? bounds.maxZ + 0.6 : toZ
  const across = kerbZ - fromZ + lead
  return walkers.map((w, i): WalkerPose | null => {
    const road = (clock - w.startTick) * tick * w.speed,
      walked = road + lead
    if (walked < 0) return null
    if (walked <= across) return { x, z: fromZ + road, heading: Math.PI / 2, moving: true, walked }
    // On the street they alternate directions; at the market they walk away from the bay.
    const away = courses[course].kind === 'parallel' ? (i % 2 ? -1 : 1) : Math.sign(x - bay.x) || 1
    const along = x + away * (walked - across)
    if (Math.abs(along) > bounds.maxX + 3) return null
    return { x: along, z: kerbZ, heading: away > 0 ? 0 : Math.PI, moving: true, walked }
  })
}
/** Tick after which every person has left the road. */
export function walkersClear(walkers: Walker[], course: CourseId, vehicle: VehicleId) {
  const { fromZ, toZ } = crossing(course, vehicle)
  return Math.max(0, ...walkers.map((w) => w.startTick + Math.ceil((toZ - fromZ) / (w.speed * tick))))
}
function touchesPerson(p: Pose, body: Footprint, people: { x: number; z: number }[], margin: number) {
  const [fx, fz] = forward(p.heading),
    [sx, sz] = side(p.heading)
  return people.some(({ x, z }) => {
    const dx = x - p.x,
      dz = z - p.z
    return (
      Math.abs(dx * fx + dz * fz) <= body.length / 2 + walkerRadius + margin &&
      Math.abs(dx * sx + dz * sz) <= body.width / 2 + walkerRadius + margin
    )
  })
}
export type State = Pose & {
  course: CourseId
  vehicle: VehicleId
  steering: number
  touches: number
  contact: string
  cueFired: boolean
  complete: boolean
  waitingX: number
  clock: number
  // Hill start only: ticks held still at the STOP line, the furthest x reached after first stopping
  // there (null before), and the furthest roll-back below it in metres.
  held: number
  stopX: number | null
  rollback: number
}
export function start(course: CourseId = 'parallel', vehicle: VehicleId = 'myvi'): State {
  return {
    ...courses[course].start,
    course,
    vehicle,
    steering: 0,
    touches: 0,
    contact: '',
    cueFired: false,
    complete: false,
    waitingX: courses[course].bay.x - 4 * vehicles[vehicle].length,
    clock: 0,
    held: 0,
    stopX: null,
    rollback: 0
  }
}
type Axis = [number, number]
const forward = (a: number): Axis => [Math.cos(a), Math.sin(a)]
const side = (a: number): Axis => [-Math.sin(a), Math.cos(a)]
type Footprint = { length: number; width: number }
function extent(a: number, [x, z]: Axis, body: Footprint) {
  return (
    (body.length * Math.abs(x * Math.cos(a) + z * Math.sin(a)) +
      body.width * Math.abs(-x * Math.sin(a) + z * Math.cos(a))) /
    2
  )
}
function overlaps(a: Pose, body: Footprint, b: Pose, margin: number) {
  return [forward(a.heading), side(a.heading), forward(b.heading), side(b.heading)].every(
    (axis) =>
      Math.abs((a.x - b.x) * axis[0] + (a.z - b.z) * axis[1]) <=
      extent(a.heading, axis, body) + extent(b.heading, axis, car) + margin
  )
}
export function obstacle(
  p: Pose & { course?: CourseId; vehicle?: VehicleId },
  waitingX: number,
  margin = 0,
  course: CourseId = p.course ?? 'parallel',
  vehicle: VehicleId = p.vehicle ?? 'myvi'
) {
  const { bounds, parked, waitingZ } = courses[course]
  const body = vehicles[vehicle]
  const dz = extent(p.heading, [0, 1], body) + margin
  if (p.z + dz >= bounds.maxZ || p.z - dz <= bounds.minZ) return 'kerb'
  const dx = extent(p.heading, [1, 0], body) + margin
  if (p.x + dx >= bounds.maxX || p.x - dx <= bounds.minX) return 'street end'
  if (parked.some((other) => overlaps(p, body, other, margin))) return 'parked car'
  if (overlaps(p, body, { x: waitingX, z: waitingZ, heading: 0 }, margin)) return 'waiting car'
  return ''
}
// A three-point turn ends facing back (within 12 degrees of the reverse heading) between the kerbs.
export const turnTolerance = (12 * Math.PI) / 180
function inGoal(pose: Pose, course: CourseId, vehicle: VehicleId) {
  const { bay, bounds, kind } = courses[course]
  if (kind === 'turn') {
    const dz = extent(pose.heading, [0, 1], vehicles[vehicle])
    return Math.cos(pose.heading) <= -Math.cos(turnTolerance) && pose.z + dz < bounds.maxZ && pose.z - dz > bounds.minZ
  }
  const angle = pose.heading - bay.heading
  if (Math.abs(Math.sin(angle)) >= 0.09 || Math.cos(angle) <= 0) return false
  // The original Myvi lesson uses the centre marker for its measured stopping frame.
  if (courses[course].kind === 'parallel' && vehicle === 'myvi') return Math.abs(pose.x - bay.x) < 1.05 && pose.z > 1.48
  // Project the body onto both bay axes so every corner clears the painted box.
  const fits = (axis: Axis, size: number) => {
    const offset = (pose.x - bay.x) * axis[0] + (pose.z - bay.z) * axis[1]
    return Math.abs(offset) + extent(pose.heading, axis, vehicles[vehicle]) <= size / 2
  }
  return fits(forward(bay.heading), bay.length) && fits(side(bay.heading), bay.width)
}
export function advance(
  s: State,
  drive: number,
  steer: number,
  setting: ReturnType<typeof condition>,
  hint = false
): State {
  if (s.complete) return s
  const layout = courses[s.course]
  const body = vehicles[s.vehicle]
  const target = fullLock * steer
  const steering = s.steering + Math.max(-0.035, Math.min(0.035, target - s.steering))
  const distance = drive * 1.6 * tick
  const yaw = (-distance * Math.tan(steering)) / body.wheelbase
  // Move the rear axle, then reconstruct the centre used by the car mesh and collider.
  const rearOffset = body.wheelbase / 2
  const heading = s.heading + yaw
  const next = {
    heading,
    x: s.x + distance * Math.cos(s.heading + yaw / 2) + rearOffset * (Math.cos(heading) - Math.cos(s.heading)),
    z: s.z + distance * Math.sin(s.heading + yaw / 2) + rearOffset * (Math.sin(heading) - Math.sin(s.heading))
  }
  const desiredX = layout.bay.x - (setting.lengths + 1) * body.length
  const creepX = Math.min(desiredX, s.waitingX + 0.7 * tick)
  const waitingX = overlaps(s, body, { x: creepX, z: layout.waitingZ, heading: 0 }, 0.12) ? s.waitingX : creepX
  const clock = s.clock + 1
  const people = setting.walkers.length ? walkersAt(setting.walkers, clock, s.course, s.vehicle) : []
  // A person counts only when the car moves into them; a stopped car is never blamed.
  const hit =
    obstacle(next, waitingX, 0, s.course, s.vehicle) ||
    (distance !== 0 && touchesPerson(next, body, people, 0) ? 'pedestrian' : '')
  const pose = hit ? { x: s.x, z: s.z, heading: s.heading } : next
  const still =
    s.contact === 'pedestrian'
      ? touchesPerson(pose, body, people, 0.03)
      : !!s.contact && obstacle(pose, waitingX, 0.03, s.course, s.vehicle) === s.contact
  const contact = hit || (still ? s.contact : '')
  // Parallel parks complete on any tick, bays while reversing, a turn only once the car has stopped,
  // and a hill start once held at the STOP line and over the FINISH line without rolling back too far.
  const hillStart = hillProgress(s, pose, body.length)
  const complete =
    !contact &&
    (layout.kind === 'hill'
      ? hillStart.held >= hillRules.holdTicks &&
        pose.x + (Math.cos(pose.heading) * body.length) / 2 >= hill.finishX &&
        hillStart.rollback <= hillRules.rollbackLimit
      : (layout.kind === 'parallel' || (layout.kind === 'turn' ? drive === 0 : drive < 0)) &&
        inGoal(pose, s.course, s.vehicle))
  const cueX = setting.cueX ?? turnMarkerX(s.course, s.vehicle)
  return {
    ...pose,
    course: s.course,
    vehicle: s.vehicle,
    steering,
    waitingX,
    clock,
    contact,
    complete,
    ...hillStart,
    touches: s.touches + Number(hit === 'kerb' && s.contact !== 'kerb'),
    cueFired:
      s.cueFired || (drive < 0 && pose.x <= cueX && (setting.cue === 'auto' || (setting.cue === 'request' && hint)))
  }
}
// The hill start's stop, hold and roll-back, from the poses alone, so replays repeat exactly.
function hillProgress(s: State, pose: Pose, length: number) {
  if (courses[s.course].kind !== 'hill') return { held: s.held, stopX: s.stopX, rollback: s.rollback }
  const front = pose.x + (Math.cos(pose.heading) * length) / 2
  const still = pose.x === s.x && pose.z === s.z
  const atLine = Math.abs(front - hill.stopX) <= hillRules.stopWindow
  const held = s.held >= hillRules.holdTicks ? s.held : still && atLine ? s.held + 1 : 0
  const first = s.stopX === null && still && atLine
  const stopX = first ? pose.x : s.stopX === null ? null : Math.max(s.stopX, pose.x)
  const rollback = stopX === null ? 0 : Math.max(s.rollback, stopX - pose.x)
  return { held, stopX, rollback }
}

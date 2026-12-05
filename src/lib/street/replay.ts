import { advance, condition, start, walkersClear, type Mix, type State, type Trigger, type Pose } from './simulation'
import type { CourseId, VehicleId } from './courses'
// clock: simulation ticks since reset, so a replay can place people crossing at the same moment.
export type Frame = Pose & { frame: number; drive: number; steer: number; waitingX: number; clock?: number }
export type Attempt = {
  course: CourseId
  vehicle: VehicleId
  frames: Frame[]
  touches: number
  contact: string
  contacts: string[]
  complete: boolean
  turnX: number | null
}
export function begin(course: CourseId = 'parallel', vehicle: VehicleId = 'myvi'): Attempt {
  return {
    course,
    vehicle,
    frames: [{ ...start(course, vehicle), frame: 0, drive: 0, steer: 0 }],
    touches: 0,
    contact: '',
    contacts: [],
    complete: false,
    turnX: null
  }
}
export function record(a: Attempt, s: State, frame: number, drive: number, steer: number) {
  const last = a.frames[a.frames.length - 1]
  if (a.turnX === null && drive < 0 && Math.abs(s.steering) > 0.05) a.turnX = s.x
  if (
    s.x !== last.x ||
    s.z !== last.z ||
    s.heading !== last.heading ||
    (drive === 0 && s.waitingX !== last.waitingX) ||
    drive !== last.drive ||
    steer !== last.steer
  ) {
    a.frames.push({ frame, x: s.x, z: s.z, heading: s.heading, waitingX: s.waitingX, drive, steer, clock: s.clock })
  }
  a.touches = s.touches
  a.complete = s.complete
  if (s.contact && s.contact !== a.contact) {
    a.contact = s.contact
    if (!a.contacts.includes(s.contact)) a.contacts.push(s.contact)
  }
}
// Steering segments use the same 60 Hz reverse input as a held keyboard or phone control.
// Parallel: align, turn in, countersteer. Reverse bay: align, quarter turn.
const referenceTicks = {
  myvi: { parallel: [8, 96, 108], 'reverse-bay': [21, 227] },
  sedan: { parallel: [8, 104, 111], 'reverse-bay': [10, 240] },
  mpv: { parallel: [7, 104, 116], 'reverse-bay': [4, 250] }
} satisfies Record<VehicleId, { parallel: [number, number, number]; 'reverse-bay': [number, number] }>

function manoeuvre(course: CourseId, vehicle: VehicleId, exampleFault: boolean): [ticks: number, steer: number][] {
  if (course === 'reverse-bay') {
    if (exampleFault)
      return [
        [205, -1],
        [240, 0]
      ]
    const [align, turn] = referenceTicks[vehicle][course]
    return [
      [align, 0],
      [turn, -1],
      [180, 0]
    ]
  }
  if (exampleFault) return [[230, -1]]
  const [align, turn, countersteer] = referenceTicks[vehicle][course]
  return [
    [align, 0],
    [turn, -1],
    [countersteer, 1],
    [40, 0]
  ]
}
export function replay(
  trigger: Trigger | Mix,
  step: number,
  exampleFault = false,
  course: CourseId = 'parallel',
  vehicle: VehicleId = 'myvi'
) {
  let s = start(course, vehicle),
    frame = 0
  const track = begin(course, vehicle),
    setting = condition(trigger, step, course, vehicle)
  // With people crossing, the reference waits for the road to clear before reversing.
  const wait = setting.walkers.length ? walkersClear(setting.walkers, course, vehicle) + 20 : 0
  for (let i = 0; i < wait && !exampleFault; i++) {
    s = advance(s, 0, 0, setting)
    record(track, s, ++frame, 0, 0)
  }
  for (const [length, steer] of manoeuvre(course, vehicle, exampleFault))
    for (let i = 0; i < length; i++) {
      s = advance(s, -1, steer, setting)
      record(track, s, ++frame, -1, steer)
      if (s.complete || s.contact) return track
    }
  return track
}
export function turnError(actual: Attempt, reference: Attempt) {
  if (actual.course !== reference.course || actual.vehicle !== reference.vehicle) return null
  return actual.turnX === null || reference.turnX === null ? null : reference.turnX - actual.turnX
}

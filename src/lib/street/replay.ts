import { advance, condition, start, walkersClear, type Mix, type State, type Trigger, type Pose } from './simulation'
import { courses, hill, vehicles, type CourseId, type VehicleId } from './courses'
import { hillDrive } from './hill'
import { threePointSegments, type TurnTicks } from './three-point'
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
  // Hill start only: the furthest roll-back after first stopping at the STOP line, in metres.
  rollback?: number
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
  if (courses[s.course].kind === 'hill') a.rollback = s.rollback
  if (s.contact && s.contact !== a.contact) {
    a.contact = s.contact
    if (!a.contacts.includes(s.contact)) a.contacts.push(s.contact)
  }
}
// Steering segments use the same 60 Hz reverse input as a held keyboard or phone control.
// Parallel: align, turn in, countersteer. Reverse bay: align, quarter turn.
// The training range shares the parallel street's geometry, so it shares its ticks.
const referenceTicks = {
  myvi: { parallel: [8, 96, 108], 'reverse-bay': [21, 227], 'training-range': [8, 96, 108] },
  sedan: { parallel: [8, 104, 111], 'reverse-bay': [10, 240], 'training-range': [8, 104, 111] },
  mpv: { parallel: [7, 104, 116], 'reverse-bay': [4, 250], 'training-range': [7, 104, 116] }
} satisfies Record<
  VehicleId,
  { parallel: [number, number, number]; 'reverse-bay': [number, number]; 'training-range': [number, number, number] }
>

// Three-point turn: forward on right lock, reverse on left lock, forward on right lock, straighten.
// Found by solveThreePoint() in three-point.ts; three-point.test.ts checks the solver still finds them.
export const turnTicks = {
  myvi: [180, 100, 235, 20],
  sedan: [195, 102, 243, 20],
  mpv: [202, 108, 250, 20]
} satisfies Record<VehicleId, TurnTicks>

type Segment = [ticks: number, steer: number, drive?: number]

function manoeuvre(course: CourseId, vehicle: VehicleId, exampleFault: boolean): Segment[] {
  // The example fault holds right lock forward until the far kerb.
  if (course === 'range-three-point') return exampleFault ? [[400, 1, 1]] : threePointSegments(turnTicks[vehicle])
  if (course === 'range-hill') return []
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
// Calibrated separately from the measured reference, in 60 Hz input ticks.
// Parallel: align, turn in, countersteer, straighten, pull forward to centre.
// Reverse bay: align, quarter turn, straighten and reverse to the bay centre.
const demonstrationTicks = {
  myvi: { parallel: [8, 98, 115, 17, 21], 'reverse-bay': [23, 226, 140], 'training-range': [8, 98, 115, 17, 21] },
  sedan: { parallel: [7, 101, 118, 17, 26], 'reverse-bay': [12, 238, 135], 'training-range': [7, 101, 118, 17, 26] },
  mpv: { parallel: [7, 103, 119, 17, 30], 'reverse-bay': [4, 248, 130], 'training-range': [7, 103, 119, 17, 30] }
} satisfies Record<
  VehicleId,
  {
    parallel: [number, number, number, number, number]
    'reverse-bay': [number, number, number]
    'training-range': [number, number, number, number, number]
  }
>

function teachingManoeuvre(course: CourseId, vehicle: VehicleId): Segment[] {
  if (course === 'range-three-point') return threePointSegments(turnTicks[vehicle])
  if (course === 'range-hill') return []
  if (course === 'reverse-bay') {
    const [align, turn, straighten] = demonstrationTicks[vehicle][course]
    return [
      [align, 0],
      [turn, -1],
      [straighten, 0]
    ]
  }
  const [align, turn, countersteer, straighten, centre] = demonstrationTicks[vehicle][course]
  return [
    [align, 0],
    [turn, -1],
    [countersteer, 1],
    [straighten, 0],
    [centre, 0, 1]
  ]
}

function simulate(
  trigger: Trigger | Mix,
  step: number,
  course: CourseId,
  vehicle: VehicleId,
  segments: Segment[],
  options: { waitForCrossing: boolean; stopOnPass: boolean }
) {
  let s = start(course, vehicle),
    frame = 0
  const track = begin(course, vehicle),
    setting = condition(trigger, step, course, vehicle)
  // Correct examples wait for the road to clear before reversing.
  const wait = setting.walkers.length ? walkersClear(setting.walkers, course, vehicle) + 20 : 0
  for (let i = 0; i < wait && options.waitForCrossing; i++) {
    s = advance(s, 0, 0, setting)
    record(track, s, ++frame, 0, 0)
  }
  for (const [length, steer, drive = -1] of segments)
    for (let i = 0; i < length; i++) {
      // Only the teaching motion continues beyond a scoring pass. Clear the
      // freeze before advancing; let physics determine completion and contacts.
      if (!options.stopOnPass && s.complete) s = { ...s, complete: false }
      s = advance(s, drive, steer, setting)
      record(track, s, ++frame, drive, steer)
      if (s.contact || (options.stopOnPass && s.complete)) return track
    }
  return track
}

// The hill start reference: drive up to the STOP line, brake, hold, then accelerate over the FINISH line.
// The pedals go through the same hill ramp as the learner's, and the applied drive is recorded.
// The example fault releases the brake for a second before moving off, so the car rolls back.
function hillStart(trigger: Trigger | Mix, step: number, vehicle: VehicleId, exampleFault: boolean) {
  const setting = condition(trigger, step, 'range-hill', vehicle)
  const half = vehicles[vehicle].length / 2
  const track = begin('range-hill', vehicle)
  let s = start('range-hill', vehicle),
    frame = 0,
    applied = 0
  const drive = (target: number, braking: boolean) => {
    applied = hillDrive(applied, target, braking, s.x)
    s = advance(s, applied, 0, setting)
    record(track, s, ++frame, applied, 0)
  }
  while (s.x + half < hill.stopX - 0.35) drive(1, false)
  while (applied !== 0) drive(0, true)
  for (let i = 0; i < 75; i++) drive(0, true)
  if (exampleFault) for (let i = 0; i < 60; i++) drive(0, false)
  while (!s.complete && frame < 2400 && !(exampleFault && s.rollback > 0.3)) drive(1, false)
  return track
}

export function replay(
  trigger: Trigger | Mix,
  step: number,
  exampleFault = false,
  course: CourseId = 'parallel',
  vehicle: VehicleId = 'myvi'
) {
  if (courses[course].kind === 'hill') return hillStart(trigger, step, vehicle, exampleFault)
  return simulate(trigger, step, course, vehicle, manoeuvre(course, vehicle, exampleFault), {
    waitForCrossing: !exampleFault,
    stopOnPass: true
  })
}

export function demonstration(trigger: Trigger | Mix, step: number, course: CourseId, vehicle: VehicleId) {
  if (courses[course].kind === 'hill') return hillStart(trigger, step, vehicle, false)
  return simulate(trigger, step, course, vehicle, teachingManoeuvre(course, vehicle), {
    waitForCrossing: true,
    stopOnPass: false
  })
}

export function turnError(actual: Attempt, reference: Attempt) {
  if (actual.course !== reference.course || actual.vehicle !== reference.vehicle) return null
  return actual.turnX === null || reference.turnX === null ? null : reference.turnX - actual.turnX
}

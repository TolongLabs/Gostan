import type { CourseId, VehicleId } from '../street/courses'
import { replay, turnError, type Attempt } from '../street/replay'
import type { State, Trigger } from '../street/simulation'
import { kerbClearance } from './clearance'

export type CarSnapshot = {
  step: number
  trigger: Trigger
  course: CourseId
  vehicle: VehicleId
  moving: boolean
  kerbClearance: number
  lastContact: string | null
  turnOffset: number | null
}

export function captureSnapshot(input: {
  state: State
  track: Attempt
  trigger: Trigger
  step: number
  speedKmh: number
}): CarSnapshot {
  const { state, track, trigger, step, speedKmh } = input
  const { course, vehicle } = track
  const offset = turnError(track, replay(trigger, step, false, course, vehicle))
  return {
    step: step + 1,
    trigger,
    course,
    vehicle,
    moving: speedKmh !== 0,
    kerbClearance: Number(kerbClearance(state, course, vehicle).toFixed(2)),
    lastContact: state.contact || track.contacts.at(-1) || null,
    turnOffset: offset === null ? null : Number(offset.toFixed(2))
  }
}

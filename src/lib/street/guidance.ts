import { condition, type Cue, type State } from './simulation'
import { replay } from './replay'
import { courses, hill, type CourseId, type VehicleId } from './courses'

/** Road-wheel full lock (radians) and the steering-wheel turn it takes: one and a quarter turns. */
export const fullLock = 0.58
export const wheelTurn = 450

export type Phase = 'align' | 'turn' | 'counter' | 'straighten'
export type Guidance = { phase: Phase; targetDegrees: number; text: string }

/** Steering-wheel angle in degrees, the same value the cockpit wheel turns. Negative is left. */
export function wheelDegrees(steering: number) {
  return (steering / fullLock) * wheelTurn
}

type Marks = { cueX: number; heading: number; z: number }
const cache = new Map<string, Marks>()

// Where the clean reference park changes the wheel: the heading and depth at which the
// countersteer starts (parallel) or the wheel straightens (reverse bay).
function marks(course: CourseId, vehicle: VehicleId): Marks {
  const key = course + ':' + vehicle
  const hit = cache.get(key)
  if (hit) return hit
  const frames = replay('traffic', 0, false, course, vehicle).frames
  const turnAt = frames.findIndex((f) => f.steer === -1)
  const change = frames.findIndex((f, i) => i > turnAt && f.steer !== -1)
  const at = frames[change > 0 ? change - 1 : frames.length - 1]
  const result = { cueX: condition('traffic', 0, course, vehicle).cueX ?? 0, heading: Math.abs(at.heading), z: at.z }
  cache.set(key, result)
  return result
}

/**
 * Whether to show the target and instruction. They are hidden only while the drill tests the
 * turn marker (the marker ladder, or a composed drill that takes the cue away): then they follow
 * the turn cue, so they show with the automatic cue or while the learner holds H.
 */
export function showGuide(cue: Cue, testsTurnCue: boolean, hint: boolean) {
  return !testsTurnCue || cue === 'auto' || (cue === 'request' && hint)
}

const straight = 0.03
// The bay accepts a car within about 5° of parallel (simulation inGoal), so straighten the wheel there.
const parallel = 0.1
// The car's centre barely leaves its lane during the turn in; once it has moved this far toward
// the kerb, the countersteer has begun.
const deeper = 0.15

/** Which step of the reference park the learner is in, and where the wheel should be. Pure. */
export function guidance(state: Pick<State, 'x' | 'z' | 'heading' | 'course' | 'vehicle'>): Guidance {
  // The hill start needs no turn: keep the wheel straight and work the pedals.
  if (courses[state.course].kind === 'hill')
    return {
      phase: 'align',
      targetDegrees: 0,
      text: state.x < hill.stopX ? 'Wheel straight · stop at the STOP line' : 'Wheel straight · drive to the FINISH'
    }
  const m = marks(state.course, state.vehicle)
  const turned = Math.abs(state.heading)
  if (turned < straight && state.x > m.cueX)
    return { phase: 'align', targetDegrees: 0, text: 'Reverse straight · turn in at the marker' }
  if (state.course === 'reverse-bay') {
    if (turned < m.heading) return { phase: 'turn', targetDegrees: -wheelTurn, text: 'Turn the wheel full left (450°)' }
    return { phase: 'straighten', targetDegrees: 0, text: 'Straighten the wheel · reverse into the bay' }
  }
  if (turned < m.heading && state.z < m.z + deeper)
    return { phase: 'turn', targetDegrees: -wheelTurn, text: 'Turn the wheel full left (450°)' }
  if (turned >= parallel) return { phase: 'counter', targetDegrees: wheelTurn, text: 'Now full right to straighten' }
  return { phase: 'straighten', targetDegrees: 0, text: 'Straighten the wheel · stop when parallel' }
}

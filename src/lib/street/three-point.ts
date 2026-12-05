import { courses, vehicles, type CourseId, type VehicleId } from './courses'
import { advance, condition, start, turnTolerance } from './simulation'

/** Ticks for each move: forward on right lock, reverse on left lock, forward on right lock, then straighten. */
export type TurnTicks = [forward: number, reverse: number, around: number, straighten: number]
type Segment = [ticks: number, steer: number, drive: number]

/** The three moves as 60 Hz input segments, ending with one stopped tick so the turn can complete. */
export function threePointSegments([forward, reverse, around, straighten]: TurnTicks): Segment[] {
  return [
    [forward, 1, 1],
    [reverse, -1, -1],
    [around, 1, 1],
    [straighten, 0, 1],
    [1, 0, 0]
  ]
}

/** Runs the moves and reports whether they finish clean, the closest kerb clearance and the heading error. */
export function tryTurn(course: CourseId, vehicle: VehicleId, ticks: TurnTicks) {
  const setting = condition('traffic', 0, course, vehicle)
  const { bounds } = courses[course]
  const body = vehicles[vehicle]
  let s = start(course, vehicle),
    clearance = Infinity
  for (const [length, steer, drive] of threePointSegments(ticks))
    for (let i = 0; i < length; i++) {
      s = advance(s, drive, steer, setting)
      if (s.contact) return { complete: false, clearance: 0, error: Math.PI }
      const dz = (body.length * Math.abs(Math.sin(s.heading)) + body.width * Math.abs(Math.cos(s.heading))) / 2
      clearance = Math.min(clearance, bounds.maxZ - s.z - dz, s.z - dz - bounds.minZ)
      if (s.complete) break
    }
  return { complete: s.complete, clearance, error: Math.abs(Math.PI - Math.abs(s.heading % (2 * Math.PI))) }
}

// A clean turn that keeps the most room to both kerbs, among those that end within a third of the tolerance.
function score(result: ReturnType<typeof tryTurn>) {
  return result.complete && result.error < turnTolerance / 3 ? result.clearance - result.error / 10 : -Infinity
}

/**
 * Deterministic search for the reference three-point turn: a coarse grid over the three turning moves,
 * then a step-by-one refinement around the best, with a fixed straightening move.
 */
export function solveThreePoint(vehicle: VehicleId, course: CourseId = 'range-three-point'): TurnTicks {
  const straighten = 20
  let best: TurnTicks = [0, 0, 0, straighten],
    bestScore = -Infinity
  const consider = (ticks: TurnTicks) => {
    const value = score(tryTurn(course, vehicle, ticks))
    if (value > bestScore) {
      best = ticks
      bestScore = value
    }
  }
  for (let forward = 40; forward <= 300; forward += 10)
    for (let reverse = 40; reverse <= 300; reverse += 10)
      for (let around = 0; around <= 300; around += 10) consider([forward, reverse, around, straighten])
  if (bestScore === -Infinity) throw Error('No clean three-point turn for ' + vehicle)
  for (let pass = 0; pass < 2; pass++) {
    const [f, r, a] = best
    for (let df = -5; df <= 5; df++)
      for (let dr = -5; dr <= 5; dr++)
        for (let da = -5; da <= 5; da++) consider([f + df, r + dr, Math.max(0, a + da), straighten])
  }
  return best
}

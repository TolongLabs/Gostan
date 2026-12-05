import { tick } from './simulation'

// Drive is a fraction of full speed: advance() moves the car drive * 1.6 m/s.
export const fullSpeed = 1.6
// Rates in m/s²: build up to full speed in about 0.45 s, brake from it in about
// 0.4 s over about 0.3 m, and roll down to the creep on engine braking alone.
export const accelerate = 3.6
export const brake = 4
export const engineBrake = 1.5

const step = (rate: number) => (rate / fullSpeed) * tick

// The drive the car actually applies on the next tick as it moves toward the
// driver's target. A zero target is the brake. A target in the other direction
// brakes to a stop first, then builds up the other way. It never overshoots.
export function rampDrive(current: number, target: number): number {
  if (current !== 0 && Math.sign(target) !== Math.sign(current)) {
    const slowed = Math.abs(current) - step(brake)
    return slowed > 0 ? Math.sign(current) * slowed : 0
  }
  const gap = target - current
  const rate = Math.abs(target) < Math.abs(current) ? engineBrake : accelerate
  return Math.abs(gap) <= step(rate) ? target : current + Math.sign(gap) * step(rate)
}

import { accelerate, brake, fullSpeed, rampDrive } from './drive-ramp'
import { hill, hillRules } from './courses'
import { tick } from './simulation'

export { hill, hillRules }
// With no pedal on the slope the car rolls back, building to 0.6 m/s at 1 m/s².
export const rollSpeed = 0.6
export const rollAccel = 1
// The accelerator builds up a little slower on the slope than on the flat.
export const climb = 0.7 * accelerate

/** Road grade (rise over run) under a point on the lane. */
export function slopeAt(x: number) {
  return x > hill.foot && x < hill.foot + hill.length ? hill.grade : 0
}

/** Road height in metres above the flat run-up at a point on the lane. */
export function heightAt(x: number) {
  return Math.min(Math.max(x - hill.foot, 0), hill.length) * hill.grade
}

const step = (rate: number) => (rate / fullSpeed) * tick
function toward(current: number, target: number, rate: number) {
  const gap = target - current
  return Math.abs(gap) <= step(rate) ? target : current + Math.sign(gap) * step(rate)
}

/**
 * The drive applied on the next tick on the hill lane. Off the slope it is the usual ramp. On it, the
 * brake holds the car, the accelerator climbs, reverse rolls down as usual, and anything else (the
 * creep or no pedal) lets gravity roll the car back. The result is recorded, so replays repeat exactly.
 */
export function hillDrive(current: number, target: number, braking: boolean, x: number) {
  if (!slopeAt(x)) return rampDrive(current, target)
  if (braking) return rampDrive(current, 0)
  if (target < 0) return rampDrive(current, target)
  if (target > 0.5) return toward(current, target, current < 0 ? brake : climb)
  return toward(current, -rollSpeed / fullSpeed, rollAccel)
}

/** How far the car rolled back after it first stopped at the line, in whole centimetres. */
export function rollbackText(metres: number) {
  const cm = Math.round(metres * 100)
  return cm > hillRules.rollbackLimit * 100 ? `Rolled back ${cm} cm, over the 30 cm limit` : `Rolled back ${cm} cm`
}

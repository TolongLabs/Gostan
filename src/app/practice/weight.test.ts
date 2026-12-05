import { expect, it } from 'vitest'
import { level, settle } from './weight'

function run(speeds: number[], dt = 1 / 60) {
  let w = level()
  const pitches: number[] = []
  for (const v of speeds) {
    w = settle(w, v, dt)
    pitches.push(w.pitch)
  }
  return { w, pitches }
}

it('dips the nose when braking forward and settles back to level', () => {
  const { w, pitches } = run([...Array(60).fill(1.6), ...Array(90).fill(0)])
  const afterBrake = pitches.slice(60)
  expect(Math.max(...afterBrake)).toBeGreaterThan(0.02)
  expect(Math.max(...afterBrake)).toBeLessThanOrEqual(0.045)
  expect(w.pitch).toBe(0)
})

it('squats on take-off and lowers the tail when braking in reverse', () => {
  expect(Math.min(...run(Array(20).fill(1.6)).pitches)).toBeLessThan(-0.02)
  const reverse = run([...Array(60).fill(-1.6), ...Array(30).fill(0)]).pitches.slice(60)
  expect(Math.min(...reverse)).toBeLessThan(-0.02)
})

it('gives a smaller dip when braking from a creep', () => {
  const peak = (v: number) => Math.max(...run([...Array(60).fill(v), ...Array(60).fill(0)]).pitches.slice(60))
  expect(peak(0.5)).toBeGreaterThan(0.004)
  expect(peak(0.5)).toBeLessThan(peak(1.6))
})

it('is the same at 30 and 120 frames per second, within a small margin', () => {
  const at = (fps: number) => run([...Array(fps).fill(1.6), ...Array(Math.round(fps / 10)).fill(0)], 1 / fps).w.pitch
  expect(Math.abs(at(30) - at(120))).toBeLessThan(0.006)
})

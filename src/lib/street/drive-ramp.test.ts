import { describe, expect, it } from 'vitest'
import { fullSpeed, rampDrive } from './drive-ramp'
import { tick } from './simulation'

const creep = 0.5 / fullSpeed

// Runs the ramp toward a fixed target; returns every applied drive, ending once it settles.
function run(from: number, target: number) {
  const out = [from]
  while (out.length < 600 && out[out.length - 1] !== target) out.push(rampDrive(out[out.length - 1], target))
  return out
}

describe('rampDrive', () => {
  it('builds up from rest to full speed in about 0.45 s, the same both ways', () => {
    const seconds = (run(0, 1).length - 1) * tick
    expect(seconds).toBeGreaterThan(0.4)
    expect(seconds).toBeLessThan(0.5)
    expect(run(0, -1).map(Math.abs)).toEqual(run(0, 1))
  })

  it('brakes from full speed in about 0.4 s over about 0.3 m', () => {
    const drives = run(1, 0)
    const metres = drives.slice(1).reduce((sum, d) => sum + d * fullSpeed * tick, 0)
    expect((drives.length - 1) * tick).toBeCloseTo(0.4, 1)
    expect(metres).toBeGreaterThan(0.25)
    expect(metres).toBeLessThan(0.35)
  })

  it('eases down to the creep on release, not to a stop', () => {
    const drives = run(1, creep)
    expect(drives[1]).toBeGreaterThan(0.95)
    expect(drives.at(-1)).toBe(creep)
    expect(Math.min(...drives)).toBe(creep)
    // Engine braking is gentler than the brake.
    expect(drives.length).toBeGreaterThan(run(1, 0).length)
  })

  it('stops before it builds up the other way', () => {
    const drives = run(1, -1)
    const firstReverse = drives.findIndex((d) => d < 0)
    expect(drives[firstReverse - 1]).toBe(0)
    expect(drives.at(-1)).toBe(-1)
    expect(run(-creep, 1)).toContain(0)
  })

  it('never overshoots its target', () => {
    for (const [from, target] of [
      [0, 1],
      [0, -1],
      [1, creep],
      [-1, -creep],
      [1, 0],
      [-1, 0],
      [0, creep],
      [creep, -1]
    ]) {
      const drives = run(from, target)
      const low = Math.min(from, target, 0)
      const high = Math.max(from, target, 0)
      for (const d of drives) {
        expect(d).toBeGreaterThanOrEqual(low)
        expect(d).toBeLessThanOrEqual(high)
      }
      expect(drives.at(-1)).toBe(target)
    }
  })
})

import { describe, expect, it } from 'vitest'
import { courses, hill, hillRules, vehicles } from './courses'
import { climb, heightAt, hillDrive, rollAccel, rollbackText, rollSpeed, slopeAt } from './hill'
import { accelerate, fullSpeed, rampDrive } from './drive-ramp'
import { demonstration, replay } from './replay'
import { advance, condition, start, tick, type State } from './simulation'
import { guidance } from './guidance'
import { fixedStages } from './compose'

const onSlope = hill.foot + hill.length / 2

describe('hill lane', () => {
  it('is flat, then an 11% slope 12 m long, then flat on top', () => {
    expect(slopeAt(hill.foot - 1)).toBe(0)
    expect(slopeAt(onSlope)).toBeCloseTo(0.11)
    expect(slopeAt(hill.foot + hill.length + 1)).toBe(0)
    expect(heightAt(hill.foot - 5)).toBe(0)
    expect(heightAt(hill.foot + hill.length + 5)).toBeCloseTo(1.32)
    expect(hill.stopX).toBeGreaterThan(hill.foot)
    expect(hill.stopX).toBeLessThan(hill.foot + hill.length)
    expect(heightAt(hill.finishX)).toBeCloseTo(1.32)
  })
})

describe('roll-back in the ramp layer', () => {
  it('rolls back with no pedal, building to 0.6 m/s at about 1 m/s²', () => {
    let drive = 0
    for (let i = 0; i < 30; i++) drive = hillDrive(drive, 0, false, onSlope)
    // Half a second at 1 m/s² is 0.5 m/s back.
    expect(drive * fullSpeed).toBeCloseTo(-0.5, 2)
    for (let i = 0; i < 120; i++) drive = hillDrive(drive, 0, false, onSlope)
    expect(drive * fullSpeed).toBeCloseTo(-rollSpeed, 6)
    expect(rollAccel).toBe(1)
  })

  it('also rolls back on the creep, but not on the flat', () => {
    expect(hillDrive(0, 0.3125, false, onSlope)).toBeLessThan(0)
    expect(hillDrive(0, 0.3125, false, hill.foot - 1)).toBeGreaterThan(0)
    expect(hillDrive(0, 0, false, hill.foot - 1)).toBe(0)
  })

  it('holds still on the brake', () => {
    let drive = -0.2
    for (let i = 0; i < 60; i++) drive = hillDrive(drive, 0, true, onSlope)
    expect(drive).toBe(0)
    expect(hillDrive(0, 1, true, onSlope)).toBe(0)
  })

  it('climbs on the accelerator, a little slower than on the flat', () => {
    expect(climb).toBeLessThan(accelerate)
    expect(hillDrive(0, 1, false, onSlope)).toBeGreaterThan(0)
    expect(hillDrive(0, 1, false, onSlope)).toBeLessThan(rampDrive(0, 1))
    expect(hillDrive(0, 1, false, hill.foot - 1)).toBe(rampDrive(0, 1))
  })

  it('keeps advance() flat: the recorded drive alone repeats the motion', () => {
    const setting = condition('traffic', 0, 'range-hill')
    let a: State = { ...start('range-hill'), x: onSlope }
    let b = a
    let drive = 0
    for (let i = 0; i < 90; i++) {
      drive = hillDrive(drive, 0, false, a.x)
      a = advance(a, drive, 0, setting)
      b = advance(b, drive, 0, setting)
    }
    expect(a.x).toBe(b.x)
    expect(a.x).toBeLessThan(onSlope)
  })
})

describe('hill goal', () => {
  const setting = condition('traffic', 0, 'range-hill')
  const half = vehicles.myvi.length / 2
  const atLine = (): State => ({ ...start('range-hill'), x: hill.stopX - half })

  it('measures the roll-back from the first stop at the line', () => {
    let s = atLine()
    for (let i = 0; i < 70; i++) s = advance(s, 0, 0, setting)
    expect(s.held).toBeGreaterThanOrEqual(hillRules.holdTicks)
    expect(s.stopX).toBe(hill.stopX - half)
    for (let i = 0; i < 30; i++) s = advance(s, -0.25, 0, setting)
    expect(s.rollback).toBeCloseTo(30 * 0.25 * 1.6 * tick, 9)
  })

  it('passes over the FINISH line only after a held stop and a small roll-back', () => {
    let s: State = { ...start('range-hill'), x: hill.finishX - half - 0.05 }
    for (let i = 0; i < 10; i++) s = advance(s, 1, 0, setting)
    expect(s.complete).toBe(false)

    s = atLine()
    for (let i = 0; i < 60; i++) s = advance(s, 0, 0, setting)
    for (let i = 0; i < 1000 && !s.complete; i++) s = advance(s, 1, 0, setting)
    expect(s).toMatchObject({ complete: true, rollback: 0 })
  })

  it('fails a roll-back over 30 cm', () => {
    let s = atLine()
    for (let i = 0; i < 60; i++) s = advance(s, 0, 0, setting)
    for (let i = 0; i < 40; i++) s = advance(s, -0.375, 0, setting)
    expect(s.rollback).toBeGreaterThan(hillRules.rollbackLimit)
    for (let i = 0; i < 1000 && !s.complete; i++) s = advance(s, 1, 0, setting)
    expect(s.complete).toBe(false)
  })

  it('reports the roll-back in centimetres', () => {
    expect(rollbackText(0.12)).toBe('Rolled back 12 cm')
    expect(rollbackText(0.45)).toBe('Rolled back 45 cm, over the 30 cm limit')
    expect(rollbackText(0.3)).toBe('Rolled back 30 cm')
  })

  it('shows straight-wheel hill text in the steering guide', () => {
    expect(guidance(start('range-hill')).text).toMatch(/STOP line/)
  })
})

const triggers = [
  'traffic',
  'marker',
  'pedestrian',
  { stages: fixedStages({ people: true, waitingCar: true, turnCue: true }) }
] as const

describe.each(['myvi', 'sedan', 'mpv'] as const)('hill start reference for the %s', (vehicle) => {
  it('stops at the line, holds, and finishes clean on every ladder step; replays repeat', () => {
    for (const trigger of triggers)
      for (const step of [0, 1, 2]) {
        const reference = replay(trigger, step, false, 'range-hill', vehicle)
        expect(reference).toMatchObject({ course: 'range-hill', vehicle, complete: true, touches: 0, contacts: [] })
        expect(reference.rollback).toBeLessThanOrEqual(hillRules.rollbackLimit)
        expect(reference.frames[0]).toMatchObject(courses['range-hill'].start)
        expect(demonstration(trigger, step, 'range-hill', vehicle)).toEqual(reference)

        let actual = start('range-hill', vehicle)
        const setting = condition(trigger, step, 'range-hill', vehicle)
        for (const frame of reference.frames.slice(1)) {
          while (actual.clock + 1 < frame.frame) actual = advance(actual, 0, 0, setting)
          actual = advance(actual, frame.drive, frame.steer, setting)
          const { x, z, heading } = actual
          expect(frame).toMatchObject({ x, z, heading })
        }
        expect(actual.complete).toBe(true)
        expect(actual.held).toBeGreaterThanOrEqual(hillRules.holdTicks)
      }
  })

  it('the example fault rolls back over the limit and does not finish', () => {
    const example = replay('traffic', 0, true, 'range-hill', vehicle)
    expect(example.complete).toBe(false)
    expect(example.rollback).toBeGreaterThan(hillRules.rollbackLimit)
  })
})

describe('hill start coach review', () => {
  it('reports the roll-back in centimetres against the 30 cm limit', async () => {
    const { summarise, offlineReview, checkReview } = await import('../coach/review')
    const reference = replay('traffic', 0, false, 'range-hill', 'myvi')
    const clean = summarise(reference, reference, 'traffic', 0)
    expect(clean).toMatchObject({ outcome: 'clean', rollback: 0 })
    expect(offlineReview(clean, 'en').wrong).toBe('Rolled back 0 cm.')
    const example = replay('traffic', 0, true, 'range-hill', 'myvi')
    const over = summarise(example, reference, 'traffic', 0)
    const lines = offlineReview(over, 'en')
    expect(lines.wrong).toBe(`Rolled back ${over.rollback} cm, over the 30 cm limit.`)
    expect(checkReview(lines, over)).toBeNull()
    expect(checkReview(offlineReview(over, 'ms'), over)).toBeNull()
  })
})

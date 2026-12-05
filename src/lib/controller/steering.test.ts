import { describe, expect, it } from 'vitest'
import { TiltSteering } from './steering'

// DeviceOrientation uses Z-X-Y Euler angles. Keep the screen at a fixed lean
// (65° above horizontal) and rotate in its plane. Gamma stays within ±90°.
function sample(roll: number) {
  const radians = (roll * Math.PI) / 180
  const projection = Math.sin((65 * Math.PI) / 180)
  return {
    beta: (Math.asin(projection * Math.cos(radians)) * 180) / Math.PI,
    gamma: (Math.atan2(projection * Math.sin(radians), Math.cos((65 * Math.PI) / 180)) * 180) / Math.PI
  }
}

function turn(steering: TiltSteering, roll: number) {
  const { beta, gamma } = sample(roll)
  return steering.update(beta, gamma)!
}

describe('tilt steering', () => {
  it.each([90, -90, 0, 180])('steers clockwise and anticlockwise from a %s° neutral', (neutral) => {
    const steering = new TiltSteering()
    expect(turn(steering, neutral)).toEqual({ degrees: 0, steer: 0 })
    expect(turn(steering, neutral + 10).steer).toBeCloseTo(0.5)
    expect(turn(steering, neutral - 10).steer).toBeCloseTo(-0.5)
    expect(turn(steering, neutral).steer).toBeCloseTo(0)
  })

  it.each([90, -90])('holds both locks beyond 90° and returns through neutral in landscape %s', (neutral) => {
    const steering = new TiltSteering()
    turn(steering, neutral)
    for (const direction of [1, -1]) {
      for (const delta of [25, 70, 105, 150, 200, 250, 200, 150, 105, 70, 25]) {
        const result = turn(steering, neutral + direction * delta)
        expect(result.degrees).toBeCloseTo(direction * delta)
        expect(result.steer).toBe(direction)
      }
      expect(turn(steering, neutral + direction * 10).steer).toBeCloseTo(direction * 0.5)
      expect(turn(steering, neutral).steer).toBeCloseTo(0)
    }
  })

  it('calibrates at the first usable angle and re-centres at the most recent usable angle', () => {
    const steering = new TiltSteering()
    steering.recentre()
    expect(turn(steering, 115)).toEqual({ degrees: 0, steer: 0 })
    expect(turn(steering, 135).steer).toBeCloseTo(1)
    steering.recentre()
    expect(turn(steering, 135)).toEqual({ degrees: 0, steer: 0 })
    expect(turn(steering, 125).steer).toBeCloseTo(-0.5)
    expect(turn(steering, 135).steer).toBeCloseTo(0)
  })

  it('unwraps both crossings of ±180° relative to calibration', () => {
    const steering = new TiltSteering()
    turn(steering, 175)
    expect(turn(steering, -175).degrees).toBeCloseTo(10)
    expect(turn(steering, 175).degrees).toBeCloseTo(0)
    expect(turn(steering, -179).degrees).toBeCloseTo(6)
    steering.recentre()
    expect(turn(steering, 171).degrees).toBeCloseTo(-10)
    expect(turn(steering, -179).degrees).toBeCloseTo(0)
  })

  it('does not change roll when the phone leans past vertical', () => {
    const steering = new TiltSteering()
    turn(steering, 90)
    const { beta, gamma } = sample(120)
    // Lean the screen away instead of towards the viewer, preserving the
    // projected gravity vector. This is a different, valid Euler branch.
    expect(steering.update(-180 - beta, -gamma)?.degrees).toBeCloseTo(30)
    expect(turn(steering, 120).degrees).toBeCloseTo(30)
    expect(turn(steering, 90).steer).toBe(0)
  })

  it('ignores missing, non-finite and nearly flat samples without losing calibration', () => {
    const steering = new TiltSteering()
    const invalid = [
      [null, 30],
      [30, null],
      [NaN, 30],
      [30, Infinity],
      [0, 0],
      [1, -1],
      [180, 0]
    ] as const
    for (const [beta, gamma] of invalid) expect(steering.update(beta, gamma)).toBeNull()
    expect(turn(steering, 90)).toEqual({ degrees: 0, steer: 0 })
    expect(turn(steering, 120).steer).toBe(1)
    for (const [beta, gamma] of invalid) expect(steering.update(beta, gamma)).toBeNull()
    expect(turn(steering, 125).steer).toBe(1)
    expect(turn(steering, 90).steer).toBe(0)
    turn(steering, 120)
    expect(steering.update(0, 0)).toBeNull()
    steering.recentre()
    expect(turn(steering, 120).steer).toBe(0)
  })
})

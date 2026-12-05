import { describe, expect, it } from 'vitest'
import { initialSteeringHaptics, leverHaptic, steeringHaptic } from './haptics'

const enabled = { enabled: true, paused: false, reducedMotion: false }

function steeringCues(samples: number[], settings = enabled) {
  let state = initialSteeringHaptics()
  return samples.map((steer) => {
    const result = steeringHaptic(state, steer, settings)
    state = result.state
    return result.pattern
  })
}

describe('controller haptics', () => {
  it('taps once on reaching or crossing centre, not on leaving it', () => {
    expect(steeringCues([0, 0.5, 0, 0, -0.5, 0.5])).toEqual([null, null, 10, null, null, 10])
  })

  it('re-arms the centre tap only after leaving the deadband', () => {
    expect(steeringCues([0.5, 0, 0.01, -0.01, 0, -0.1, 0])).toEqual([null, 10, null, null, null, null, 10])
  })

  it.each([1, -1])('taps once at lock %s and re-arms after leaving it', (side) => {
    expect(steeringCues([0.99, 1, 1, 0.98, 1, 0.85, 1].map((value) => value * side))).toEqual([
      null,
      30,
      null,
      null,
      null,
      null,
      30
    ])
  })

  it('taps only when the lever actually changes', () => {
    expect(leverHaptic(-1, 1, enabled)).toBe(15)
    expect(leverHaptic(1, -1, enabled)).toBe(15)
    expect(leverHaptic(1, 1, enabled)).toBeNull()
  })

  it.each([{ paused: true }, { enabled: false }, { reducedMotion: true }])('suppresses cues with %o', (settings) => {
    const options = { ...enabled, ...settings }
    expect(steeringCues([0.5, 0, -1], options)).toEqual([null, null, null])
    expect(leverHaptic(-1, 1, options)).toBeNull()
  })

  it('does not replay a lock reached while paused on resume', () => {
    const paused = steeringHaptic(initialSteeringHaptics(), 1, { ...enabled, paused: true })
    expect(steeringHaptic(paused.state, 1, enabled).pattern).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { guidance, showGuide, wheelDegrees } from './guidance'
import { replay } from './replay'
import { start } from './simulation'
import type { CourseId, VehicleId } from './courses'

function phases(course: CourseId, vehicle: VehicleId) {
  const frames = replay('traffic', 0, false, course, vehicle).frames.slice(1)
  return frames.map((f) => ({ steer: f.steer, ...guidance({ ...f, course, vehicle }) }))
}
function order(list: { phase: string }[]) {
  return list.map((p) => p.phase).filter((p, i, all) => p !== all[i - 1])
}

describe('steering guidance', () => {
  it('maps the steering value to wheel degrees, full lock to 450', () => {
    expect(wheelDegrees(-0.58)).toBeCloseTo(-450)
    expect(wheelDegrees(0.29)).toBeCloseTo(225)
  })

  it('always guides a drill that does not test the turn cue', () => {
    for (const cue of ['auto', 'request', 'off'] as const) expect(showGuide(cue, false, false)).toBe(true)
  })

  it('follows the turn cue when the drill tests it', () => {
    expect(showGuide('auto', true, false)).toBe(true)
    expect(showGuide('request', true, true)).toBe(true)
    expect(showGuide('request', true, false)).toBe(false)
    expect(showGuide('off', true, true)).toBe(false)
  })

  it('starts by asking for a straight reverse to the marker', () => {
    const g = guidance(start('parallel', 'myvi'))
    expect(g).toEqual({ phase: 'align', targetDegrees: 0, text: 'Reverse straight · turn in at the marker' })
  })

  for (const vehicle of ['myvi', 'sedan', 'mpv'] as const) {
    it('follows the reference parallel park in order for the ' + vehicle, () => {
      const list = phases('parallel', vehicle)
      expect(order(list)).toEqual(['align', 'turn', 'counter', 'straighten'])
      // Most reference frames hold the wheel where the guide says.
      const target = { align: 0, turn: -1, counter: 1, straighten: 0 } as const
      const agree = list.filter((p) => p.steer === target[p.phase]).length
      expect(agree / list.length).toBeGreaterThan(0.85)
    })

    it('follows the reference reverse-bay park in order for the ' + vehicle, () => {
      const list = phases('reverse-bay', vehicle)
      expect(order(list)).toEqual(['align', 'turn', 'straighten'])
      const target = { align: 0, turn: -1, counter: 1, straighten: 0 } as const
      const agree = list.filter((p) => p.steer === target[p.phase]).length
      expect(agree / list.length).toBeGreaterThan(0.85)
    })
  }

  it('asks for full left lock in the turn and full right in the countersteer', () => {
    const list = phases('parallel', 'myvi')
    expect(list.find((p) => p.phase === 'turn')).toMatchObject({
      targetDegrees: -450,
      text: 'Turn the wheel full left (450°)'
    })
    expect(list.find((p) => p.phase === 'counter')).toMatchObject({
      targetDegrees: 450,
      text: 'Now full right to straighten'
    })
  })
})

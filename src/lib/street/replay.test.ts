import { expect, it } from 'vitest'
import { replay, turnError, begin, record } from './replay'
import { advance, condition, obstacle, start } from './simulation'
import { courses } from './courses'
for (const trigger of ['traffic', 'marker'] as const)
  for (const step of [0, 1, 2]) {
    it('keeps reference and example replay reproducible for ' + trigger + ' ' + step, () => {
      const reference = replay(trigger, step),
        example = replay(trigger, step, true)
      expect(reference).toMatchObject({ complete: true, touches: 0, contact: '' })
      expect(example).toMatchObject({ complete: false, touches: 1, contact: 'kerb' })
      expect(reference.frames.at(-1)?.frame).toBe(211)
      expect(example.frames.at(-1)?.frame).toBe(165)
      expect(turnError(example, reference)).toBeLessThan(0)
      expect(turnError(begin(), reference)).toBeNull()
    })
  }

it('retains vehicle and kerb contacts when the same attempt touches both', () => {
  const attempt = begin()
  for (const [i, contact] of ['parked car', '', 'kerb', 'kerb'].entries()) {
    record(attempt, { ...start(), contact, touches: Number(contact === 'kerb') }, i + 1, -1, 0)
  }
  expect(attempt).toMatchObject({ contact: 'kerb', touches: 1, contacts: ['parked car', 'kerb'] })
})

it('preserves the measured Myvi parallel lesson', () => {
  const reference = replay('marker', 0)
  const finish = reference.frames.at(-1)!
  expect(finish.frame).toBe(211)
  expect(finish.x).toBeCloseTo(0.1287875791, 9)
  expect(finish.z).toBeCloseTo(1.4808232357, 9)
  expect(reference.turnX).toBeCloseTo(5.0333325553, 9)
})

for (const course of ['parallel', 'reverse-bay'] as const)
  for (const vehicle of ['myvi', 'sedan', 'mpv'] as const) {
    it(`drives the ${course} reference and kerb example for every ${vehicle} ladder step`, () => {
      for (const trigger of ['traffic', 'marker'] as const)
        for (const step of [0, 1, 2]) {
          const reference = replay(trigger, step, false, course, vehicle)
          const example = replay(trigger, step, true, course, vehicle)
          expect(reference).toMatchObject({ course, vehicle, complete: true, touches: 0, contacts: [] })
          expect(example).toMatchObject({ course, vehicle, complete: false, touches: 1, contact: 'kerb' })
          expect(turnError(example, reference)).toBeLessThan(-0.05)
          expect(reference.frames[0]).toMatchObject(courses[course].start)

          let actual = start(course, vehicle)
          const setting = condition(trigger, step, course, vehicle)
          for (const frame of reference.frames.slice(1)) {
            actual = advance(actual, frame.drive, frame.steer, setting)
            const { x, z, heading, waitingX } = actual
            expect(frame).toMatchObject({ x, z, heading, waitingX })
          }
          expect(actual.complete).toBe(true)
          expect(Math.abs(actual.heading - courses[course].bay.heading)).toBeLessThan(0.1)
        }
    })
  }

it('compares first-turn distance only within the same course and car', () => {
  const original = replay('traffic', 0)
  expect(turnError(original, replay('traffic', 0, false, 'reverse-bay'))).toBeNull()
  expect(turnError(original, replay('traffic', 0, false, 'parallel', 'sedan'))).toBeNull()
})

it.each(['parallel', 'reverse-bay'] as const)('keeps four centimetres around the MPV throughout %s', (course) => {
  const { frames } = replay('traffic', 2, false, course, 'mpv')
  expect(frames.find((frame) => obstacle(frame, frame.waitingX, 0.04, course, 'mpv'))).toBeUndefined()
})

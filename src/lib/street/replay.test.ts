import { expect, it } from 'vitest'
import { replay, demonstration, turnError, begin, record } from './replay'
import { advance, condition, obstacle, start, walkersClear, type Mix, type Trigger } from './simulation'
import { courses, vehicles } from './courses'
import { fixedStages } from './compose'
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

for (const course of ['parallel', 'reverse-bay', 'training-range'] as const)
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

it.each(['parallel', 'reverse-bay', 'training-range'] as const)(
  'keeps four centimetres around the MPV throughout %s',
  (course) => {
    const { frames } = replay('traffic', 2, false, course, 'mpv')
    expect(frames.find((frame) => obstacle(frame, frame.waitingX, 0.04, course, 'mpv'))).toBeUndefined()
  }
)

const triggers: (Trigger | Mix)[] = ['traffic', 'marker', 'pedestrian']
// Composed drills: the fixed rising stages for every set of named worries.
for (const people of [true, false])
  for (const waitingCar of [true, false])
    for (const turnCue of [true, false])
      if (people || waitingCar || turnCue) triggers.push({ stages: fixedStages({ people, waitingCar, turnCue }) })

const setups = [
  ['parallel', 'myvi', 211, 165],
  ['parallel', 'sedan', 231, 165],
  ['parallel', 'mpv', 232, 165],
  ['reverse-bay', 'myvi', 355, 400],
  ['reverse-bay', 'sedan', 357, 402],
  ['reverse-bay', 'mpv', 361, 405],
  ['training-range', 'myvi', 211, 165],
  ['training-range', 'sedan', 231, 165],
  ['training-range', 'mpv', 232, 165]
] as const

it.each(setups)('teaches a centred, straight park in %s with the %s', (course, vehicle) => {
  const bay = courses[course].bay
  const body = vehicles[vehicle]
  for (const trigger of triggers)
    for (const step of [0, 1, 2]) {
      const context = `${JSON.stringify(trigger)} at step ${step}`
      const track = demonstration(trigger, step, course, vehicle)
      expect(track, context).toMatchObject({ course, vehicle, complete: true, touches: 0, contacts: [] })
      const final = track.frames.at(-1)!
      expect(Math.abs(final.heading - bay.heading), context).toBeLessThan(Math.PI / 720)
      expect(Math.hypot(final.x - bay.x, final.z - bay.z), context).toBeLessThan(0.05)

      // The paint spans 6 cm either side of its centre. Leave another 5 cm clear.
      for (const end of [-1, 1])
        for (const side of [-1, 1]) {
          const along = (end * body.length) / 2
          const across = (side * body.width) / 2
          const x = final.x - bay.x + along * Math.cos(final.heading) - across * Math.sin(final.heading)
          const z = final.z - bay.z + along * Math.sin(final.heading) + across * Math.cos(final.heading)
          const longitudinal = x * Math.cos(bay.heading) + z * Math.sin(bay.heading)
          const lateral = -x * Math.sin(bay.heading) + z * Math.cos(bay.heading)
          expect(bay.length / 2 - Math.abs(longitudinal), context).toBeGreaterThanOrEqual(0.11)
          expect(bay.width / 2 - Math.abs(lateral), context).toBeGreaterThanOrEqual(0.11)
        }
      const setting = condition(trigger, step, course, vehicle)
      const wait = setting.walkers.length ? walkersClear(setting.walkers, course, vehicle) + 20 : 0
      expect(track.frames.find((frame) => frame.drive !== 0)?.frame, context).toBe(wait + 1)
    }
})

it.each(setups)(
  'keeps the %s %s measured replay separate from the teaching motion',
  (course, vehicle, referenceEnd, exampleEnd) => {
    expect(replay('traffic', 2, false, course, vehicle).frames.at(-1)?.frame).toBe(referenceEnd)
    expect(replay('traffic', 2, true, course, vehicle).frames.at(-1)?.frame).toBe(exampleEnd)
    const trigger = { stages: fixedStages({ people: true, waitingCar: true, turnCue: true }) }
    const setting = condition(trigger, 2, course, vehicle)
    const track = demonstration(trigger, 2, course, vehicle)
    let actual = start(course, vehicle)
    let passedBeforeEnd = false
    for (const frame of track.frames.slice(1)) {
      // record() omits unchanged waiting frames, so restore their clock ticks.
      while (actual.clock + 1 < frame.frame) actual = advance(actual, 0, 0, setting)
      passedBeforeEnd ||= actual.complete
      actual = advance({ ...actual, complete: false }, frame.drive, frame.steer, setting)
      const { x, z, heading, waitingX, clock } = actual
      expect(frame).toMatchObject({ x, z, heading, waitingX, clock })
      expect(obstacle(actual, waitingX, 0.04)).toBe('')
      expect(actual.contact).toBe('')
    }
    expect(passedBeforeEnd).toBe(true)
    expect(actual.complete).toBe(true)
    expect(actual.steering).toBe(0)
  }
)

// Every course, including stations added later, drives its reference clean for every car, and the
// recorded drive alone repeats it.
for (const course of Object.keys(courses) as (keyof typeof courses)[])
  for (const vehicle of ['myvi', 'sedan', 'mpv'] as const)
    it(`replays a clean ${course} reference for the ${vehicle}`, () => {
      for (const trigger of ['traffic', 'marker'] as const)
        for (const step of [0, 1, 2]) {
          const reference = replay(trigger, step, false, course, vehicle)
          expect(reference).toMatchObject({ course, vehicle, complete: true, touches: 0, contacts: [] })
          const setting = condition(trigger, step, course, vehicle)
          let actual = start(course, vehicle)
          for (const frame of reference.frames.slice(1)) {
            while (frame.clock !== undefined && actual.clock + 1 < frame.clock) actual = advance(actual, 0, 0, setting)
            actual = advance(actual, frame.drive, frame.steer, setting)
            const { x, z, heading } = actual
            expect(frame).toMatchObject({ x, z, heading })
          }
          expect(actual.complete).toBe(true)
        }
    })

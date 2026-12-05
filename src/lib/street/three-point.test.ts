import { expect, it } from 'vitest'
import { courses, vehicles } from './courses'
import { demonstration, replay, turnTicks } from './replay'
import { advance, condition, obstacle, start, turnTolerance } from './simulation'
import { solveThreePoint, tryTurn } from './three-point'
import { summarise } from '../coach/review'

const course = 'range-three-point'
const cars = Object.keys(vehicles) as (keyof typeof vehicles)[]

it.each(cars)(
  'the solver still finds the stored three-point turn for the %s',
  (vehicle) => {
    expect(solveThreePoint(vehicle)).toEqual(turnTicks[vehicle])
    const result = tryTurn(course, vehicle, turnTicks[vehicle])
    expect(result.complete).toBe(true)
    expect(result.clearance).toBeGreaterThan(0.15)
  },
  60000
)

for (const vehicle of cars)
  it(`turns the ${vehicle} around cleanly and repeats it exactly on every ladder step`, () => {
    for (const trigger of ['traffic', 'marker', 'pedestrian'] as const)
      for (const step of [0, 1, 2]) {
        const reference = replay(trigger, step, false, course, vehicle)
        expect(reference).toMatchObject({ course, vehicle, complete: true, touches: 0, contact: '', contacts: [] })
        expect(reference.frames[0]).toMatchObject(courses[course].start)
        let actual = start(course, vehicle)
        const setting = condition(trigger, step, course, vehicle)
        for (const frame of reference.frames.slice(1)) {
          actual = advance(actual, frame.drive, frame.steer, setting)
          const { x, z, heading, waitingX } = actual
          expect(frame).toMatchObject({ x, z, heading, waitingX })
          expect(obstacle(actual, waitingX, 0.1)).toBe('')
        }
        expect(actual.complete).toBe(true)
        expect(Math.cos(actual.heading)).toBeLessThan(-Math.cos(turnTolerance))
        expect(demonstration(trigger, step, course, vehicle)).toMatchObject({ complete: true, touches: 0 })

        const example = replay(trigger, step, true, course, vehicle)
        expect(example).toMatchObject({ complete: false, touches: 1, contact: 'kerb' })
      }
  })

it('has no cue, walkers or hurrying waiting car on the turn', () => {
  for (const trigger of ['traffic', 'marker', 'pedestrian'] as const)
    for (const step of [0, 1, 2])
      expect(condition(trigger, step, course, 'myvi')).toMatchObject({ lengths: 3, cue: 'off', walkers: [] })
})

it('completes only once the car has stopped facing back', () => {
  const facingBack = { ...start(course), heading: Math.PI }
  const setting = condition('traffic', 0, course)
  expect(advance(facingBack, 1, 0, setting).complete).toBe(false)
  expect(advance(facingBack, 0, 0, setting).complete).toBe(true)
  expect(advance({ ...facingBack, heading: Math.PI - 2 * turnTolerance }, 0, 0, setting).complete).toBe(false)
})

it('reviews the turn without a turn-in offset or kerb clearance', () => {
  const reference = replay('traffic', 0, false, course, 'sedan')
  const summary = summarise(reference, reference, 'traffic', 0)
  expect(summary).toMatchObject({ outcome: 'clean', turnOffset: null, clearance: null, turn: true })
})

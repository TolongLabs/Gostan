import { describe, expect, it } from 'vitest'
import { advance, condition, start, walkersAt, walkersClear } from './simulation'
import { replay } from './replay'
import type { CourseId, VehicleId } from './courses'

const setups: [CourseId, VehicleId][] = (['parallel', 'reverse-bay'] as const).flatMap((c) =>
  (['myvi', 'sedan', 'mpv'] as const).map((v): [CourseId, VehicleId] => [c, v])
)

describe('pedestrians behind the car', () => {
  it('adds one, then two, then a later slower second person', () => {
    expect(condition('pedestrian', 0).walkers).toHaveLength(1)
    expect(condition('pedestrian', 1).walkers).toHaveLength(2)
    expect(condition('pedestrian', 2).walkers[1].speed).toBeLessThan(condition('pedestrian', 1).walkers[1].speed)
    expect(condition('traffic', 0).walkers).toEqual([])
  })

  it.each(setups)('has a clean reference park on every step for %s with the %s', (course, vehicle) => {
    for (const step of [0, 1, 2]) {
      const track = replay('pedestrian', step, false, course, vehicle)
      expect(track.contacts, `step ${step}`).toEqual([])
      expect(track.complete, `step ${step}`).toBe(true)
    }
  })

  it.each(setups)('stops a car that reverses straight into a person for %s with the %s', (course, vehicle) => {
    const setting = condition('pedestrian', 0, course, vehicle)
    let s = start(course, vehicle)
    for (let i = 0; i < walkersClear(setting.walkers, course, vehicle) && s.contact !== 'pedestrian'; i++)
      s = advance(s, i < 60 ? 0 : -1, 0, setting)
    expect(s.contact).toBe('pedestrian')
  })

  it('places people deterministically from the clock', () => {
    const walkers = condition('pedestrian', 1).walkers
    expect(walkersAt(walkers, 200, 'parallel', 'myvi')).toEqual(walkersAt(walkers, 200, 'parallel', 'myvi'))
    expect(walkersAt(walkers, 0, 'parallel', 'myvi')).toEqual([])
    expect(walkersAt(walkers, walkersClear(walkers, 'parallel', 'myvi') + 1, 'parallel', 'myvi')).toEqual([])
  })
})

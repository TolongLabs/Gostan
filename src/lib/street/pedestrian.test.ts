import { describe, expect, it } from 'vitest'
import { advance, condition, start, walkerPoses, walkersAt, walkersClear } from './simulation'
import { replay } from './replay'
import { courses, type CourseId, type VehicleId } from './courses'

const setups: [CourseId, VehicleId][] = (['parallel', 'reverse-bay', 'training-range'] as const).flatMap((c) =>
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

  it.each(setups)(
    'draws each person walking away off the map, never waiting in the bay, for %s with the %s',
    (course, vehicle) => {
      const { bay } = courses[course]
      const [halfX, halfZ] =
        courses[course].kind === 'parallel' ? [bay.length / 2, bay.width / 2] : [bay.width / 2, bay.length / 2]
      for (const step of [0, 1, 2]) {
        const walkers = condition('pedestrian', step, course, vehicle).walkers
        const clear = walkersClear(walkers, course, vehicle)
        for (let clock = 0; clock < 60 * 120; clock++) {
          const poses = walkerPoses(walkers, clock, course, vehicle)
          expect(poses).toHaveLength(walkers.length)
          poses.forEach((p, i) => {
            // While on the road, the drawn person is exactly where the collision person is.
            const onRoad = walkersAt([walkers[i]], clock, course, vehicle)
            if (onRoad.length) expect(p && { x: p.x, z: p.z }).toEqual(onRoad[0])
            if (!p) return
            expect(p.moving).toBe(true)
            // One second after the road clears, they are up on the pavement or along the stall line.
            if (clock > clear + 60) {
              const inBay = Math.abs(p.x - bay.x) < halfX + 0.3 && Math.abs(p.z - bay.z) < halfZ + 0.3
              expect(inBay, `${course} step ${step} walker ${i} at ${clock}`).toBe(false)
            }
          })
        }
        expect(walkerPoses(walkers, 60 * 120, course, vehicle).every((p) => p === null)).toBe(true)
      }
    }
  )
})

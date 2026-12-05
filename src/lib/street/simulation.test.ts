import { expect, test } from 'vitest'
import { advance, car, condition, obstacle, parked, start } from './simulation'
import { courses, vehicles, isCourseId, isVehicleId } from './courses'
const rules = condition('marker', 0)
test('the two readings change exactly one field across their ladders', () => {
  expect([0, 1, 2].map((step) => condition('traffic', step))).toEqual(
    [3, 2, 1].map((lengths) => ({ lengths, cue: 'off', walkers: [] }))
  )
  expect([0, 1, 2].map((step) => condition('marker', step))).toEqual(
    ['auto', 'request', 'off'].map((cue) => ({ lengths: 3, cue, walkers: [] }))
  )
})
test('a held scrape counts once; separation allows another contact', () => {
  let s = { ...start(), x: 0, z: 0, heading: Math.PI / 2 }
  const run = (n: number, d: number) => {
    for (let i = 0; i < n; i++) s = advance(s, d, 0, rules)
  }
  run(160, 1)
  expect(s.touches).toBe(1)
  expect(s.contact).toBe('kerb')
  run(25, -1)
  expect(s.contact).toBe('')
  run(80, 1)
  expect(s.touches).toBe(2)
})
test('oriented footprint blocks a corner and allows a narrow clearance', () => {
  const edge = { x: parked[1].x - car.length - 0.04, z: 1.45, heading: 0 }
  expect(obstacle(edge, -15)).toBe('')
  expect(obstacle({ ...edge, heading: 0.18 }, -15)).toBe('parked car')
})
test('reverse steering is deterministic and releasing travel stops the vehicle', () => {
  const replay = () =>
    Array.from({ length: 95 }).reduce<ReturnType<typeof start>>((s) => advance(s, -1, 1, rules), start())
  const s = replay()
  expect(s).toEqual(replay())
  expect(s.heading).toBeGreaterThan(0)
  expect(advance(s, 0, 0, rules)).toMatchObject({ x: s.x, z: s.z, heading: s.heading })
})
test('a saved reverse manoeuvre reaches the marked gap without contact', () => {
  let s = start()
  for (const [frames, steer] of [
    [8, 0],
    [96, -1],
    [108, 1],
    [40, 0]
  ]) {
    for (let i = 0; i < frames; i++) s = advance(s, -1, steer, rules)
  }
  expect(s).toMatchObject({ complete: true, touches: 0, cueFired: true })
  expect(advance(s, -1, 1, rules)).toBe(s)
})

test('the marker hides the cue unless requested in step two and always hides it in step three', () => {
  const approach = (step: number, hint: boolean) => {
    let s = start()
    for (let i = 0; i < 24; i++) s = advance(s, -1, 0, condition('marker', step), hint)
    return s.cueFired
  }
  expect(approach(1, false)).toBe(false)
  expect(approach(1, true)).toBe(true)
  expect(approach(2, true)).toBe(false)
})

test('the course and vehicle selectors accept only catalog IDs', () => {
  expect(
    ['parallel', 'reverse-bay', 'training-range', 'range-three-point', null, 'constructor'].map(isCourseId)
  ).toEqual([true, true, true, true, false, false])
  expect(['myvi', 'sedan', 'mpv', null, 'toString'].map(isVehicleId)).toEqual([true, true, true, false, false])
})

test.each(['parallel', 'reverse-bay', 'training-range'] as const)(
  '%s uses the full court and its visible boundaries',
  (course) => {
    const { bounds, parked, waitingZ } = courses[course]
    const probe = (x: number, z: number, heading = 0) => obstacle({ x, z, heading, course }, -27)
    expect(probe(22, -1)).toBe('')
    expect(probe(-22, -1)).toBe('')
    for (const x of [bounds.minX + car.length / 2, bounds.maxX - car.length / 2])
      expect(probe(x, -1)).toBe('street end')
    for (const z of [bounds.minZ + car.width / 2, bounds.maxZ - car.width / 2]) expect(probe(22, z)).toBe('kerb')
    for (const other of parked) expect(probe(other.x, other.z, other.heading)).toBe('parked car')
    expect(probe(-27, waitingZ)).toBe('waiting car')
    const kerbside = courses[course].kind === 'parallel'
    expect(probe(22, -5)).toBe(kerbside ? 'kerb' : '')
    expect(probe(22, 3.7)).toBe(kerbside ? 'kerb' : '')
  }
)

test('the sedan has its own swept body and turning radius beside a Myvi-sized parked car', () => {
  const myvi = start()
  const sedan = start('parallel', 'sedan')
  const x = parked[1].x + car.length + 0.1
  const point = { x, z: parked[1].z, heading: 0 }
  expect(obstacle({ ...myvi, ...point }, -15)).toBe('')
  expect(obstacle({ ...sedan, ...point }, -15)).toBe('parked car')
  expect(obstacle({ ...sedan, ...point, x: x + 0.1 }, -15)).toBe('')
  expect(advance(sedan, -1, 1, rules).heading).toBeLessThan(advance(myvi, -1, 1, rules).heading)
})

test('the MPV clears the parked Myvi and the kerb by its own bumper and body margins', () => {
  const mpv = start('parallel', 'mpv')
  const bumper = { ...mpv, x: parked[1].x + (car.length + vehicles.mpv.length) / 2 + 0.08, z: parked[1].z }
  expect(obstacle(bumper, -16, 0.06)).toBe('')
  expect(obstacle(bumper, -16, 0.1)).toBe('parked car')
  expect(obstacle({ ...bumper, vehicle: 'sedan' }, -16, 0.1)).toBe('')
  const kerbEdge = { ...mpv, x: 20, z: courses.parallel.bounds.maxZ - vehicles.mpv.width / 2 - 0.04 }
  expect(obstacle(kerbEdge, -16, 0.03)).toBe('')
  expect(obstacle(kerbEdge, -16, 0.05)).toBe('kerb')
})

test.each(['myvi', 'sedan', 'mpv'] as const)('the %s must face up the parallel bay', (vehicle) => {
  const { bay } = courses.parallel
  const centre = { ...start('parallel', vehicle), x: bay.x, z: bay.z }
  expect(advance(centre, -1, 0, rules).complete).toBe(true)
  for (const heading of [Math.PI / 2, Math.PI])
    expect(advance({ ...centre, heading }, -1, 0, rules).complete).toBe(false)
})

test.each(['myvi', 'sedan', 'mpv'] as const)(
  'the %s must reverse fully inside the perpendicular bay, facing the aisle',
  (vehicle) => {
    const course = 'reverse-bay'
    const s = start(course, vehicle)
    const { bay } = courses[course]
    const rule = condition('marker', 0, course, vehicle)
    const atCentre = { ...s, x: bay.x, z: bay.z, heading: bay.heading }
    expect(advance(atCentre, -1, 0, rule).complete).toBe(true)
    expect(advance(atCentre, 1, 0, rule).complete).toBe(false)
    for (const heading of [0, Math.PI / 2, bay.heading + 0.2])
      expect(advance({ ...atCentre, heading }, -1, 0, rule).complete).toBe(false)
    expect(advance({ ...atCentre, z: 1.8 }, -1, 0, rule).complete).toBe(false)
    expect(advance({ ...atCentre, x: 1.2 }, -1, 0, rule).complete).toBe(false)
    expect(advance({ ...atCentre, x: courses[course].parked[1].x }, -1, 0, rule)).toMatchObject({
      complete: false,
      contact: 'parked car'
    })
  }
)

test.each(['myvi', 'sedan', 'mpv'] as const)(
  'the reverse-bay cue and waiting distances use the %s setup',
  (vehicle) => {
    const course = 'reverse-bay'
    const layout = courses[course]
    for (const [step, hint, expected] of [
      [0, false, true],
      [1, false, false],
      [1, true, true],
      [2, true, false]
    ] as const) {
      const marker = condition('marker', step, course, vehicle)
      let s = start(course, vehicle)
      expect(advance(s, -1, 0, marker, hint).cueFired).toBe(false)
      for (let i = 0; i < 28; i++) s = advance(s, -1, 0, marker, hint)
      expect(s.cueFired).toBe(expected)
    }
    for (const step of [0, 1, 2]) {
      let s = start(course, vehicle)
      const traffic = condition('traffic', step, course, vehicle)
      for (let i = 0; i < 850; i++) s = advance(s, 0, 0, traffic)
      expect(s.waitingX).toBeCloseTo(layout.bay.x - (4 - step) * vehicles[vehicle].length)
    }
  }
)

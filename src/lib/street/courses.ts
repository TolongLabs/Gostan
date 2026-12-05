// Road coordinates in metres. +x is the starting direction; +z is toward the bay.
export type Pose = { x: number; z: number; heading: number }
export type CourseId = 'parallel' | 'reverse-bay' | 'training-range' | 'range-hill' | 'range-three-point'
// How the course is parked and scored: alongside the kerb, reversed into a perpendicular bay,
// a hill start (stop at the line on the slope, then move off without rolling back),
// or turned around between two kerbs.
export type CourseKind = 'parallel' | 'bay' | 'hill' | 'turn'

// The hill start lane, in road metres along +x: a flat run-up, an 11% slope 12 m long, and a flat top.
// The STOP line sits mid-slope and the FINISH line on the top. Practice only, not official JPJ scoring.
export const hill = { foot: -4, length: 12, grade: 0.11, stopX: 2, finishX: 14 }
// The front of the car stops within stopWindow metres of the STOP line and holds still for holdTicks,
// then crosses FINISH having rolled back at most rollbackLimit metres.
export const hillRules = { stopWindow: 0.5, holdTicks: 60, rollbackLimit: 0.3 }
export type VehicleId = 'myvi' | 'sedan' | 'mpv'

type Course = {
  name: string
  kind: CourseKind
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
  start: Pose
  bay: Pose & { length: number; width: number }
  parked: Pose[]
  waitingZ: number
  cueX: number
}

export const courses: Record<CourseId, Course> = {
  parallel: {
    name: 'Parallel Parking',
    kind: 'parallel',
    ...kerbside()
  },
  'reverse-bay': {
    name: 'Reverse Bay Parking',
    kind: 'bay',
    bounds: { minX: -36, maxX: 36, minZ: -8, maxZ: 6.45 },
    start: { x: 5.9, z: -2.6, heading: 0 },
    bay: { x: 0, z: 3.5, heading: -Math.PI / 2, length: 5.6, width: 3.2 },
    parked: [-3.2, 3.2].map((x) => ({ x, z: 3.5, heading: -Math.PI / 2 })),
    waitingZ: -2.6,
    cueX: 5.35
  },
  // A driving-school yard with the parallel street's exact geometry, so its reference parks hold.
  // Practice only, not official JPJ scoring.
  'training-range': {
    name: 'JPJ-Style Training Range',
    kind: 'parallel',
    ...kerbside()
  },
  // A straight single lane up a ramp between kerbs. No parked or waiting cars; the bay marks the STOP line.
  'range-hill': {
    name: 'Hill Start',
    kind: 'hill',
    bounds: { minX: -24, maxX: 24, minZ: -1.9, maxZ: 1.9 },
    start: { x: -12, z: 0, heading: 0 },
    bay: { x: hill.stopX, z: 0, heading: 0, length: 1, width: 3.8 },
    parked: [],
    waitingZ: -60,
    cueX: -100
  },
  // A straight two-kerb road on the training range: turn around in three moves. The bay is the
  // turning area, facing back. The waiting car stays parked off the road, clear of the turn.
  // Practice only, not official JPJ scoring.
  'range-three-point': {
    name: 'Three-Point Turn',
    kind: 'turn',
    bounds: { minX: -36, maxX: 36, minZ: -4.2, maxZ: 3.6 },
    start: { x: 0, z: 2.45, heading: 0 },
    bay: { x: 0, z: -0.3, heading: Math.PI, length: 7.8, width: 7.8 },
    parked: [],
    waitingZ: 8,
    cueX: 0
  }
}

// The parallel street's layout: bounds, start, bay, parked-car footprints, waiting lane and cue.
function kerbside() {
  return {
    bounds: { minX: -36, maxX: 36, minZ: -4.2, maxZ: 2.8 },
    start: { x: 5.3, z: -0.3, heading: 0 },
    bay: { x: 0, z: 1.695, heading: 0, length: 6.3, width: 2.07 },
    parked: [-5.25, 5.25].map((x) => ({ x, z: 1.8, heading: 0 })),
    waitingZ: -0.3,
    cueX: 5.2
  }
}

export const vehicles = {
  myvi: { name: 'Perodua Myvi 1.5 AV', length: 3.895, width: 1.735, height: 1.515, wheelbase: 2.5 },
  sedan: { name: 'Compact Sedan', length: 4.2, width: 1.75, height: 1.47, wheelbase: 2.64 },
  mpv: { name: 'Family MPV', length: 4.42, width: 1.74, height: 1.69, wheelbase: 2.75 }
} satisfies Record<VehicleId, { name: string; length: number; width: number; height: number; wheelbase: number }>

export function isCourseId(value: unknown): value is CourseId {
  return typeof value === 'string' && Object.hasOwn(courses, value)
}

export function isVehicleId(value: unknown): value is VehicleId {
  return typeof value === 'string' && Object.hasOwn(vehicles, value)
}

import { courses, hill, type CourseId } from './courses'

export type PaintLine = { x1: number; z1: number; x2: number; z2: number; kind: 'target' | 'stall' | 'lane' | 'edge' }
export function roadMarkings(id: CourseId): PaintLine[] {
  const { bay, bounds } = courses[id]
  const lines: PaintLine[] = []
  const line = (x1: number, z1: number, x2: number, z2: number, kind: PaintLine['kind']) =>
    lines.push({ x1, z1, x2, z2, kind })
  for (const end of [bounds.minX, bounds.maxX]) line(end, bounds.minZ, end, bounds.maxZ, 'edge')
  // The three-point turn road: white edge lines and a dashed centre line, no bay.
  if (courses[id].kind === 'turn') {
    for (const z of [bounds.maxZ - 0.25, bounds.minZ + 0.25]) line(bounds.minX, z, bounds.maxX, z, 'stall')
    const centre = (bounds.minZ + bounds.maxZ) / 2
    for (let x = bounds.minX + 2; x < bounds.maxX - 2; x += 3.5) line(x, centre, x + 1.7, centre, 'lane')
    return lines
  }
  if (courses[id].kind === 'hill') {
    // The lane edges, the foot and crest of the slope, then the STOP line mid-slope and the FINISH line on top.
    for (const z of [bounds.minZ + 0.15, bounds.maxZ - 0.15]) line(bounds.minX, z, bounds.maxX, z, 'edge')
    for (const x of [hill.foot, hill.foot + hill.length]) line(x, bounds.minZ, x, bounds.maxZ, 'lane')
    for (const x of [hill.stopX, hill.finishX]) line(x, bounds.minZ + 0.15, x, bounds.maxZ - 0.15, 'target')
    return lines
  }
  const halfX = (Math.abs(Math.cos(bay.heading)) * bay.length + Math.abs(Math.sin(bay.heading)) * bay.width) / 2
  const halfZ = (Math.abs(Math.sin(bay.heading)) * bay.length + Math.abs(Math.cos(bay.heading)) * bay.width) / 2
  const left = bay.x - halfX,
    right = bay.x + halfX,
    front = bay.z - halfZ,
    back = bay.z + halfZ
  if (courses[id].kind === 'bay') {
    for (let i = -8; i <= 8; i++) {
      if (i === 0 || i === 1) continue
      const x = left + i * bay.width
      line(x, front, x, back, 'stall')
    }
    line(left - 8 * bay.width, back, left, back, 'stall')
    line(right, back, right + 7 * bay.width, back, 'stall')
    line(left, back, right, back, 'target')
    line(left, front, left + 0.34, front, 'target')
    line(right - 0.34, front, right, front, 'target')
  } else {
    line(left, front, right, front, 'target')
    for (let x = bounds.minX + 2; x < bounds.maxX - 2; x += 3.5) line(x, -2.2, x + 1.7, -2.2, 'lane')
  }
  line(left, front, left, back, 'target')
  line(right, front, right, back, 'target')
  return lines
}

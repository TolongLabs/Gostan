import { finishes } from '@/lib/street/vehicle-appearance'
import { courses, vehicles, type CourseId, type Pose, type VehicleId } from '@/lib/street/courses'
import type { State, WalkerPose } from '@/lib/street/simulation'
import { roadMarkings, type PaintLine } from '@/lib/street/markings'

export function drawPavement(ctx: CanvasRenderingContext2D, course: CourseId, lines: PaintLine[], night: boolean) {
  const { bounds } = courses[course]
  ctx.fillStyle = night ? '#414d52' : '#515854'
  ctx.fillRect(bounds.minX, bounds.minZ, bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ)
  const inks = { target: '#f7db73', stall: '#e2deca', lane: '#c5c4af', edge: '#b9ac8a' }
  for (const line of lines) {
    ctx.strokeStyle = inks[line.kind]
    ctx.lineWidth = line.kind === 'target' ? 0.12 : 0.07
    ctx.beginPath()
    ctx.moveTo(line.x1, line.z1)
    ctx.lineTo(line.x2, line.z2)
    ctx.stroke()
  }
}

export function drawPlanCar(ctx: CanvasRenderingContext2D, p: Pose, model: VehicleId, color: string) {
  const car = vehicles[model]
  ctx.save()
  ctx.translate(p.x, p.z)
  ctx.rotate(p.heading)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(-car.length / 2, -car.width / 2, car.length, car.width, 0.21)
  ctx.fill()
  ctx.fillStyle = '#35474b'
  ctx.fillRect(0.33, -car.width * 0.38, 0.48, car.width * 0.76)
  ctx.fillRect(
    model === 'mpv' ? -1.96 : model === 'sedan' ? -1.15 : -1.58,
    -car.width * 0.37,
    model === 'sedan' ? 0.45 : 0.24,
    car.width * 0.74
  )
  ctx.restore()
}

// Parked cars, or on the training range the painted obstacle outlines with a pole at each corner.
export function drawParked(ctx: CanvasRenderingContext2D, course: CourseId, color: string, outline: string) {
  const { parked } = courses[course]
  if (course !== 'training-range') return parked.forEach((p) => drawPlanCar(ctx, p, 'myvi', color))
  const { length, width } = vehicles.myvi
  ctx.strokeStyle = outline
  ctx.lineWidth = 0.1
  ctx.fillStyle = '#e0b21f'
  for (const p of parked) {
    ctx.strokeRect(p.x - length / 2, p.z - width / 2, length, width)
    for (const dx of [-1, 1])
      for (const dz of [-1, 1]) {
        ctx.beginPath()
        ctx.arc(p.x + dx * (length / 2 - 0.04), p.z + dz * (width / 2 - 0.04), 0.12, 0, 2 * Math.PI)
        ctx.fill()
      }
  }
}

export function planView(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('A canvas renderer is required.')
  const lines = Object.fromEntries((Object.keys(courses) as CourseId[]).map((id) => [id, roadMarkings(id)])) as Record<
    CourseId,
    PaintLine[]
  >
  let night = false
  return {
    theme(dark: boolean) {
      night = dark
    },
    draw(s: State, _perspective?: unknown, _look?: number, people: (WalkerPose | null)[] = []) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      const layout = courses[s.course]
      const scale = Math.min(w / 32, h / (layout.bounds.maxZ - layout.bounds.minZ + 7))
      const centerX = Math.sign(s.x) * Math.max(0, Math.abs(s.x) - 8)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = night ? '#73807b' : '#beb29a'
      ctx.fillRect(0, 0, w, h)
      ctx.translate(w / 2 + centerX * scale, h / 2 - ((layout.bounds.minZ + layout.bounds.maxZ) * scale) / 2)
      ctx.scale(-scale, scale)
      drawPavement(ctx, s.course, lines[s.course], night)
      drawParked(ctx, s.course, '#9ba69e', night ? '#e8e6da' : '#f4f2ea')
      drawPlanCar(ctx, { x: s.waitingX, z: layout.waitingZ, heading: 0 }, 'myvi', '#a7795d')
      drawPlanCar(ctx, s, s.vehicle, finishes[s.vehicle].map)
      for (const p of people) {
        if (!p) continue
        ctx.beginPath()
        ctx.arc(p.x, p.z, 0.32, 0, Math.PI * 2)
        ctx.fillStyle = '#bc4f2f'
        ctx.fill()
        ctx.lineWidth = 0.08
        ctx.strokeStyle = '#fffdeb'
        ctx.stroke()
      }
    },
    dispose() {}
  }
}

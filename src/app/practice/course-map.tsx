'use client'
import { useEffect, useRef } from 'react'
import { courses, vehicles } from '@/lib/street/courses'
import { finishes } from '@/lib/street/vehicle-appearance'
import { roadMarkings } from '@/lib/street/markings'
import type { State } from '@/lib/street/simulation'
import { drawParked, drawPavement, drawPlanCar } from './plan-view'
import styles from './practice.module.css'

export function CourseMap({ state }: { state: State }) {
  const el = useRef<HTMLCanvasElement>(null)
  const layout = courses[state.course]
  const distance = Math.hypot(state.x - layout.bay.x, state.z - layout.bay.z)
  useEffect(() => {
    const canvas = el.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const draw = () => {
      const { clientWidth: width, clientHeight: height } = canvas
      if (!width || !height) return
      const pixelRatio = window.devicePixelRatio || 1
      canvas.width = Math.round(width * pixelRatio)
      canvas.height = Math.round(height * pixelRatio)
      const scale = (8.5 * width) / 720
      const xAt = (x: number) => width / 2 - x * scale
      const zAt = (z: number) => height / 2 + z * scale
      const { bounds, bay } = layout
      const dark = document.documentElement.classList.contains('dark')
      const paper = dark ? '#344340' : '#e7e5d6',
        block = dark ? '#62716c' : '#c5c8bb'
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
      ctx.fillStyle = paper
      ctx.fillRect(0, 0, width, height)
      ctx.save()
      ctx.translate(xAt(0), zAt(0))
      ctx.scale(-scale, scale)
      ctx.fillStyle = block
      // The training range is an open yard: no shop blocks around it.
      const range = state.course === 'training-range' || state.course === 'range-three-point'
      const turn = courses[state.course].kind === 'turn'
      for (let x = -36; x < 36 && !range; x += 4) {
        if (state.course === 'parallel' && (Math.abs(x - 15.4) < 2 || Math.abs(x + 26.95) < 2)) continue
        if (state.course === 'parallel' || Math.abs(x) > 16) ctx.fillRect(x, bounds.minZ - 7, 3.7, 5.4)
        if (Math.abs(x) > 17) ctx.fillRect(x, bounds.maxZ + 2, 3.7, 4)
      }
      if (state.course === 'reverse-bay') ctx.fillRect(-17, bounds.minZ - 6.1, 34, 4.4)
      if (state.course === 'reverse-bay') {
        // The coloured awnings face the aisle from the market frontage.
        for (const [i, x] of [12, 7, -4, -10].entries()) {
          ctx.fillStyle = ['#ae795d', '#72978a', '#bc8d62', '#8b936a'][i]
          ctx.fillRect(x - 1.77, bounds.minZ - 2.55, 3.55, 1.52)
        }
      }
      ctx.fillStyle = dark ? '#647f68' : '#92a88b'
      for (const x of range ? [] : [20.4, -23.6]) {
        ctx.beginPath()
        ctx.arc(x, bounds.maxZ + 2.4, 1.45, 0, 2 * Math.PI)
        ctx.fill()
      }
      drawPavement(ctx, state.course, roadMarkings(state.course), dark)
      if (!turn) {
        ctx.save()
        ctx.translate(bay.x, bay.z)
        ctx.rotate(bay.heading)
        ctx.fillStyle = '#e6cc6e69'
        ctx.fillRect(-bay.length / 2, -bay.width / 2, bay.length, bay.width)
        ctx.restore()
      }
      drawParked(ctx, state.course, '#abb2a7', dark ? '#f1efe4' : '#57625d')
      drawPlanCar(ctx, { x: state.waitingX, z: layout.waitingZ, heading: 0 }, 'myvi', '#b8977d')
      drawPlanCar(ctx, state, state.vehicle, finishes[state.vehicle].map)
      ctx.restore()
      // A white ring stays visible over every body colour at this district scale.
      ctx.beginPath()
      ctx.ellipse(
        xAt(state.x),
        zAt(state.z),
        vehicles[state.vehicle].length * scale * 0.65,
        vehicles[state.vehicle].width * scale * 0.84,
        -state.heading,
        0,
        Math.PI * 2
      )
      ctx.strokeStyle = '#fffdf0'
      ctx.lineWidth = 2
      ctx.stroke()
      // The nose arrow indicates the car's heading, including when it is reversing.
      ctx.save()
      ctx.translate(xAt(state.x), zAt(state.z))
      ctx.rotate(Math.PI - state.heading)
      const nose = vehicles[state.vehicle].length * scale * 0.65
      ctx.beginPath()
      ctx.moveTo(nose + 8, 0)
      ctx.lineTo(nose - 1, -4)
      ctx.lineTo(nose - 1, 4)
      ctx.closePath()
      ctx.fillStyle = '#fffdf0'
      ctx.fill()
      ctx.restore()
      const bayEdge = turn
        ? zAt(bounds.maxZ)
        : zAt(bay.z + (courses[state.course].kind === 'parallel' ? bay.width : bay.length) / 2)
      ctx.strokeStyle = dark ? '#f3d675' : '#826710'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(xAt(bay.x), bayEdge + 1)
      ctx.lineTo(xAt(bay.x), bayEdge + 13)
      ctx.stroke()
      ctx.textAlign = 'center'
      ctx.fillStyle = dark ? '#f3d675' : '#67510d'
      ctx.font = 'bold 14px sans-serif'
      ctx.fillText(turn ? 'Turn around here' : 'Target bay', xAt(bay.x), bayEdge + 28)
      ctx.textAlign = 'center'
      ctx.fillStyle = dark ? '#eff1e1' : '#3c5049'
      ctx.font = '600 14px sans-serif'
      const place = range ? 'Litar Latihan Memandu' : state.course === 'parallel' ? 'Five-foot way' : 'Pasar Pagi'
      ctx.fillText(place, width / 2, width < 560 ? 20 : 30)
      if (state.course === 'parallel') {
        ctx.font = '14px sans-serif'
        const laneLabelY = width < 560 ? 40 : 32
        ctx.fillText('Lorong Kopi', xAt(15.4), laneLabelY)
        ctx.fillText('Lorong Kedai', xAt(-26.95), laneLabelY)
      }
      ctx.textAlign = 'left'
      ctx.font = '14px monospace'
      ctx.fillText('10 m', 22, height - 19)
      ctx.strokeStyle = dark ? '#e3e5d9' : '#455650'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(22, height - 10)
      ctx.lineTo(22 + 10 * scale, height - 10)
      ctx.stroke()
    }
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [state, layout])
  return (
    <>
      <p className={styles.mapLocation}>
        {layout.name} · {layout.kind === 'turn' ? 'JPJ-style training range' : 'George Town'}
      </p>
      <canvas
        className={styles.districtMap}
        width={720}
        height={260}
        ref={el}
        role="img"
        aria-label={
          'Course map showing your ' +
          vehicles[state.vehicle].name +
          (layout.kind === 'turn'
            ? ', the road between both kerbs and both road ends.'
            : ', the target bay, parked vehicles and both street ends.')
        }
      />
      <div className={styles.mapLegend}>
        <span>
          <i style={{ background: finishes[state.vehicle].map }} />
          Your car
        </span>
        {layout.kind !== 'turn' && (
          <span>
            <i className={styles.targetKey} />
            Target bay
          </span>
        )}
        <span>{layout.bounds.maxX - layout.bounds.minX} m practice area</span>
      </div>
      <p className={styles.mapDistance}>
        Your car is <strong>{distance.toFixed(1)} m</strong> from the centre of the{' '}
        {layout.kind === 'turn' ? 'road' : 'target bay'}.
      </p>
    </>
  )
}

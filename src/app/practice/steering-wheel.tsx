'use client'
import { useEffect, useRef } from 'react'
import styles from './practice.module.css'

// Road-wheel full lock (radians) maps to one and a quarter turns of the wheel.
const fullLock = 0.58,
  turns = 450

/** Draws the simulated steering angle: phone tilt, buttons and keys all move the same value. */
export function SteeringWheel({ read, seated }: { read: () => number | undefined; seated: boolean }) {
  const wheel = useRef<SVGSVGElement>(null)
  useEffect(() => {
    let raf = 0,
      last = NaN
    const frame = () => {
      const angle = ((read() ?? 0) / fullLock) * turns
      if (angle !== last && wheel.current) {
        last = angle
        wheel.current.style.transform = 'rotate(' + angle.toFixed(1) + 'deg)'
        wheel.current.dataset.angle = String(Math.round(angle))
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [read])
  return (
    <div className={seated ? styles.wheelSeated : styles.wheelCompact} aria-hidden="true">
      <svg ref={wheel} viewBox="-50 -50 100 100" data-testid="steering-wheel">
        <circle r="44" fill="none" stroke="currentColor" strokeWidth="9" />
        <path
          d="M-41 6 L-12 10 L0 22 L12 10 L41 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          strokeLinejoin="round"
        />
        <path d="M0 22 L0 42" stroke="currentColor" strokeWidth="8" />
        <circle r="11" fill="currentColor" />
        <rect x="-3" y="-48" width="6" height="10" rx="2" fill="#bc7647" />
      </svg>
    </div>
  )
}

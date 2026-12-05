'use client'
import { useEffect, useRef, useState } from 'react'
import type { Cue, State } from '@/lib/street/simulation'
import { guidance, showGuide, wheelDegrees, wheelTurn, type Guidance } from '@/lib/street/guidance'
import styles from './steer-guide.module.css'

type Shown = { degrees: number; guide: Guidance | null }

// The gauge spans full left lock to full right lock over a half circle.
const radius = 40
function point(degrees: number, r = radius) {
  const a = (Math.max(-wheelTurn, Math.min(wheelTurn, degrees)) / wheelTurn) * (Math.PI / 2)
  return [r * Math.sin(a), -r * Math.cos(a)] as const
}
function describe(degrees: number) {
  const d = Math.round(Math.abs(degrees))
  return d < 3 ? 'Wheel straight' : 'Wheel ' + d + '° ' + (degrees < 0 ? 'left' : 'right')
}

/**
 * Driver's Seat steering readout: the wheel angle in degrees, and the angle the reference park holds
 * at this point with a one-line instruction, unless the drill is testing the turn cue. Display only.
 */
export function SteerGuide({
  read,
  hint,
  cue,
  testsTurnCue
}: {
  read: () => State | undefined
  hint: () => boolean
  cue: Cue
  testsTurnCue: boolean
}) {
  const [shown, setShown] = useState<Shown>({ degrees: 0, guide: null })
  const latest = useRef({ read, hint, cue, testsTurnCue })
  useEffect(() => {
    latest.current = { read, hint, cue, testsTurnCue }
  })
  useEffect(() => {
    let raf = 0
    const frame = () => {
      const { read, hint, cue, testsTurnCue } = latest.current
      const state = read()
      if (state) {
        const degrees = Math.round(wheelDegrees(state.steering))
        const guide = showGuide(cue, testsTurnCue, hint()) ? guidance(state) : null
        setShown((prev) => (prev.degrees === degrees && prev.guide?.text === guide?.text ? prev : { degrees, guide }))
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])
  const { degrees, guide } = shown
  const [nx, ny] = point(degrees, radius - 6)
  const target = guide && point(guide.targetDegrees)
  const onTarget = guide && Math.abs(degrees - guide.targetDegrees) <= 30
  return (
    <div className={styles.guide} data-testid="steer-guide">
      <svg className={styles.gauge} viewBox="-50 -48 100 56" aria-hidden="true">
        <path className={styles.track} d={`M ${-radius} 0 A ${radius} ${radius} 0 0 1 ${radius} 0`} />
        <line className={styles.centre} x1="0" y1={-radius - 5} x2="0" y2={-radius + 5} />
        {target && (
          <circle className={styles.target} data-on={onTarget || undefined} cx={target[0]} cy={target[1]} r="6" />
        )}
        <line className={styles.needle} x1="0" y1="0" x2={nx} y2={ny} />
        <circle className={styles.hub} r="4" />
        <text x={-radius} y="8" textAnchor="middle">
          L
        </text>
        <text x={radius} y="8" textAnchor="middle">
          R
        </text>
      </svg>
      <div className={styles.copy}>
        <b className={styles.degrees} data-testid="wheel-degrees" data-degrees={degrees}>
          {describe(degrees)}
        </b>
        <p className={styles.instruction} aria-live="polite" data-testid="steer-instruction">
          {guide ? guide.text : ''}
        </p>
      </div>
    </div>
  )
}

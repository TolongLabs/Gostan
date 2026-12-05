'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { condition, walkerPoses, type Mix, type Trigger } from '@/lib/street/simulation'
import { courses, hillRules, vehicles } from '@/lib/street/courses'
import { rollbackText } from '@/lib/street/hill'
import { roadMarkings } from '@/lib/street/markings'
import { drawPavement, drawPlanCar } from './plan-view'
import { replay, turnError, type Attempt } from '@/lib/street/replay'
import Link from 'next/link'
import { Brand, ThemeSwitch } from '@/components/gostan/brand'
import styles from './practice.module.css'
import { AttemptReview } from './attempt-review'
function turnDescription(delta: number) {
  return Math.abs(delta) < 0.005
    ? 'at the reference point'
    : Math.abs(delta).toFixed(2) + ' m ' + (delta > 0 ? 'later' : 'earlier')
}

function personalResult(actual: Attempt, step: number, delta: number | null) {
  const goal = step < 2 ? `unlock step ${step + 2}` : 'finish the last step'
  if (courses[actual.course].kind === 'turn') {
    if (actual.contact || actual.touches)
      return {
        heading: 'Touched the Kerb',
        instruction: `On the retry, stop before each kerb, then change direction. Turn around without contact to ${goal}.`
      }
    if (!actual.complete)
      return {
        heading: 'Turn Incomplete',
        instruction: `Keep turning until the car faces back, then brake to a stop, without contact to ${goal}.`
      }
  }
  if (courses[actual.course].kind === 'hill') {
    const rolled = rollbackText(actual.rollback ?? 0)
    if ((actual.rollback ?? 0) > hillRules.rollbackLimit)
      return {
        heading: 'Rolled Back Too Far',
        instruction: `${rolled}. On the retry, hold the brake, press the accelerator, then release the brake.`
      }
    if (actual.contact || actual.touches)
      return { heading: 'Kerb Contact', instruction: `Keep the wheel straight up the slope. ${rolled}.` }
    if (!actual.complete)
      return {
        heading: 'Hill Start Incomplete',
        instruction: `Stop at the STOP line for a second, then drive over the FINISH line to ${goal}.`
      }
    return step < 2
      ? { heading: `Step ${step + 1} Complete`, instruction: `${rolled}. You can now start step ${step + 2}.` }
      : { heading: 'Final Step Complete', instruction: `${rolled}. You finished the hill start on step 3.` }
  }
  if (actual.contacts.includes('pedestrian')) {
    return {
      heading: 'Contact With a Pedestrian',
      instruction: `On the retry, wait until everyone has crossed before reversing. Park without contact to ${goal}.`
    }
  }
  if (actual.contact || actual.touches) {
    return {
      heading: actual.touches ? 'Kerb Contact' : 'Contact During the Attempt',
      instruction:
        delta !== null && Math.abs(delta) > 0.05
          ? `On the retry, start turning about ${Math.abs(delta).toFixed(2)} m ${delta > 0 ? 'earlier' : 'later'}. Park without contact to ${goal}.`
          : `Park in the marked bay without contact to ${goal}.`
    }
  }
  if (!actual.complete) {
    return {
      heading: 'Park Incomplete',
      instruction: `Finish reversing into the marked bay without contact to ${goal}.`
    }
  }
  return step < 2
    ? { heading: `Step ${step + 1} Complete`, instruction: `You can now start step ${step + 2} on this course.` }
    : { heading: 'Final Step Complete', instruction: 'You parked without contact on step 3.' }
}

export function Debrief({
  actual,
  prior,
  trigger,
  step,
  example,
  onClose,
  onAdvance,
  onSettings,
  onRetry,
  cue,
  voice = false
}: {
  cue?: string | null
  /** The saved coach voice setting and the session mute together: true only when the review may speak. */
  voice?: boolean
  actual: Attempt
  prior: Attempt | null
  trigger: Trigger | Mix
  step: number
  example: boolean
  onAdvance?: () => void
  onSettings: () => void
  onClose: () => void
  onRetry: () => void
}) {
  const reference = useMemo(
      () => (example ? actual : replay(trigger, step, false, actual.course, actual.vehicle)),
      [actual, example, trigger, step]
    ),
    canvas = useRef<HTMLCanvasElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [actual])
  const [play, setPlay] = useState(0)
  // A three-point turn has no single turn-in point to compare.
  const pointed = courses[actual.course].kind !== 'turn'
  const delta = pointed ? turnError(actual, reference) : null
  useEffect(() => {
    const el = canvas.current,
      ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const started = performance.now(),
      instant = matchMedia('(prefers-reduced-motion: reduce)').matches
    let id = 0
    const lastFrame = Math.max(1, actual.frames.at(-1)!.frame, reference.frames.at(-1)!.frame)
    const layout = courses[actual.course]
    const walkers = condition(trigger, step).walkers
    const lines = roadMarkings(actual.course)
    const poses = [...actual.frames, ...reference.frames, ...layout.parked, layout.bay]
    // Fit the whole personal path, including drives to the far ends of the district.
    let minX = -8,
      maxX = 8,
      minZ = Math.min(-2, layout.start.z),
      maxZ = layout.bounds.maxZ
    for (const p of poses) {
      minX = Math.min(minX, p.x)
      maxX = Math.max(maxX, p.x)
      minZ = Math.min(minZ, p.z)
      maxZ = Math.max(maxZ, p.z)
    }
    const scale = Math.min(el.width / (maxX - minX + 6), el.height / (maxZ - minZ + 4))
    function paint(now: number) {
      if (!ctx || !el) return
      const f = instant ? 1 : Math.min(1, (now - started) / 2400)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = '#a49e90'
      ctx.fillRect(0, 0, el.width, el.height)
      ctx.translate(el.width / 2 + (scale * (maxX + minX)) / 2, el.height / 2 - (scale * (maxZ + minZ)) / 2)
      ctx.scale(-scale, scale)
      drawPavement(ctx, actual.course, lines, true)
      layout.parked.forEach((p) => drawPlanCar(ctx, p, 'myvi', '#aaa79c'))
      for (const [attempt, colour, dash] of [
        [reference, '#b5efae', true],
        [actual, '#ffe06e', false]
      ] as const) {
        if (example && dash) continue
        ctx.setLineDash(dash ? [0.18, 0.12] : [])
        ctx.strokeStyle = colour
        ctx.lineWidth = dash ? 0.11 : 0.19
        ctx.beginPath()
        let current = attempt.frames[0]
        ctx.moveTo(current.x, current.z)
        for (const pose of attempt.frames) {
          if (pose.frame > f * lastFrame) break
          ctx.lineTo(pose.x, pose.z)
          current = pose
        }
        ctx.stroke()
        ctx.setLineDash([])
        if (attempt.turnX !== null) {
          const turn = attempt.frames.find((pose) => pose.x === attempt.turnX)
          if (turn && turn.frame <= f * lastFrame) {
            ctx.beginPath()
            ctx.arc(turn.x, turn.z, dash ? 0.23 : 0.14, 0, Math.PI * 2)
            ctx.strokeStyle = colour
            ctx.lineWidth = 0.065
            ctx.stroke()
          }
        }
        if (!dash) {
          drawPlanCar(ctx, { x: current.waitingX, z: layout.waitingZ, heading: 0 }, 'myvi', '#9c7461')
          drawPlanCar(ctx, current, actual.vehicle, 'rgba(255,218,90,.85)')
          // People crossing at the same moment of the learner's attempt.
          if (walkers.length && current.clock !== undefined) {
            const shown = Math.min(Math.round(f * lastFrame), actual.frames.at(-1)!.frame)
            const clock = current.clock + Math.max(0, shown - current.frame)
            for (const p of walkerPoses(walkers, clock, actual.course, actual.vehicle)) {
              if (!p) continue
              ctx.beginPath()
              ctx.arc(p.x, p.z, 0.32, 0, Math.PI * 2)
              ctx.fillStyle = '#bc4f2f'
              ctx.fill()
              ctx.lineWidth = 0.08
              ctx.strokeStyle = '#fffdeb'
              ctx.stroke()
            }
          }
        }
      }
      if (f < 1) id = requestAnimationFrame(paint)
    }
    id = requestAnimationFrame(paint)
    return () => cancelAnimationFrame(id)
  }, [actual, example, reference, play, trigger, step])
  const result = personalResult(actual, step, delta)
  const hillLane = courses[actual.course].kind === 'hill'
  const previousTurn = prior && pointed ? turnError(prior, reference) : null
  const finished = !example && actual.complete && !actual.contact && !actual.touches && step === 2
  const comparisonTouches = prior && !example ? prior.touches : reference.touches
  const lesson =
    typeof trigger === 'object'
      ? 'Can we drive my drill again, with the same people and cars, and check when I turn?'
      : trigger === 'traffic'
        ? 'Can we repeat the park with a car waiting behind me and check when I turn?'
        : trigger === 'pedestrian'
          ? 'Can we practise reversing where people cross behind the car, so I learn to stop and wait?'
          : 'Can I try the turn before you give me the marker?'
  return (
    <section className={styles.review} aria-label="Attempt debrief">
      <header className={styles.reviewHead}>
        <Brand />
        <div className={styles.reviewTools}>
          <button className="ll-text-button" onClick={onSettings}>
            Settings
          </button>
          <ThemeSwitch />
        </div>
      </header>
      <small>
        {example ? 'Illustrated example' : 'Personal replay'} · {courses[actual.course].name} ·{' '}
        {vehicles[actual.vehicle].name} · Step {step + 1} of 3
      </small>
      <h2 ref={heading} tabIndex={-1}>
        {example ? 'Example attempt' : 'Your attempt'}
      </h2>
      <h3>
        {example
          ? hillLane
            ? 'How to move off without rolling back'
            : pointed
              ? 'How to park without contact'
              : 'How to turn around without contact'
          : result.heading}
      </h3>
      <p className={styles.reviewLead}>
        {example
          ? hillLane
            ? 'Watch the gold car stop at the STOP line, hold the brake, and climb to the FINISH line. This demonstration is separate from your saved attempts.'
            : pointed
              ? 'Watch the gold car reverse into the marked bay. This demonstration is separate from your saved attempts.'
              : 'Watch the gold car turn around in three moves. This demonstration is separate from your saved attempts.'
          : result.instruction}
      </p>
      <div className={styles.reviewNext}>
        {example ? (
          <button className="ll-action" onClick={onClose}>
            Back to street
          </button>
        ) : onAdvance ? (
          <button className="ll-action" onClick={onAdvance}>
            Advance to step {step + 2}
          </button>
        ) : finished ? (
          <Link className="ll-action" href="/journal/history">
            View Session History ↗
          </Link>
        ) : (
          <button className="ll-action" onClick={onRetry}>
            Retry this step
          </button>
        )}
      </div>
      {!example && <AttemptReview actual={actual} reference={reference} trigger={trigger} step={step} voice={voice} />}
      <canvas
        width={700}
        height={220}
        ref={canvas}
        aria-label={
          example ? 'Overhead replay of a clean park' : 'Overhead replay with the driven path and clean reference'
        }
      />
      <p>
        {example
          ? 'The gold line shows where to drive. The ring marks where to start turning.'
          : 'Rings mark the first turn. Solid gold · Your path　 Dashed green · Clean reference'}
      </p>
      <div className={styles.actions}>
        <button onClick={() => setPlay((x) => x + 1)}>Replay path</button>
        {(example || onAdvance || finished) && <button onClick={onRetry}>Retry this step</button>}
        {!example && <button onClick={onClose}>Back to street</button>}
        {!finished && <Link href="/journal/history">View Session History ↗</Link>}
      </div>
      <details className={styles.reviewDetails}>
        <summary>{example ? 'Example details' : 'Compare this attempt'}</summary>
        {!example && (
          <div className={styles.reviewMetrics}>
            <div>
              <small>{prior ? 'Previous attempt' : 'Reference park'}</small>
              <b>
                {comparisonTouches} {comparisonTouches === 1 ? 'touch' : 'touches'}
              </b>
            </div>
            <div>
              <small>This attempt</small>
              <b>
                {actual.touches} {actual.touches === 1 ? 'touch' : 'touches'}
              </b>
            </div>
          </div>
        )}
        <p>
          {actual.touches} kerb {actual.touches === 1 ? 'touch' : 'touches'}.{' '}
          {hillLane
            ? `${rollbackText(actual.rollback ?? 0)}. ${actual.complete ? 'Crossed the FINISH line.' : 'Attempt ended before the FINISH line.'}`
            : courses[actual.course].kind === 'turn'
              ? actual.touches
                ? 'Touched the kerb.'
                : actual.complete
                  ? 'Turned around in three moves.'
                  : 'Attempt ended before the turn.'
              : actual.complete
                ? 'Parked in the bay.'
                : 'Attempt ended before parking.'}
          {actual.contacts
            .filter((c) => c !== 'kerb')
            .map((c) => (
              <span key={c}> Contact with {c}.</span>
            ))}
        </p>
        {!example && delta !== null && <p>Your first turn was {turnDescription(delta)}.</p>}
        {prior && !example && (
          <p>
            Your previous attempt{' '}
            {courses[prior.course].kind === 'turn'
              ? prior.complete
                ? 'turned around'
                : 'ended before the turn'
              : prior.complete
                ? 'ended in the bay'
                : 'ended before parking'}
            .{previousTurn !== null && ` Its first turn was ${turnDescription(previousTurn)}.`}
          </p>
        )}
        {cue && <p className={styles.reviewCue}>GostanAI · {cue}</p>}
        <p>Next lesson · “{lesson}”</p>
      </details>
      <small>Practice drill · Not official JPJ scoring</small>
      <p>
        <small>
          Pilot idea: delivery-driver onboarding · Could a difficult kerbside stop from a ride-along become a practice
          drill like this?
        </small>
      </p>
    </section>
  )
}

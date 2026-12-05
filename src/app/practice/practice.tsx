'use client'
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { finishes } from '@/lib/street/vehicle-appearance'
import { courses, vehicles, type CourseId, type VehicleId } from '@/lib/street/courses'
import type { PracticeSetup } from '@/components/gostan/practice-setup'
import { Button } from '@/components/ui/button'
import { SetupDrawer } from './setup-drawer'
import { CourseMap } from './course-map'
import { condition, type Mix, type Trigger, type State } from '@/lib/street/simulation'
import { summary } from '@/lib/street/compose'
import { customStepName } from '@/lib/street/journal-drill'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Glyph, ThemeSwitch } from '@/components/gostan/brand'
import { SimulatorSettings } from '@/components/gostan/simulator-settings'
import { getPreferences, setPreferences, usePreferences, stepNames, saveAttempt } from '@/lib/gostan/device'
import { speak, stopSpeech, transcript, type CoachCue } from '@/lib/gostan/speech'
import { demonstration, replay, turnError, type Attempt } from '@/lib/street/replay'
import { captureSnapshot } from '@/lib/coach/snapshot'
import { CoachDialogue, CoachHub } from './coach-hud'
import { CoachPanel } from './coach-panel'
import { neutral } from '@/lib/controller/client'
import { usePhoneRelay } from './pair-phone'
import { usePhoneQuestions } from './phone-questions'
import { perspectives, runStreet, type Perspective } from './run-street'
import { SteeringWheel } from './steering-wheel'
import { SteerGuide } from './steer-guide'
import { drivingSound } from './driving-sound'
import { Debrief } from './debrief'
import { Portrait } from './portrait'
import warningStyles from './collision-warning.module.css'
import styles from './practice.module.css'
const touchPointer = () => matchMedia('(pointer: coarse)')
function subscribePointer(update: () => void) {
  const query = touchPointer()
  query.addEventListener('change', update)
  return () => query.removeEventListener('change', update)
}
const controls = [
  ['←', 'arrowleft', 'Steer left'],
  ['↓', 'arrowdown', 'Reverse'],
  ['↑', 'arrowup', 'Forward'],
  ['→', 'arrowright', 'Steer right'],
  ['Brake', ' ', 'Brake']
] as const
// Like an automatic in gear: after W or S is released the car keeps rolling at 0.5 m/s
// (1.6 m/s is full drive) until the brake. Recorded as a fractional drive, so replays stay exact.
const creep = 0.5 / 1.6
function guide(course: CourseId, vehicle: VehicleId) {
  const car = finishes[vehicle].cue
  if (courses[course].kind === 'turn')
    return (
      'Turn the ' +
      car +
      ' around in three moves: forward on full right lock, reverse on full left lock, then forward to straighten. Brake to finish. Practice only, not official JPJ scoring.'
    )
  if (courses[course].kind === 'hill')
    return (
      'Drive the ' +
      car +
      ' up to the STOP line and hold Space to brake. Then accelerate to the FINISH line without rolling back more than 30 cm. Practice only, not official JPJ scoring.'
    )
  if (course === 'training-range')
    return (
      'Reverse the ' +
      car +
      ' into the yellow box between the striped poles. Steer left to enter, then right to straighten. Practice only, not official JPJ scoring.'
    )
  return courses[course].kind === 'parallel'
    ? 'Reverse the ' + car + ' into the marked bay. Steer left to enter, then right to straighten.'
    : 'Reverse the ' +
        car +
        ' toward the market bay. Steer left into the opening, then straighten when facing the aisle.'
}
export function Practice({
  livePortrait,
  initialTrigger = 'traffic',
  initialStep = 0,
  initialCourse = 'parallel',
  initialVehicle = 'myvi',
  onSetupChange,
  reading,
  drill,
  onPlan
}: {
  livePortrait: boolean
  /** A composed drill replaces the single-worry ladder; `initialTrigger` still guides the coach. */
  drill?: Mix
  onPlan?: () => void
  initialCourse?: CourseId
  initialVehicle?: VehicleId
  onSetupChange?: (next: PracticeSetup) => void
  initialStep?: number
  initialTrigger?: Trigger
  reading?: { source: string; cause: string }
}) {
  const router = useRouter()
  const prefs = usePreferences()
  const [setup, setSetup] = useState<PracticeSetup>({ course: initialCourse, vehicle: initialVehicle })
  const { course, vehicle } = setup
  const [speed, setSpeed] = useState(0),
    [paused, setPaused] = useState(false),
    [subtitle, setSubtitle] = useState<CoachCue | null>(null)
  const [connection, setConnection] = useState('Keyboard ready')
  const touch = useSyncExternalStore(
    subscribePointer,
    () => touchPointer().matches,
    () => false
  )
  const pairLabel = touch && connection === 'Keyboard ready' ? 'Pair another phone' : connection
  const mapDialog = useRef<HTMLDialogElement>(null)
  const [mapState, setMapState] = useState<State | null>(null)
  const settings = useRef<HTMLDialogElement>(null),
    attemptId = useRef(''),
    held = useRef(false)
  const [started, setStarted] = useState(false)
  const [trigger, setTrigger] = useState(initialTrigger),
    [step, setStep] = useState(initialStep),
    [status, setStatus] = useState(() => guide(initialCourse, initialVehicle))
  const [mode, setMode] = useState('Loading street'),
    [camera, setCamera] = useState<Perspective>('Training')
  const [collision, setCollision] = useState({ kind: '', count: 0 })
  const [touches, setTouches] = useState(0),
    [done, setDone] = useState(false),
    [muted, setMuted] = useState(false)
  const [review, setReview] = useState<{ track: Attempt; example: boolean } | null>(null),
    [prior, setPrior] = useState<Attempt | null>(null)
  const [reaction, setReaction] = useState<'relaxed' | 'determined' | 'sheepish' | 'happy'>('relaxed')
  const [talkTarget, setTalkTarget] = useState<HTMLDivElement | null>(null)
  const practiceControl = useRef({ revision: 0, held: false, reviewed: false })
  const streetReady = useRef(false)
  const host = useRef<HTMLDivElement>(null),
    keys = useRef(new Set<string>()),
    gear = useRef(0),
    stalled = useRef(false),
    phone = useRef(neutral())
  const { disconnectPhone, phoneError } = usePhoneRelay(phone, practiceControl, streetReady, setConnection)
  // Retry on the phone is the desktop's own Retry: it closes a review and restarts the same step.
  const phoneQuestion = usePhoneQuestions(connection === 'Phone paired' || connection === 'Phone connected', (c) => {
    if (c.kind === 'advance') {
      // Next step from the phone is the desktop's own Advance: only after a passed review.
      if (review && done && step < 2 && !review.example) {
        restart(trigger, step + 1)
        setStatus('Next step from phone')
      } else setStatus('Pass this step to move on')
      return
    }
    if (c.kind !== 'retry') return
    restart()
    setStatus('Retry from phone')
  })
  const runtime = useRef<Awaited<ReturnType<typeof runStreet>>>(undefined),
    config = useRef({ trigger: initialTrigger, step: initialStep }),
    composed = useRef(drill)
  const audio = useRef<ReturnType<typeof drivingSound> | null>(null),
    unlocked = useRef(false),
    mute = useRef(false),
    reviewing = useRef(false)
  function keep(track: Attempt) {
    if (!attemptId.current) attemptId.current = Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-')
    const exercise = composed.current ?? config.current.trigger
    saveAttempt(
      attemptId.current,
      config.current.trigger,
      config.current.step,
      track,
      turnError(track, replay(exercise, config.current.step, false, track.course, track.vehicle)),
      track.course,
      track.vehicle,
      composed.current
    )
  }
  function say(cue: CoachCue) {
    setSubtitle(cue)
    if (!mute.current) speak(cue)
  }
  function unlock() {
    if (getPreferences().effects && !mute.current && !unlocked.current && audio.current) {
      unlocked.current = true
      void audio.current.enable().catch(() => {
        unlocked.current = false
      })
    }
  }
  useEffect(() => {
    if (!prefs.voice) stopSpeech()
  }, [prefs.voice])
  useEffect(() => {
    if (!prefs.effects) {
      audio.current?.mute()
      unlocked.current = false
    }
  }, [prefs.effects])
  function release() {
    keys.current.clear()
    gear.current = 0
    phone.current = neutral()
    audio.current?.travel(false)
  }
  function setPhoneHold(held: boolean, reviewed = false) {
    practiceControl.current = { revision: practiceControl.current.revision + 1, held, reviewed }
    phone.current = neutral()
  }
  function keepDriving() {
    setCollision((last) => ({ ...last, kind: '' }))
    host.current?.focus({ preventScroll: true })
  }
  const collisionKey = useEffectEvent((key: string) => {
    if (!collision.kind || held.current) return false
    if (key === 'r') restart()
    else keepDriving()
    return true
  })
  const pauseKey = useEffectEvent(() => togglePause(!held.current))
  useEffect(() => {
    const container = host.current
    if (!container) return
    const controller = new AbortController()
    audio.current = drivingSound()
    unlocked.current = false
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (
        (k === 'p' || k === 'r' || k === 'escape') &&
        e.type === 'keydown' &&
        !e.repeat &&
        !reviewing.current &&
        !e.metaKey &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.shiftKey &&
        !document.querySelector('dialog[open], [role="dialog"][data-state="open"]') &&
        !(e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('input,textarea,select')))
      ) {
        if (k === 'p') {
          e.preventDefault()
          pauseKey()
        } else if (collisionKey(k)) e.preventDefault()
        return
      }
      if (!['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'h', 'q', 'e', ' '].includes(k))
        return
      if (e.type === 'keyup') {
        keys.current.delete(k)
        return
      }
      if (
        reviewing.current ||
        held.current ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        (e.target instanceof HTMLElement &&
          (e.target.isContentEditable ||
            e.target.closest('input,textarea,select') ||
            // Space still activates a focused button or link.
            (k === ' ' && e.target.closest('button,a,summary'))))
      )
        return
      e.preventDefault()
      unlock()
      // A brake tap counts even if it is shorter than one frame.
      if (k === ' ') gear.current = 0
      keys.current.add(k)
    }
    const cb = {
      input: () => {
        // A late poll on a slow link must not read as the brake now that braking takes distance:
        // hold a lapsed phone input 250 ms. Disconnect, pause and relay errors still clear it at once.
        const p = phone.current.expires + 250 > performance.now() ? phone.current : neutral(),
          k = keys.current
        const drive = Number(k.has('w') || k.has('arrowup')) - Number(k.has('s') || k.has('arrowdown'))
        const steer = Number(k.has('d') || k.has('arrowright')) - Number(k.has('a') || k.has('arrowleft'))
        const pressing = k.has('s') || k.has('w') || k.has('arrowup') || k.has('arrowdown')
        // A held key selects the gear; the brake or any live phone input returns to neutral.
        // After a contact, stay in neutral until the drive key is let go.
        if (!pressing) stalled.current = false
        if (pressing && drive && !stalled.current) gear.current = drive
        if (k.has(' ') || p.expires > 0) gear.current = 0
        return {
          drive: k.has(' ') ? 0 : pressing ? drive : p.expires > 0 ? p.drive : gear.current * creep,
          steer: steer || p.steer,
          hint: k.has('h'),
          look: Number(k.has('e')) - Number(k.has('q')),
          // Only a held brake holds the car on the hill; a live phone at zero counts as braking.
          brake: k.has(' ') || (!pressing && p.expires > 0 && p.drive === 0)
        }
      },
      started: () => setStarted(true),
      instrument: setSpeed,
      travel: (moving: boolean) => audio.current?.travel(moving),
      status: (text: string) => {
        setStatus(text)
        setSubtitle(null)
        if (text === 'Turn in now.') {
          setReaction('determined')
          say('turn')
        }
      },
      impact: (kind: string) => {
        audio.current?.hit(kind)
        if (kind !== 'horn') {
          setCollision((last) => ({ kind, count: last.count + 1 }))
          gear.current = 0
          stalled.current = true
          setReaction('sheepish')
          if (kind === 'kerb') {
            setTouches((n) => n + 1)
            say('kerb')
          }
          const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches
          container.animate(
            quiet
              ? [{ outline: '3px solid #bc7647' }, { outline: '3px solid transparent' }]
              : [
                  { transform: 'translateX(0px)' },
                  { transform: 'translateX(3px)' },
                  { transform: 'translateX(-2px)' },
                  { transform: 'translateX(0px)' }
                ],
            { duration: quiet ? 350 : 120 }
          )
        }
      },
      finish: (track: Attempt) => {
        keep(track)
        if (track.complete && !track.contact) say('clear')
        setDone(track.complete && !track.contact)
        setReaction(track.contact ? 'sheepish' : 'happy')
        reviewing.current = true
        setPhoneHold(true, track.frames.length > 1)
        release()
        setReview({ track, example: false })
      }
    }
    void runStreet(container, controller.signal, cb, course, vehicle)
      .then((run) => {
        if (!run || controller.signal.aborted) return
        runtime.current = run
        run.reset(composed.current ?? config.current.trigger, config.current.step)
        if (held.current) run.pause(true)
        const initial = run.is3D ? getPreferences().camera : 'Training'
        run.camera(initial)
        setCamera(initial)
        // runStreet queues its first draw before resolving. Wait for that draw
        // before allowing the phone to start its short input lease.
        setMode(run.is3D ? 'Street view' : 'Plan view')
        requestAnimationFrame(() => {
          if (!controller.signal.aborted) streetReady.current = true
        })
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('Street could not load. Reload this page to retry.')
      })
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', release)
    document.addEventListener('visibilitychange', release)
    return () => {
      stopSpeech()
      controller.abort()
      streetReady.current = false
      runtime.current = undefined
      release()
      audio.current?.dispose()
      audio.current = null
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', release)
    }
  }, [course, vehicle])
  useEffect(() => {
    if (!window.location.hash) host.current?.closest('section')?.scrollIntoView({ block: 'start' })
  }, [])
  const wasReviewOpen = useRef(false)
  useLayoutEffect(() => {
    if (wasReviewOpen.current && !review) {
      host.current?.focus({ preventScroll: true })
      host.current?.scrollIntoView({ block: 'nearest' })
    }
    wasReviewOpen.current = !!review
  }, [review])
  function changeSetup(nextSetup: PracticeSetup) {
    if (nextSetup.course === course && nextSetup.vehicle === vehicle) return
    runtime.current?.pause(true)
    setMode('Loading street')
    restart(trigger, 0, nextSetup)
    setSetup(nextSetup)
    if (onSetupChange) onSetupChange(nextSetup)
    else {
      const link = new URL(window.location.href)
      link.searchParams.set('course', nextSetup.course)
      link.searchParams.set('vehicle', nextSetup.vehicle)
      if (!drill) link.searchParams.set('ladder', trigger)
      link.searchParams.set('step', '1')
      window.history.replaceState(window.history.state, '', link)
    }
  }
  function restart(next = trigger, level = step, changedSetup?: PracticeSetup) {
    const last = runtime.current?.track()
    if (changedSetup || next !== trigger || level !== step) setPrior(null)
    else if (last && last.frames.length > 1) setPrior(last)
    stopSpeech()
    setSubtitle(null)
    attemptId.current = ''
    held.current = false
    setPaused(false)
    config.current = { trigger: next, step: level }
    release()
    setPhoneHold(false)
    setTrigger(next)
    setStep(level)
    setStatus(guide(changedSetup?.course ?? course, changedSetup?.vehicle ?? vehicle))
    setTouches(0)
    setCollision({ kind: '', count: 0 })
    setReaction('relaxed')
    setStarted(false)
    setDone(false)
    setReview(null)
    reviewing.current = false
    if (changedSetup) return
    runtime.current?.reset(drill ?? next, level)
    if (!review && !setupOpen) {
      host.current?.focus({ preventScroll: true })
      host.current?.scrollIntoView({ block: 'nearest' })
    }
  }
  function openReview(example: boolean) {
    const track = example ? demonstration(drill ?? trigger, step, course, vehicle) : runtime.current?.track()
    if (!track) return
    if (!example) keep(track)
    stopSpeech()
    setSubtitle(null)
    release()
    setPhoneHold(true, !example && track.frames.length > 1)
    runtime.current?.pause(true)
    reviewing.current = true
    setReview({ track, example })
  }
  const readSteering = useCallback(() => runtime.current?.pose().steering, [])
  const rules = condition(drill ?? trigger, step, course, vehicle)
  function togglePause(value: boolean) {
    release()
    stopSpeech()
    setPhoneHold(value)
    held.current = value
    setPaused(value)
    runtime.current?.pause(value)
  }
  const pausedBeforeOverlay = useRef(false)
  const [setupOpen, setSetupOpen] = useState(false)
  const setupFocus = useRef<HTMLElement | null>(null)
  function openSetup() {
    setupFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    pausedBeforeOverlay.current = held.current
    togglePause(true)
    setSetupOpen(true)
  }
  function closeSetup() {
    setSetupOpen(false)
    if (!pausedBeforeOverlay.current) togglePause(false)
  }
  function driveSetup() {
    setupFocus.current = host.current
    setSetupOpen(false)
    togglePause(false)
  }
  function openMap() {
    const pose = runtime.current?.pose()
    if (!pose) return
    pausedBeforeOverlay.current = held.current
    togglePause(true)
    setMapState(pose)
    mapDialog.current?.showModal()
  }
  function openSettings() {
    pausedBeforeOverlay.current = held.current || reviewing.current
    if (!reviewing.current) togglePause(true)
    settings.current?.showModal()
  }
  function closeOverlay(dialog: HTMLDialogElement | null) {
    if (!dialog?.open) return
    dialog.close()
    stopSpeech()
    setMapState(null)
    if (!pausedBeforeOverlay.current) togglePause(false)
  }
  return (
    <section className={'ll-product ' + styles.practice}>
      {collision.kind && !review && !paused && (
        <section className={warningStyles.notice} aria-label="Collision warning">
          <div role="alert" aria-atomic="true" className={warningStyles.message}>
            <strong>
              {collision.kind === 'pedestrian'
                ? 'You hit a person crossing. Stop and check the path.'
                : collision.kind === 'street end'
                  ? 'You reached the end of the street.'
                  : `You hit the ${collision.kind}.`}
            </strong>
            <span>
              {collision.count} {collision.count === 1 ? 'hit' : 'hits'} this run.
            </span>
          </div>
          <div className={warningStyles.actions}>
            <button type="button" aria-keyshortcuts="Escape" onClick={keepDriving}>
              Keep driving
            </button>
            <button type="button" aria-keyshortcuts="R" onClick={() => restart()}>
              Restart run <kbd aria-hidden="true">R</kbd>
            </button>
            <button type="button" onClick={() => openReview(false)}>
              End run and review
            </button>
          </div>
        </section>
      )}
      <div hidden={!!review}>
        <div className={styles.street} data-seated={camera === "Driver's Seat" || undefined}>
          <div
            ref={host}
            role="region"
            tabIndex={0}
            className={styles.viewport}
            aria-label={
              courses[course].name +
              '. Drive the ' +
              vehicles[vehicle].name +
              (touch ? ' with the on-screen arrows.' : ' with WASD or the arrow keys.')
            }
          />
          {camera === 'Follow' && <span className={styles.rearLabel}>Rear view</span>}
          {camera === "Driver's Seat" && mode === 'Street view' && (
            <SteerGuide
              read={() => runtime.current?.pose()}
              hint={() => keys.current.has('h')}
              cue={rules.cue}
              testsTurnCue={!!drill || trigger === 'marker'}
            />
          )}
          <div className={styles.hudTop}>
            <div className={styles.identity}>
              <small>Practice Step {step + 1} of 3</small>
              <h1>{drill ? (drill.names?.[step] ?? customStepName(step)) : stepNames[trigger][step]}</h1>
              <h2 className={styles.courseHeading}>
                <Button
                  variant="ghost"
                  className={styles.setupLink}
                  aria-haspopup="dialog"
                  aria-expanded={setupOpen}
                  onClick={openSetup}
                >
                  {courses[course].name} · {finishes[vehicle].name} <Glyph name="caret-down" size={13} />
                </Button>
              </h2>
              <div className={styles.conditionReadout}>
                <span>
                  {courses[course].kind === 'turn'
                    ? 'Two kerbs · Brake to finish'
                    : courses[course].kind === 'hill'
                      ? 'Stop at the line · hold · move off'
                      : drill
                        ? summary(rules)
                        : trigger === 'traffic'
                          ? 'Waiting car · ' + rules.lengths + ' lengths'
                          : trigger === 'pedestrian'
                            ? rules.walkers.length +
                              (rules.walkers.length === 1 ? ' person' : ' people') +
                              ' crossing behind'
                            : rules.cue === 'auto'
                              ? 'Automatic turn cue'
                              : rules.cue === 'request'
                                ? touch
                                  ? 'Hold the cue button when you need help turning'
                                  : 'Hold H for the turn cue'
                                : 'No turn cue'}
                </span>
              </div>
            </div>
            <div className={styles.hudTools}>
              <div className={styles.hudExtras}>
                <button
                  className={styles.gear}
                  aria-label="Open course map"
                  title="Course map"
                  onClick={openMap}
                  disabled={mode === 'Loading street'}
                >
                  <Glyph name="map-trifold" />
                </button>
                <button className={styles.gear} aria-label="Simulator settings" onClick={openSettings}>
                  <Glyph name="gear" />
                </button>
                <ThemeSwitch />
              </div>
              {/* Pairing, then the View button flush right, in every view. */}
              <div className={styles.hudPrimary}>
                <Link
                  className={styles.connection}
                  title={pairLabel}
                  href="/pair"
                  onNavigate={(event) => {
                    event.preventDefault()
                    disconnectPhone()
                    const params = new URLSearchParams(window.location.search)
                    if (onPlan) {
                      params.set('ladder', trigger)
                      params.set('step', String(step + 1))
                      params.set('course', course)
                      params.set('vehicle', vehicle)
                    }
                    const query = params.toString()
                    const next = '/practice' + (query ? '?' + query : '')
                    router.push('/pair?next=' + encodeURIComponent(next))
                  }}
                >
                  <Glyph name={!touch && connection === 'Keyboard ready' ? 'keyboard' : 'device-mobile'} size={17} />
                  {pairLabel}
                </Link>
                <button
                  className={styles.viewSwitch}
                  title="Change the camera view"
                  disabled={mode !== 'Street view'}
                  onClick={(event) => {
                    const next = perspectives[(perspectives.indexOf(camera) + 1) % perspectives.length]
                    runtime.current?.camera(next)
                    setCamera(next)
                    // After a mouse press, give Space back to the brake instead of this button.
                    if (event.detail > 0) event.currentTarget.blur()
                  }}
                >
                  <Glyph name="arrows-counter-clockwise" size={16} />
                  <span>
                    <span className={styles.viewPrefix}>View: </span>
                    {camera}
                  </span>
                </button>
              </div>
            </div>
          </div>
          <div className={styles.bottomStack}>
            <div className={styles.hudBottom}>
              <div className={styles.gauges}>
                <div>
                  <small>Speed</small>
                  <b>
                    {Math.abs(speed)} <i>km/h</i>
                  </b>
                </div>
                <div>
                  <small>Gear</small>
                  <b>{speed < 0 ? 'R' : speed > 0 ? 'D' : 'N'}</b>
                </div>
                <div>
                  <small>
                    Kerb touches<span className="sr-only"> · </span>
                  </small>
                  <b>{touches}</b>
                </div>
              </div>
              <CoachDialogue className={styles.coach}>
                <small className={styles.coachName}>GostanAI</small>
                <p role="status">{status}</p>
                {subtitle && (
                  <span className={styles.caption} lang={prefs.language}>
                    {transcript[subtitle][prefs.language]}
                  </span>
                )}
                <CoachPanel
                  remoteQuestion={phoneQuestion}
                  trigger={trigger}
                  note={reading?.cause}
                  voice={prefs.voice && !muted}
                  language={prefs.language}
                  disabled={!!review || paused || mode === 'Loading street'}
                  talkTarget={talkTarget}
                  onTalkStart={() => {
                    stopSpeech()
                    setSubtitle(null)
                  }}
                  getSnapshot={() => {
                    const state = runtime.current?.pose()
                    const track = runtime.current?.track()
                    return state && track
                      ? captureSnapshot({
                          state,
                          track,
                          trigger: config.current.trigger,
                          step: config.current.step,
                          speedKmh: speed
                        })
                      : null
                  }}
                />
              </CoachDialogue>
              <CoachHub className={styles.face} portrait={<Portrait available={livePortrait} reaction={reaction} />}>
                <button
                  aria-pressed={paused}
                  aria-keyshortcuts="P"
                  onClick={(event) => {
                    togglePause(!paused)
                    if (event.detail > 0) event.currentTarget.blur()
                  }}
                >
                  <Glyph name={paused ? 'play' : 'pause'} size={16} />
                  {paused ? 'Resume session' : 'Pause session'}
                </button>
                {/* The Talk button from the coach panel renders here. */}
                <div ref={setTalkTarget} className={styles.talkSlot} />
                <button
                  aria-label={prefs.voice ? 'Mute coach voice' : 'Unmute coach voice'}
                  aria-pressed={!prefs.voice}
                  onClick={(event) => {
                    if (prefs.voice) stopSpeech()
                    setPreferences({ voice: !prefs.voice })
                    if (event.detail > 0) event.currentTarget.blur()
                  }}
                >
                  <Glyph name={prefs.voice ? 'speaker-high' : 'speaker-slash'} size={16} />
                  {prefs.voice ? 'Mute' : 'Unmute'}
                </button>
              </CoachHub>
            </div>
            <div className={styles.controlsOverlay}>
              <div className={styles.controlRow}>
                <div className={styles.drivingKeys} role="group" aria-label="Driving keys">
                  {controls.map(([symbol, key, label]) => (
                    <Button
                      variant="secondary"
                      className={symbol.length > 1 ? `${styles.key} ${styles.wordKey}` : styles.key}
                      key={key}
                      aria-label={label}
                      disabled={paused || mode === 'Loading street'}
                      onPointerDown={(e) => {
                        if (reviewing.current || held.current) return
                        unlock()
                        e.currentTarget.setPointerCapture(e.pointerId)
                        if (key === ' ') gear.current = 0
                        keys.current.add(key)
                      }}
                      onLostPointerCapture={() => keys.current.delete(key)}
                    >
                      {symbol}
                    </Button>
                  ))}
                  {rules.cue === 'request' && (
                    <Button
                      variant="secondary"
                      disabled={paused}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId)
                        keys.current.add('h')
                      }}
                      onLostPointerCapture={() => keys.current.delete('h')}
                    >
                      Hold for cue
                    </Button>
                  )}
                </div>
                <p className={touch ? styles.hint + ' ' + styles.touchHint : styles.hint}>
                  {touch
                    ? 'Drive on this phone. Hold ↑ or ↓ to move and ← or → to steer. Tap Brake to stop.'
                    : 'WASD or arrows · Space to brake · The car creeps until you brake · Hold T to talk · P to pause'}
                  {!touch && camera === "Driver's Seat" && ' · Hold Q or E to look'}
                </p>
              </div>
              <div className={styles.actionBar} role="group" aria-label="Practice controls">
                <span className={styles.modeChip}>{mode}</span>

                {camera !== "Driver's Seat" && <SteeringWheel read={readSteering} seated={false} />}
                <Button
                  variant="secondary"
                  aria-pressed={muted}
                  onClick={() => {
                    mute.current = !mute.current
                    setMuted(mute.current)
                    if (mute.current) {
                      stopSpeech()
                      unlocked.current = false
                      audio.current?.mute()
                    } else unlock()
                  }}
                >
                  {muted ? 'Unmute sound' : 'Mute sound'}
                </Button>
                <Button variant="secondary" disabled={!started} onClick={() => openReview(false)}>
                  End and review
                </Button>
                <Button variant="secondary" onClick={() => openReview(true)}>
                  Watch an example correction
                </Button>
                <Button variant="secondary" onClick={() => restart()}>
                  Reset attempt
                </Button>
                {connection !== 'Keyboard ready' && (
                  <Button variant="secondary" onClick={disconnectPhone}>
                    Disconnect phone
                  </Button>
                )}
              </div>
              {phoneError && (
                <p className={styles.phoneError} role="alert">
                  {phoneError}
                </p>
              )}
            </div>
          </div>
          {paused && (
            <div className={styles.pauseNotice}>
              Session paused <small>Press P or open GostanAI to resume</small>
            </div>
          )}
          <SetupDrawer
            open={setupOpen}
            onOpenChange={(open) => (open ? openSetup() : closeSetup())}
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              setupFocus.current?.focus({ preventScroll: true })
            }}
            setup={setup}
            onChange={changeSetup}
            onDrive={driveSetup}
            trigger={trigger}
            onExampleChange={(next) => {
              restart(next, 0)
              togglePause(true)
            }}
            reading={reading}
            onPlan={onPlan}
          />
        </div>
      </div>
      {review && (
        <Debrief
          actual={review.track}
          example={review.example}
          trigger={drill ?? trigger}
          step={step}
          prior={prior}
          cue={subtitle ? transcript[subtitle][prefs.language] : null}
          voice={prefs.voice && !muted}
          onSettings={openSettings}
          onRetry={() => restart()}
          onAdvance={done && step < 2 && !review.example ? () => restart(trigger, step + 1) : undefined}
          onClose={() => {
            setReview(null)
            reviewing.current = false
            togglePause(false)
          }}
        />
      )}
      <dialog
        ref={mapDialog}
        className={'ll-dialog ' + styles.mapDialog}
        aria-labelledby="course-map-title"
        onCancel={(event) => {
          event.preventDefault()
          closeOverlay(event.currentTarget)
        }}
      >
        <div className={styles.mapHeader}>
          <h2 id="course-map-title">Course Map</h2>
          <button
            className="ll-icon-button"
            aria-label="Close course map"
            onClick={() => closeOverlay(mapDialog.current)}
          >
            <Glyph name="x" />
          </button>
        </div>
        {mapState && <CourseMap state={mapState} />}
        <button className="ll-action" onClick={() => closeOverlay(mapDialog.current)}>
          Return to session
        </button>
      </dialog>
      <dialog
        ref={settings}
        className={'ll-dialog ' + styles.settings}
        aria-labelledby="in-game-settings"
        onCancel={(event) => {
          event.preventDefault()
          closeOverlay(event.currentTarget)
        }}
      >
        <div>
          <h2 id="in-game-settings">Simulator Settings</h2>
          <button className="ll-icon-button" aria-label="Close settings" onClick={() => closeOverlay(settings.current)}>
            <Glyph name="x" />
          </button>
        </div>
        {(paused || review) && <SimulatorSettings />}
        <button className="ll-action" onClick={() => closeOverlay(settings.current)}>
          Return to session
        </button>
      </dialog>
    </section>
  )
}

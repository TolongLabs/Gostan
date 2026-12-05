'use client'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { finishes } from '@/lib/street/vehicle-appearance'
import { courses, vehicles, type CourseId, type VehicleId } from '@/lib/street/courses'
import { PracticeSetupPicker, type PracticeSetup } from '@/components/gostan/practice-setup'
import { CourseMap } from './course-map'
import { condition, type Mix, type Trigger, type State } from '@/lib/street/simulation'
import { drillStepNames, summary } from '@/lib/street/compose'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Glyph, ThemeSwitch } from '@/components/gostan/brand'
import { SimulatorSettings } from '@/components/gostan/simulator-settings'
import { getPreferences, setPreferences, usePreferences, stepNames, saveAttempt } from '@/lib/gostan/device'
import { speak, stopSpeech, transcript, type CoachCue } from '@/lib/gostan/speech'
import { replay, turnError, type Attempt } from '@/lib/street/replay'
import { captureSnapshot } from '@/lib/coach/snapshot'
import { CoachFold } from './coach-fold'
import { CoachPanel } from './coach-panel'
import { neutral } from '@/lib/controller/client'
import { usePhoneRelay } from './pair-phone'
import { perspectives, runStreet, type Perspective } from './run-street'
import { SteeringWheel } from './steering-wheel'
import { drivingSound } from './driving-sound'
import { Debrief } from './debrief'
import { Portrait } from './portrait'
import styles from './practice.module.css'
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
  return course === 'parallel'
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
  /** A composed drill replaces the single-worry ladder; `initialTrigger` still names it for the journal. */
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
  // The coach dialogue appears when GostanAI says something and fades about 6 s later,
  // unless the pointer or focus is on it. The portrait opens the session bubbles.
  const coachBox = useRef<HTMLDivElement>(null)
  const [coachShown, setCoachShown] = useState(false),
    [coachPinned, setCoachPinned] = useState(false),
    [faceOpen, setFaceOpen] = useState(false)
  useEffect(() => {
    const node = coachBox.current
    if (!node) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const observer = new MutationObserver(() => {
      setCoachShown(true)
      clearTimeout(timer)
      timer = setTimeout(() => setCoachShown(false), 6000)
    })
    observer.observe(node, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['hidden']
    })
    return () => {
      observer.disconnect()
      clearTimeout(timer)
    }
  }, [])
  const [speed, setSpeed] = useState(0),
    [paused, setPaused] = useState(false),
    [subtitle, setSubtitle] = useState<CoachCue | null>(null)
  const [connection, setConnection] = useState('Keyboard ready')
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
  const [touches, setTouches] = useState(0),
    [done, setDone] = useState(false),
    [muted, setMuted] = useState(false)
  const [review, setReview] = useState<{ track: Attempt; example: boolean } | null>(null),
    [prior, setPrior] = useState<Attempt | null>(null)
  const [reaction, setReaction] = useState<'relaxed' | 'determined' | 'sheepish' | 'happy'>('relaxed')
  const practiceControl = useRef({ revision: 0, held: false, reviewed: false })
  const streetReady = useRef(false)
  const host = useRef<HTMLDivElement>(null),
    keys = useRef(new Set<string>()),
    gear = useRef(0),
    stalled = useRef(false),
    phone = useRef(neutral())
  const { disconnectPhone, phoneError } = usePhoneRelay(phone, practiceControl, streetReady, setConnection)
  const runtime = useRef<Awaited<ReturnType<typeof runStreet>>>(undefined),
    config = useRef({ trigger: initialTrigger, step: initialStep }),
    composed = useRef(drill)
  const audio = useRef<ReturnType<typeof drivingSound> | null>(null),
    unlocked = useRef(false),
    mute = useRef(false),
    reviewing = useRef(false)
  function keep(track: Attempt) {
    // The journal names single-worry ladders; a composed drill has no such name, so it is not kept.
    if (composed.current) return
    if (!attemptId.current) attemptId.current = Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-')
    saveAttempt(
      attemptId.current,
      config.current.trigger,
      config.current.step,
      track,
      turnError(track, replay(config.current.trigger, config.current.step, false, track.course, track.vehicle)),
      track.course,
      track.vehicle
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
  useEffect(() => {
    const container = host.current
    if (!container) return
    const controller = new AbortController()
    audio.current = drivingSound()
    unlocked.current = false
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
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
        const p = phone.current.expires > performance.now() ? phone.current : neutral(),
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
          look: Number(k.has('e')) - Number(k.has('q'))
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
      link.searchParams.set('ladder', trigger)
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
    setReaction('relaxed')
    setStarted(false)
    setDone(false)
    setReview(null)
    reviewing.current = false
    if (changedSetup) return
    runtime.current?.reset(drill ?? next, level)
    if (!review) {
      host.current?.focus({ preventScroll: true })
      host.current?.scrollIntoView({ block: 'nearest' })
    }
  }
  function openReview(example: boolean) {
    const track = example ? replay(drill ?? trigger, step, false, course, vehicle) : runtime.current?.track()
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
  const readSteering = useRef(() => runtime.current?.pose().steering).current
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
      <div hidden={!!review}>
        <div className={styles.street} data-seated={camera === "Driver's Seat" || undefined}>
          <div
            ref={host}
            tabIndex={0}
            className={styles.viewport}
            aria-label={
              courses[course].name + '. Drive the ' + vehicles[vehicle].name + ' with WASD or the arrow keys.'
            }
          />
          {camera === 'Follow' && <span className={styles.rearLabel}>Rear view</span>}
          <div className={styles.hudTop}>
            <div className={styles.identity}>
              <small>Practice Step {step + 1} of 3</small>
              <h1>{drill ? drillStepNames[step] : stepNames[trigger][step]}</h1>
              <a className={styles.setupLink} href="#practice-setup">
                {courses[course].name} · {finishes[vehicle].name} <Glyph name="caret-down" size={13} />
              </a>
            </div>
            <div className={styles.hudTools}>
              <button
                className={styles.gear + ' ' + styles.viewSwitch}
                disabled={mode !== 'Street view'}
                onClick={() => {
                  const next = perspectives[(perspectives.indexOf(camera) + 1) % perspectives.length]
                  runtime.current?.camera(next)
                  setCamera(next)
                }}
              >
                <Glyph name="steering-wheel" size={17} />
                View: {camera}
              </button>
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
              <Link
                className={styles.connection}
                title={connection}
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
                <Glyph name={connection === 'Keyboard ready' ? 'keyboard' : 'device-mobile'} size={17} />
                {connection}
              </Link>
            </div>
          </div>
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
            </div>
            <div
              ref={coachBox}
              className={styles.coach + (coachShown || coachPinned || faceOpen ? '' : ' ' + styles.idle)}
              onPointerEnter={() => setCoachPinned(true)}
              onPointerLeave={() => setCoachPinned(false)}
              onFocus={() => setCoachPinned(true)}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setCoachPinned(false)
              }}
            >
              <CoachFold
                headClassName={styles.coachHead}
                head={
                  <>
                    <small>GostanAI</small>
                    <button
                      aria-label={prefs.voice ? 'Mute coach voice' : 'Unmute coach voice'}
                      aria-pressed={!prefs.voice}
                      onClick={() => {
                        if (prefs.voice) stopSpeech()
                        setPreferences({ voice: !prefs.voice })
                      }}
                    >
                      <Glyph name={prefs.voice ? 'speaker-high' : 'speaker-slash'} size={17} />
                    </button>
                  </>
                }
              >
                <p role="status">{status}</p>
                {subtitle && (
                  <span className={styles.caption} lang={prefs.language}>
                    {transcript[subtitle][prefs.language]}
                  </span>
                )}
                <CoachPanel
                  trigger={trigger}
                  note={reading?.cause}
                  voice={prefs.voice}
                  language={prefs.language}
                  disabled={!!review || paused || mode === 'Loading street'}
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
              </CoachFold>
            </div>
            <div
              className={styles.face + (faceOpen ? ' ' + styles.faceOpen : '')}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setFaceOpen(true)}
              onPointerLeave={(e) => e.pointerType === 'mouse' && setFaceOpen(false)}
              onFocus={() => setFaceOpen(true)}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFaceOpen(false)
              }}
            >
              <div className={styles.bubbles}>
                <button className={styles.pause} aria-pressed={paused} onClick={() => togglePause(!paused)}>
                  <Glyph name={paused ? 'play' : 'pause'} size={17} />
                  {paused ? 'Resume session' : 'Pause session'}
                </button>
              </div>
              <button
                className={styles.faceButton}
                aria-label="GostanAI coach options"
                aria-expanded={faceOpen}
                onClick={() => setFaceOpen((open) => !open)}
              >
                <Portrait available={livePortrait} reaction={reaction} />
              </button>
            </div>
          </div>
          {paused && <div className={styles.pauseNotice}>Session paused</div>}
        </div>
        <section className={styles.deck} aria-label="Practice controls">
          <div className={styles.condition}>
            <div>
              <small>George Town, Penang</small>
              <h2>{course === 'parallel' ? 'Shophouse Street' : 'Market Court'}</h2>
            </div>
            <div>
              <b>
                {drill
                  ? summary(rules)
                  : trigger === 'traffic'
                    ? 'Waiting car · ' + rules.lengths + ' lengths'
                    : trigger === 'pedestrian'
                      ? rules.walkers.length + (rules.walkers.length === 1 ? ' person' : ' people') + ' crossing behind'
                      : rules.cue === 'auto'
                        ? 'Automatic turn cue'
                        : rules.cue === 'request'
                          ? 'Hold H for the turn cue'
                          : 'No turn cue'}
              </b>
              <span>{mode}</span>
            </div>
          </div>
          <div className={styles.actions}>
            {controls.map(([symbol, key, label]) => (
              <button
                className={styles.key}
                key={key}
                aria-label={label}
                disabled={paused || mode === 'Loading street'}
                onPointerDown={(e) => {
                  if (reviewing.current || held.current) return
                  unlock()
                  e.currentTarget.setPointerCapture(e.pointerId)
                  keys.current.add(key)
                }}
                onLostPointerCapture={() => keys.current.delete(key)}
              >
                {symbol}
              </button>
            ))}
            {rules.cue === 'request' && (
              <button
                disabled={paused}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  keys.current.add('h')
                }}
                onLostPointerCapture={() => keys.current.delete('h')}
              >
                Hold for cue
              </button>
            )}
            <p className={styles.help}>
              WASD or arrows · Space to brake · The car creeps until you brake
              {camera === "Driver's Seat" && ' · Hold Q or E to look'}
            </p>
          </div>
          <div className={styles.actions}>
            {camera !== "Driver's Seat" && <SteeringWheel read={readSteering} seated={false} />}
            <button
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
            </button>
            <button disabled={!started} onClick={() => openReview(false)}>
              Review my attempt
            </button>
            <button onClick={() => openReview(true)}>Watch an example correction</button>
            <button onClick={() => restart()}>Reset attempt</button>
            {connection !== 'Keyboard ready' && <button onClick={disconnectPhone}>Disconnect phone</button>}
          </div>
          {phoneError && <p role="alert">{phoneError}</p>}
          <div className={styles.details}>
            <b>Kerb touches · {touches}</b>
            <small>{vehicles[vehicle].name} · stylised model</small>
          </div>
          <PracticeSetupPicker
            setup={setup}
            onChange={changeSetup}
            onDrive={() => {
              if (paused) togglePause(false)
              host.current?.focus({ preventScroll: true })
              host.current?.scrollIntoView({ block: 'start' })
            }}
          />
          {reading ? (
            <p>
              {reading.source} · “{reading.cause}”
            </p>
          ) : (
            <label className={styles.drill}>
              Saved example{' '}
              <select value={trigger} onChange={(e) => restart(e.target.value as Trigger, 0)}>
                <option value="traffic">When a car waits behind me, I rush the turn.</option>
                <option value="marker">Waiting cars are fine. I lose my turn-in marker.</option>
                <option value="pedestrian">People walking behind the car make me panic.</option>
              </select>
            </label>
          )}
        </section>
      </div>
      {review && (
        <Debrief
          actual={review.track}
          example={review.example}
          trigger={drill ?? trigger}
          step={step}
          prior={prior}
          cue={subtitle ? transcript[subtitle][prefs.language] : null}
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
      <nav className={styles.foot} aria-label="Practice navigation">
        {onPlan ? (
          <button onClick={onPlan}>Return to my practice plan</button>
        ) : (
          <Link href="/plan">Create a practice plan</Link>
        )}
        <Link href="/journal">Practice journal ↗</Link>
      </nav>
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

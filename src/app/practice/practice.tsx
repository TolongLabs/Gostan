'use client'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react'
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
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { getPreferences, setPreferences, usePreferences, stepNames, saveAttempt } from '@/lib/gostan/device'
import { speak, stopSpeech, transcript, type CoachCue } from '@/lib/gostan/speech'
import { demonstration, replay, turnError, type Attempt } from '@/lib/street/replay'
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
const overlayAppearance =
  'll-product motion-reduce:animate-none [body:has(&)>[data-slot=dialog-overlay]]:bg-[var(--ll-scrim)] [body:has(&)>[data-slot=dialog-overlay]]:backdrop-blur-[5px]'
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
  const [overlay, setOverlay] = useState<'map' | 'settings' | null>(null)
  const overlayInvoker = useRef<HTMLElement | null>(null)
  const pickerOpen = useRef(false)
  const [mapState, setMapState] = useState<State | null>(null)
  const attemptId = useRef(''),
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
        pickerOpen.current ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        (e.target instanceof HTMLElement &&
          (e.target.isContentEditable ||
            e.target.closest('input,textarea,select,[role=combobox],[role=listbox],[role=dialog]') ||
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
      link.searchParams.set('ladder', trigger)
      link.searchParams.set('step', '1')
      window.history.replaceState(window.history.state, '', link)
    }
  }
  function restart(next = trigger, level = step, changedSetup?: PracticeSetup, focusStreet = true) {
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
    if (!review && focusStreet) {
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
  function pauseForOverlay() {
    pausedBeforeOverlay.current = held.current || reviewing.current
    if (!reviewing.current) togglePause(true)
  }
  function restoreOverlayPause() {
    stopSpeech()
    if (!pausedBeforeOverlay.current) togglePause(false)
  }
  function openMap(event: MouseEvent<HTMLButtonElement>) {
    const pose = runtime.current?.pose()
    if (!pose) return
    overlayInvoker.current = event.currentTarget
    pauseForOverlay()
    setMapState(pose)
    setOverlay('map')
  }
  function openSettings(event?: MouseEvent<HTMLButtonElement>) {
    overlayInvoker.current = event?.currentTarget ?? (document.activeElement as HTMLElement | null)
    pauseForOverlay()
    setOverlay('settings')
  }
  function closeOverlay(open: boolean) {
    if (open) return
    setOverlay(null)
    setMapState(null)
    restoreOverlayPause()
  }
  function restoreOverlayFocus(event: Event) {
    event.preventDefault()
    overlayInvoker.current?.focus({ preventScroll: true })
    overlayInvoker.current = null
  }
  function changePickerOpen(open: boolean) {
    pickerOpen.current = open
    if (open) pauseForOverlay()
    else restoreOverlayPause()
  }
  function changeExample(value: string) {
    const wasPaused = pickerOpen.current ? pausedBeforeOverlay.current : held.current
    restart(value as Trigger, 0, undefined, false)
    if (wasPaused) togglePause(true)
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
              courses[course].name +
              '. Drive the ' +
              vehicles[vehicle].name +
              (touch ? ' with the on-screen arrows.' : ' with WASD or the arrow keys.')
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
              <Button
                variant="outline"
                size="icon"
                className={styles.gear + ' [--focus-ink:#f5f2e6]'}
                aria-haspopup="dialog"
                aria-expanded={overlay === 'map'}
                aria-label="Open course map"
                title="Course map"
                onClick={openMap}
                disabled={mode === 'Loading street'}
              >
                <Glyph name="map-trifold" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className={styles.gear + ' [--focus-ink:#f5f2e6]'}
                aria-haspopup="dialog"
                aria-expanded={overlay === 'settings'}
                aria-label="Simulator settings"
                onClick={openSettings}
              >
                <Glyph name="gear" />
              </Button>
              <ThemeSwitch />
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
            <div className={styles.coach}>
              <CoachFold
                headClassName={styles.coachHead}
                head={
                  <>
                    <small>GostanAI</small>
                    <Button
                      variant={prefs.voice ? 'secondary' : 'outline'}
                      size="icon-sm"
                      className="[--focus-ink:#24291f] aria-pressed:bg-[var(--signal)]!"
                      aria-label={prefs.voice ? 'Mute coach voice' : 'Unmute coach voice'}
                      aria-pressed={!prefs.voice}
                      onClick={() => {
                        if (prefs.voice) stopSpeech()
                        setPreferences({ voice: !prefs.voice })
                      }}
                    >
                      <Glyph name={prefs.voice ? 'speaker-high' : 'speaker-slash'} size={17} />
                    </Button>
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
            <div className={styles.face}>
              <Portrait available={livePortrait} reaction={reaction} />
            </div>
            <Button
              variant={paused ? 'default' : 'outline'}
              className={
                styles.pause +
                ' [--focus-ink:#f5f2e6] aria-pressed:bg-[var(--signal)]! aria-pressed:text-[var(--asphalt)]!'
              }
              aria-pressed={paused}
              onClick={() => togglePause(!paused)}
            >
              <Glyph name={paused ? 'play' : 'pause'} size={17} />
              {paused ? 'Resume session' : 'Pause session'}
            </Button>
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
                          ? touch
                            ? 'Hold the cue button when you need help turning'
                            : 'Hold H for the turn cue'
                          : 'No turn cue'}
              </b>
              <span>{mode}</span>
            </div>
          </div>
          <div className={styles.actions}>
            {controls.map(([symbol, key, label]) => (
              <Button
                variant="outline"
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
                  if (key === ' ') gear.current = 0
                }}
                onPointerUp={() => keys.current.delete(key)}
                onPointerCancel={release}
                onLostPointerCapture={() => {
                  if (keys.current.has(key)) release()
                }}
              >
                {symbol}
              </Button>
            ))}
            {rules.cue === 'request' && (
              <Button
                variant="outline"
                style={{ touchAction: 'none' }}
                disabled={paused}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  keys.current.add('h')
                }}
                onPointerUp={() => keys.current.delete('h')}
                onPointerCancel={() => keys.current.delete('h')}
                onLostPointerCapture={() => keys.current.delete('h')}
              >
                Hold for cue
              </Button>
            )}
            <p className={styles.help}>
              {touch
                ? 'Drive on this phone. Hold ↑ or ↓ to move and ← or → to steer. Tap Brake to stop.'
                : 'WASD or arrows · Space to brake · The car creeps until you brake'}
              {!touch && camera === "Driver's Seat" && ' · Hold Q or E to look'}
            </p>
          </div>
          <div className={styles.actions}>
            <Button
              variant="outline"
              disabled={mode !== 'Street view'}
              onClick={() => {
                const next = perspectives[(perspectives.indexOf(camera) + 1) % perspectives.length]
                runtime.current?.camera(next)
                setCamera(next)
              }}
            >
              View: {camera}
            </Button>
            {camera !== "Driver's Seat" && <SteeringWheel read={readSteering} seated={false} />}
            <Button
              variant={muted ? 'outline' : 'secondary'}
              className="aria-pressed:bg-[var(--select)]!"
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
              Review my attempt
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
            <div className={styles.drill}>
              <label htmlFor="saved-example">Saved example</label>
              <Select value={trigger} onValueChange={changeExample} onOpenChange={changePickerOpen}>
                <SelectTrigger id="saved-example" className="w-[min(440px,100%)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" className="ll-product">
                  <SelectGroup>
                    <SelectItem value="traffic">When a car waits behind me, I rush the turn.</SelectItem>
                    <SelectItem value="marker">Waiting cars are fine. I lose my turn-in marker.</SelectItem>
                    <SelectItem value="pedestrian">People walking behind the car make me panic.</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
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
          <Button variant="secondary" onClick={onPlan}>
            Return to my practice plan
          </Button>
        ) : (
          <Link href="/plan">Create a practice plan</Link>
        )}
        <Link href="/journal">Practice journal ↗</Link>
      </nav>
      <Dialog open={overlay === 'map'} onOpenChange={closeOverlay}>
        <DialogContent
          className={overlayAppearance + ' sm:max-w-[720px] ' + styles.mapDialog}
          style={{ background: 'var(--surface)' }}
          showCloseButton={false}
          aria-describedby={undefined}
          onCloseAutoFocus={restoreOverlayFocus}
        >
          <div className={styles.mapHeader}>
            <DialogTitle>Course Map</DialogTitle>
            <DialogClose asChild>
              <Button variant="ghost" size="icon" aria-label="Close course map">
                <Glyph name="x" />
              </Button>
            </DialogClose>
          </div>
          {mapState && <CourseMap state={mapState} />}
          <DialogClose asChild>
            <Button>Return to session</Button>
          </DialogClose>
        </DialogContent>
      </Dialog>
      <Dialog open={overlay === 'settings'} onOpenChange={closeOverlay}>
        <DialogContent
          className={overlayAppearance + ' sm:max-w-[590px] overflow-y-auto ' + styles.settings}
          style={{ background: 'var(--surface)' }}
          showCloseButton={false}
          aria-describedby={undefined}
          onCloseAutoFocus={restoreOverlayFocus}
        >
          <div>
            <DialogTitle>Simulator Settings</DialogTitle>
            <DialogClose asChild>
              <Button variant="ghost" size="icon" aria-label="Close settings">
                <Glyph name="x" />
              </Button>
            </DialogClose>
          </div>
          <SimulatorSettings />
          <DialogClose asChild>
            <Button>Return to session</Button>
          </DialogClose>
        </DialogContent>
      </Dialog>
    </section>
  )
}

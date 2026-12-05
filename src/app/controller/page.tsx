'use client'
import type React from 'react'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { relay, RelayRejected, type Ticket } from '@/lib/controller/client'
import { initialSteeringHaptics, leverHaptic, steeringHaptic } from '@/lib/controller/haptics'
import { TiltSteering } from '@/lib/controller/steering'
import Link from 'next/link'
import { Brand, Glyph, ThemeSwitch } from '@/components/gostan/brand'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { PhoneTalk, RetryButton } from './phone-talk'
import styles from './phone.module.css'
type Phone = Ticket & { challenge: string }
function subscribeCode(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}
function codeFromLink() {
  const value = location.hash.slice(1)
  return /^\d{6}$/.test(value) ? value : ''
}
function hapticSettings(enabled: boolean) {
  return {
    enabled,
    paused: document.hidden,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }
}
function vibrate(pattern: number | null) {
  if (pattern !== null && typeof navigator.vibrate === 'function') navigator.vibrate(pattern)
}
// Hold control: press sets, and release, cancel or lost capture clears, so a failed
// pointer capture can never leave a pedal stuck down.
function HoldButton({
  press,
  release,
  ...rest
}: { press: () => void; release: () => void } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <Button
      variant="secondary"
      {...rest}
      onPointerDown={(e) => {
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          /* Capture is best effort; pointerup still releases. */
        }
        press()
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    />
  )
}
export default function Controller() {
  const sharedCode = useSyncExternalStore(subscribeCode, codeFromLink, () => '')
  return <PhoneController key={sharedCode} sharedCode={sharedCode} />
}
function PhoneController({ sharedCode }: { sharedCode: string }) {
  const [manualCode, setCode] = useState<string | null>(null),
    [phone, setPhone] = useState<Phone | null>(null),
    [approved, setApproved] = useState(false),
    [reviewed, setReviewed] = useState(false),
    [active, setActive] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const [tilt, setTilt] = useState(false),
    [tiltReady, setTiltReady] = useState(false),
    [direction, setDirection] = useState(-1),
    [braking, setBraking] = useState(false),
    [accelerating, setAccelerating] = useState(false)
  const brake = useRef(false),
    accelerator = useRef(false),
    gear = useRef(-1)
  const motion = useRef({ drive: 0, steer: 0 }),
    seq = useRef(0),
    steering = useRef(new TiltSteering()),
    steerButton = useRef(0)
  const hapticSteering = useRef(initialSteeringHaptics())
  const wakeSender = useRef<() => void>(() => {})
  const [degrees, setDegrees] = useState(0)
  const activeNow = useRef(false)
  const codeInput = useRef<HTMLInputElement>(null)
  const code = manualCode ?? sharedCode
  const clear = useCallback(() => {
    motion.current = { drive: 0, steer: 0 }
    steerButton.current = 0
    accelerator.current = false
    brake.current = false
    setAccelerating(false)
    setBraking(false)
  }, [])
  const stop = useCallback(() => {
    activeNow.current = false
    clear()
    setActive(false)
  }, [clear])
  async function join() {
    setError('')
    setBusy(true)
    try {
      const t = await relay<Phone>('join', { code })
      setPhone(t)
    } catch (e) {
      setError((e as Error).message)
      codeInput.current?.focus()
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    if (!phone || active) return
    const abort = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      try {
        const s = await relay<{ approved: boolean; reviewed: boolean }>('poll', phone!, abort.signal)
        if (abort.signal.aborted) return
        setApproved(s.approved)
        setReviewed(s.reviewed)
        timer = setTimeout(poll, 600)
      } catch (e) {
        if (!abort.signal.aborted) {
          setError((e as Error).message)
          if (e instanceof RelayRejected) {
            setPhone(null)
            setApproved(false)
            setReviewed(false)
          } else timer = setTimeout(poll, 1200)
        }
      }
    }
    void poll()
    return () => {
      abort.abort()
      clearTimeout(timer)
    }
  }, [phone, active])
  useEffect(() => {
    if (!tilt) return
    const update = (e: DeviceOrientationEvent) => {
      const sample = steering.current.update(e.beta, e.gamma)
      if (!sample) return
      setTiltReady(true)
      setDegrees(Math.round(sample.degrees))
      motion.current.steer = sample.steer
      wakeSender.current()
      const feedback = steeringHaptic(hapticSteering.current, sample.steer, hapticSettings(activeNow.current))
      hapticSteering.current = feedback.state
      vibrate(feedback.pattern)
    }
    window.addEventListener('deviceorientation', update)
    return () => window.removeEventListener('deviceorientation', update)
  }, [tilt])
  async function enableTilt(quiet = false) {
    try {
      if (typeof DeviceOrientationEvent === 'undefined') throw Error('Tilt unavailable. Use the steering buttons.')
      const api = DeviceOrientationEvent as typeof DeviceOrientationEvent & {
        requestPermission?: () => Promise<string>
      }
      if (api.requestPermission && (await api.requestPermission()) !== 'granted')
        throw Error('Use steering buttons or allow motion access.')
      steering.current = new TiltSteering()
      hapticSteering.current = initialSteeringHaptics()
      setError('')
      setTilt(true)
    } catch (e) {
      if (!quiet) setError((e as Error).message)
    }
  }
  async function holdLandscape() {
    // Browsers lock orientation only in fullscreen, so enter it first where the page can.
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
    if (!orientation?.lock) return
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })
      await orientation.lock('landscape')
    } catch {
      // iPhone and desktop browsers cannot lock; the rotate prompt covers them.
    }
  }
  async function arm() {
    // Same tap: ask for motion access so the phone steers, and try to hold landscape.
    if (!tilt) void enableTilt(true)
    void holdLandscape()
    setBusy(true)
    setError('')
    clear()
    try {
      const r = await relay<{ seq: number }>('arm', phone!)
      seq.current = r.seq
      if (document.hidden) {
        await relay('pause', phone!)
        return
      }
      activeNow.current = true
      setActive(true)
    } catch (e) {
      setError((e as Error).message)
      if (e instanceof RelayRejected && e.status === 410) {
        setApproved(false)
        setPhone(null)
      }
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    if (!phone || !active) return
    const abort = new AbortController()
    // Keep the 100 ms heartbeat without waiting for replies. A hosted round trip can exceed the
    // 650 ms lease. Meaningful steering changes can wake this same sender between beats.
    let inFlight = 0,
      lastOk = performance.now(),
      rearming = false,
      lastSent = -Infinity,
      lastSteer = 0
    const minSpacing = 40
    let wakeTimer: ReturnType<typeof setTimeout> | undefined
    function steeringChanged() {
      const steer = steerButton.current || motion.current.steer
      // Compare against the last transmitted command, not the last sensor sample.
      return steer !== lastSteer && (Math.abs(steer - lastSteer) >= 0.05 || steer === 0 || Math.abs(steer) === 1)
    }
    function wake() {
      if (abort.signal.aborted || !activeNow.current || rearming || inFlight >= 3 || wakeTimer !== undefined) return
      if (!steeringChanged()) return
      wakeTimer = setTimeout(
        () => {
          wakeTimer = undefined
          if (steeringChanged()) void send()
        },
        Math.max(0, Math.ceil(minSpacing - (performance.now() - lastSent)))
      )
    }
    function fail(e: unknown) {
      stop()
      setError((e as Error).message)
      if (e instanceof RelayRejected && e.status === 410) {
        setPhone(null)
        setApproved(false)
      }
    }
    async function rearm() {
      rearming = true
      try {
        const r = await relay<{ seq: number }>('arm', phone!, abort.signal)
        seq.current = Math.max(seq.current, r.seq)
        lastOk = performance.now()
        setError('')
      } catch (e) {
        if (!abort.signal.aborted) fail(e)
      } finally {
        rearming = false
        wake()
      }
    }
    async function send() {
      if (abort.signal.aborted || !activeNow.current || rearming || inFlight >= 3) return
      if (performance.now() - lastOk > 2500) return fail(Error('Phone connection lost. Enable controls again.'))
      if (performance.now() - lastSent < minSpacing) return wake()
      clearTimeout(wakeTimer)
      wakeTimer = undefined
      lastSent = performance.now()
      lastSteer = steerButton.current || motion.current.steer
      inFlight++
      try {
        const drive = brake.current || !accelerator.current ? 0 : gear.current
        await relay('input', { ...phone, seq: ++seq.current, drive, steer: lastSteer }, abort.signal)
        lastOk = performance.now()
      } catch (e) {
        if (abort.signal.aborted || !(e instanceof RelayRejected)) return
        if (e.reason === 'lease' && !document.hidden) {
          setError(e.message)
          if (!rearming) void rearm()
        } else fail(e)
      } finally {
        inFlight--
        wake()
      }
    }
    wakeSender.current = wake
    const beat = setInterval(() => void send(), 100)
    const pause = () => {
      stop()
    }
    const hidden = () => {
      if (document.hidden) pause()
    }
    window.addEventListener('blur', pause)
    document.addEventListener('visibilitychange', hidden)
    void send()
    return () => {
      abort.abort()
      clearInterval(beat)
      clearTimeout(wakeTimer)
      wakeSender.current = () => {}
      window.removeEventListener('blur', pause)
      document.removeEventListener('visibilitychange', hidden)
      clear()
      void relay('pause', phone).catch(() => {})
    }
  }, [active, phone, stop, clear])
  function centreTilt() {
    steering.current.recentre()
    hapticSteering.current = initialSteeringHaptics()
    motion.current.steer = 0
    setDegrees(0)
    wakeSender.current()
  }
  const tiltButton = tilt ? (
    <Button variant="secondary" className="ll-soft" onClick={centreTilt}>
      Centre tilt
    </Button>
  ) : (
    <Button variant="secondary" className="ll-soft" onClick={() => void enableTilt()}>
      Use tilt steering
    </Button>
  )
  const errorMessage = error && (
    <p id={!phone ? 'pairing-code-error' : undefined} className={styles.error} role="alert">
      {error}
    </p>
  )
  if (phone && approved && active)
    return (
      <section className={'ll-product ' + styles.remote}>
        <header>
          <span>Phone Controller</span>
          <ThemeSwitch />
          <b>Connected</b>
        </header>
        <h1 className="sr-only">Phone controller</h1>
        <div className={styles.pedals}>
          <HoldButton
            className={styles.brake}
            aria-pressed={braking}
            press={() => {
              brake.current = true
              setBraking(true)
            }}
            release={() => {
              brake.current = false
              setBraking(false)
            }}
          >
            <Glyph name="pause" size={44} />
            <strong>Brake</strong>
          </HoldButton>
          <div className={styles.wheel}>
            <small>{tiltReady ? 'Tilt to steer · ' + degrees + '°' : 'Steering buttons'}</small>
            <RadioGroup
              className={styles.lever}
              aria-label="Direction"
              orientation="vertical"
              value={String(direction)}
              onValueChange={(value) => {
                if (accelerator.current) return
                const dir = value === '1' ? 1 : -1
                const previous = gear.current
                gear.current = dir
                setDirection(dir)
                vibrate(leverHaptic(previous, dir, hapticSettings(activeNow.current)))
              }}
            >
              {([1, -1] as const).map((dir) => (
                <div className={styles.gear} key={dir}>
                  <RadioGroupItem
                    value={String(dir)}
                    aria-label={dir === 1 ? 'Forward' : 'Reverse'}
                    disabled={accelerating && direction !== dir}
                  />
                  <span aria-hidden="true">
                    <b>{dir === 1 ? 'F' : 'R'}</b>
                    {dir === 1 ? 'Forward' : 'Reverse'}
                  </span>
                </div>
              ))}
            </RadioGroup>
            <div className={styles.steer} hidden={tiltReady}>
              {([-1, 1] as const).map((dir) => (
                <HoldButton
                  key={dir}
                  aria-label={dir < 0 ? 'Steer left' : 'Steer right'}
                  press={() => {
                    steerButton.current = dir
                    wakeSender.current()
                  }}
                  release={() => {
                    steerButton.current = 0
                    wakeSender.current()
                  }}
                >
                  {dir < 0 ? '←' : '→'}
                </HoldButton>
              ))}
            </div>
          </div>
          <HoldButton
            className={styles.move}
            press={() => {
              accelerator.current = true
              setAccelerating(true)
            }}
            release={() => {
              accelerator.current = false
              setAccelerating(false)
            }}
          >
            <Glyph name="arrow-right" size={42} />
            <strong>Accelerator</strong>
          </HoldButton>
        </div>
        <PhoneTalk ticket={phone} />
        <p className={styles.rotate}>
          Turn your phone sideways to drive. If the screen stays upright, turn off rotation lock.
        </p>
        <footer>
          <Button variant="ghost" onClick={stop}>
            Pause controls
          </Button>
          <RetryButton ticket={phone} />
          {tiltButton}
          <small>Release the accelerator to stop · Brake wins</small>
        </footer>
        {errorMessage}
      </section>
    )
  return (
    <section className={'ll-product ' + styles.phone + (approved ? ' ' + styles.calibrate : '')}>
      <header>
        <Brand />
        <ThemeSwitch />
      </header>
      {!phone ? (
        <div className={styles.sheet}>
          <h1>Connect This Phone</h1>
          <p>Enter the session code shown on your desktop. Keep both devices on the pairing screens.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (code.length === 6 && !busy) void join()
            }}
          >
            <label>
              Desktop pairing code
              <Input
                ref={codeInput}
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                autoComplete="off"
                maxLength={12}
                value={code}
                placeholder="000 000"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'pairing-code-error' : undefined}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            </label>
            {errorMessage}
            <Button type="submit" variant="default" className="ll-action" disabled={busy || code.length !== 6}>
              {busy ? 'Connecting…' : 'Join desktop'}
            </Button>
          </form>
          <Link href="/plan">Back to Plan</Link>
        </div>
      ) : !approved ? (
        <div className={styles.sheet}>
          <h1>Confirm This Phone</h1>
          <p>Match the phrase on the desktop and approve this phone.</p>
          <div className={styles.sample}>
            <small>Confirmation Phrase</small>
            <b>{phone.challenge}</b>
          </div>
          {errorMessage}
          <Button
            variant="secondary"
            className="ll-soft"
            onClick={() => {
              setPhone(null)
              setError('')
            }}
          >
            Change pairing code
          </Button>
        </div>
      ) : (
        <div className={styles.sheet}>
          <h1>{reviewed ? 'Attempt Saved' : 'Centre Your Phone'}</h1>
          <p>
            {reviewed
              ? 'Your personal replay and journal are on the desktop. Choose Retry here or on the desktop to drive again.'
              : 'Turn the phone sideways. Hold it level in both hands, set the centre, or use the steering buttons.'}
          </p>
          <div hidden={reviewed} className={styles.sample}>
            <small>{tiltReady ? 'Steering Angle' : 'Steering Buttons Ready'}</small>
            <b>{tiltReady ? degrees + '°' : '← →'}</b>
          </div>
          <div hidden={reviewed} className={styles.prepare}>
            {tiltButton}
            <Button variant="default" className="ll-action" disabled={busy} onClick={arm}>
              Enable controls
            </Button>
          </div>
          <RetryButton ticket={phone} />
          {!reviewed && <PhoneTalk ticket={phone} />}
          <small>Controls paused</small>
          {errorMessage}
        </div>
      )}
    </section>
  )
}

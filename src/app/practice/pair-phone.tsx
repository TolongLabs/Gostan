'use client'
import { useEffect, useRef, useState, type RefObject } from 'react'
import QRCode from 'qrcode'
import { neutral, relay, RelayRejected, type Packet, type Ticket } from '@/lib/controller/client'
import styles from './practice.module.css'
export type PracticeControl = { revision: number; held: boolean; reviewed?: boolean }
type Status = {
  revision: number
  challenge: string | null
  approved: boolean
  active: boolean
  remaining: number
  drive: number
  steer: number
}
export function PairPhone({
  inputRef,
  practice,
  onConnection
}: {
  onConnection: (label: string) => void
  inputRef: RefObject<Packet>
  practice: RefObject<PracticeControl>
}) {
  const [ticket, setTicket] = useState<Ticket | null>(null),
    [state, setState] = useState<Status | null>(null),
    [error, setError] = useState(''),
    [pending, setPending] = useState(false)
  const [base, setBase] = useState('')
  const qr = useRef<HTMLCanvasElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const joinButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (location.hash === '#pair') joinButton.current?.focus()
  }, [])
  useEffect(() => {
    onConnection(
      !ticket
        ? 'Keyboard ready'
        : state?.active
          ? 'Phone connected'
          : state?.approved
            ? 'Phone paired'
            : 'Pairing phone'
    )
  }, [ticket, state?.active, state?.approved, onConnection])
  useEffect(() => {
    if (ticket && !state?.approved) heading.current?.focus()
  }, [ticket, state?.approved])
  async function create() {
    setPending(true)
    setError('')
    try {
      const t = await relay<Ticket>('create')
      setBase(location.origin)
      setTicket(t)
      setState(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPending(false)
    }
  }
  let url = ''
  if (ticket) {
    try {
      const u = new URL('/controller', base)
      if (['http:', 'https:'].includes(u.protocol)) {
        u.hash = ticket.code
        url = u.href
      }
    } catch {
      /* Incomplete LAN address while typing. */
    }
  }
  useEffect(() => {
    if (url && qr.current) void QRCode.toCanvas(qr.current, url, { width: 160, margin: 2 }).catch(() => {})
  }, [url])
  useEffect(() => {
    if (!ticket) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    let armed = false
    let retries = 0
    // Once approved, start a poll every 120 ms without waiting for the last reply (at most 3 in
    // flight). Serial polling over a ~310 ms hosted round trip left phone input expired most of the time.
    let inFlight = 0,
      newest = 0,
      syncing = false,
      approved = false
    function schedule() {
      if (!controller.signal.aborted) timer = setTimeout(tick, approved ? 120 : 700)
    }
    function tick() {
      if (inFlight < (approved ? 3 : 1)) void poll()
      schedule()
    }
    async function poll() {
      const sent = performance.now()
      inFlight++
      try {
        const s = await relay<Status>('poll', ticket!, controller.signal)
        if (controller.signal.aborted || sent < newest) return
        newest = sent
        const cycle = practice.current
        armed = s.active && !cycle.held && s.revision === cycle.revision
        inputRef.current = armed ? { drive: s.drive, steer: s.steer, expires: sent + s.remaining } : neutral()
        if (s.revision < cycle.revision && !syncing) {
          syncing = true
          try {
            await relay('setPractice', { ...ticket, ...cycle }, controller.signal)
          } finally {
            syncing = false
          }
          return
        }
        retries = 0
        approved = s.approved
        setState((old) =>
          old?.challenge === s.challenge && old.approved === s.approved && old.active === s.active ? old : s
        )
      } catch (e) {
        if (!controller.signal.aborted) {
          inputRef.current = neutral()
          if (!(e instanceof RelayRejected) && retries < (armed ? 4 : 2)) {
            retries++
            return
          }
          setError(
            e instanceof RelayRejected
              ? e.message
              : 'The phone connection stopped. Desktop keys are ready. Pair again to reconnect.'
          )
          setTicket(null)
        }
      } finally {
        inFlight--
      }
    }
    void poll()
    schedule()
    function hide() {
      if (document.hidden && armed) {
        inputRef.current = neutral()
        setTicket(null)
      }
    }
    function blur() {
      if (!armed) return
      inputRef.current = neutral()
      setTicket(null)
    }
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', hide)
    return () => {
      controller.abort()
      clearTimeout(timer)
      inputRef.current = neutral()
      window.removeEventListener('blur', blur)
      document.removeEventListener('visibilitychange', hide)
      void relay('close', ticket).catch(() => {})
    }
  }, [ticket, inputRef, practice])
  return (
    <section className={styles.pair} aria-label="Phone controller">
      {!ticket ? (
        <>
          <div>
            <small>Controller</small>
            <h2>Drive With Your Phone</h2>
            <p>Scan a code to use your phone for steering and pedals.</p>
          </div>
          <button className="ll-action" ref={joinButton} disabled={pending} onClick={create}>
            {pending ? 'Preparing…' : 'Pair phone'}
          </button>
        </>
      ) : (
        <>
          <h2 tabIndex={-1} ref={heading}>
            {state?.active
              ? 'Phone controls active'
              : state?.approved
                ? 'Paired · enable controls on phone'
                : 'Pair Your Phone'}
          </h2>
          {!state?.approved && (
            <>
              <div className={styles.pairCode}>
                <div>
                  <small>Session Code</small>
                  <b>
                    {ticket.code.slice(0, 3)} {ticket.code.slice(3)}
                  </b>
                  <span>Valid for this practice session.</span>
                </div>
                {url && <canvas ref={qr} aria-label="Controller QR code" />}
              </div>
              <p>Scan the QR or enter the six-digit code. Match the confirmation on both devices.</p>
              {url && (
                <a href={url} target="_blank" rel="noreferrer">
                  Open phone controller
                </a>
              )}
              {['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && (
                <label>
                  Phone-reachable desktop address
                  <input value={base} onChange={(e) => setBase(e.target.value)} />
                  <small>On Wi-Fi use the desktop’s LAN address and port. Localhost only works on this computer.</small>
                </label>
              )}
              {state?.challenge && (
                <p>
                  Match {state.challenge} on your phone.{' '}
                  <button
                    onClick={async () => {
                      try {
                        await relay('approve', ticket)
                      } catch (e) {
                        setError((e as Error).message)
                      }
                    }}
                  >
                    Approve phone
                  </button>
                </p>
              )}
            </>
          )}
          <button
            onClick={() => {
              inputRef.current = neutral()
              setTicket(null)
            }}
          >
            Disconnect phone
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}

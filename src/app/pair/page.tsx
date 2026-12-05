'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import QRCode from 'qrcode'
import { Brand, ThemeSwitch } from '@/components/gostan/brand'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { relay, RelayRejected, type Ticket } from '@/lib/controller/client'
import { ticketKey, type PairStatus } from '../practice/pair-phone'
import styles from './pair.module.css'

function practicePath() {
  const next = new URLSearchParams(location.search).get('next')
  return next === '/practice' || next?.startsWith('/practice?') ? next : '/practice'
}

export default function PairPage() {
  const router = useRouter()
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [challenge, setChallenge] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [base, setBase] = useState('')
  const qr = useRef<HTMLCanvasElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const handedOff = useRef(false)
  const liveTicket = useRef<Ticket | null>(null)
  const left = useRef(false)

  useEffect(() => {
    left.current = false
    return () => {
      left.current = true
    }
  }, [])

  async function create() {
    setPending(true)
    setError('')
    try {
      const t = await relay<Ticket>('create')
      if (left.current) {
        void relay('close', t).catch(() => {})
        return
      }
      setBase(location.origin)
      setChallenge(null)
      liveTicket.current = t
      setTicket(t)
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
    if (ticket) heading.current?.focus()
  }, [ticket])
  useEffect(() => {
    if (url && qr.current) void QRCode.toCanvas(qr.current, url, { width: 240, margin: 2 }).catch(() => {})
  }, [url])
  useEffect(() => {
    if (!ticket) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    let inFlight = false
    let retries = 0
    function tick() {
      if (controller.signal.aborted || handedOff.current) return
      if (!inFlight) void poll()
      timer = setTimeout(tick, 700)
    }
    async function poll() {
      inFlight = true
      try {
        const s = await relay<PairStatus>('poll', ticket!, controller.signal)
        if (controller.signal.aborted || handedOff.current) return
        retries = 0
        setChallenge(s.challenge)
      } catch (e) {
        if (controller.signal.aborted || handedOff.current) return
        if (!(e instanceof RelayRejected) && retries++ < 2) return
        liveTicket.current = null
        setError(
          e instanceof RelayRejected
            ? e.message
            : 'The phone connection stopped. Desktop keys are ready. Pair again to reconnect.'
        )
        setTicket(null)
      } finally {
        inFlight = false
      }
    }
    tick()
    return () => {
      controller.abort()
      clearTimeout(timer)
      if (!handedOff.current) {
        liveTicket.current = null
        void relay('close', ticket).catch(() => {})
      }
    }
  }, [ticket])

  async function approve(t: Ticket) {
    setPending(true)
    setError('')
    try {
      await relay('approve', t)
      if (left.current || liveTicket.current !== t) {
        setPending(false)
        return
      }
      sessionStorage.setItem(ticketKey, JSON.stringify(t))
      handedOff.current = true
      router.push(practicePath())
    } catch (e) {
      setError((e as Error).message)
      setPending(false)
    }
  }

  return (
    <section className={'ll-product ' + styles.page} aria-label="Phone controller">
      <header className={styles.header}>
        <Brand />
        <ThemeSwitch />
      </header>
      <div className={styles.sheet}>
        <small>Desktop Controller</small>
        <h1 tabIndex={-1} ref={heading}>
          {ticket ? 'Pair Your Phone' : 'Drive With Your Phone'}
        </h1>
        <p>Use your phone for steering and pedals. Keep both devices on the pairing screens until you approve.</p>
        <Card className={styles.card}>
          <CardContent className={styles.content}>
            {!ticket ? (
              <Button className="ll-action" disabled={pending} onClick={create}>
                {pending ? 'Preparing…' : 'Pair phone'}
              </Button>
            ) : (
              <>
                <div className={styles.code}>
                  <div>
                    <small>Session Code</small>
                    <b>
                      {ticket.code.slice(0, 3)} {ticket.code.slice(3)}
                    </b>
                    <span>Valid for this practice session.</span>
                  </div>
                  {url && <canvas ref={qr} aria-label="Controller QR code" />}
                </div>
                <p>Scan the QR or enter the six-digit code on your phone.</p>
                {url && (
                  <Button asChild variant="outline" className="ll-soft">
                    <a href={url} target="_blank" rel="noreferrer">
                      Open phone controller
                    </a>
                  </Button>
                )}
                {['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && (
                  <div className={styles.field}>
                    <Label htmlFor="desktop-address">Phone-reachable desktop address</Label>
                    <Input id="desktop-address" value={base} onChange={(e) => setBase(e.target.value)} />
                    <small>
                      On Wi-Fi use the desktop’s LAN address and port. Localhost only works on this computer.
                    </small>
                  </div>
                )}
                <div className={styles.confirmation}>
                  {challenge ? (
                    <>
                      <p>
                        Match <strong>{challenge}</strong> on your phone.
                      </p>
                      <Button className="ll-action" disabled={pending} onClick={() => void approve(ticket)}>
                        {pending ? 'Approving…' : 'Approve phone'}
                      </Button>
                    </>
                  ) : (
                    <p role="status">Waiting for your phone…</p>
                  )}
                </div>
                <Button
                  variant="outline"
                  className="ll-soft"
                  disabled={pending}
                  onClick={() => {
                    liveTicket.current = null
                    setTicket(null)
                  }}
                >
                  Disconnect phone
                </Button>
              </>
            )}
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
          </CardContent>
        </Card>
        <Button variant="outline" className="ll-soft" disabled={pending} onClick={() => router.push(practicePath())}>
          Continue with keyboard
        </Button>
      </div>
    </section>
  )
}

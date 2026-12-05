'use client'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { neutral, relay, RelayRejected, type Packet, type Ticket } from '@/lib/controller/client'

export const ticketKey = 'gostan.phone-ticket'
export type PracticeControl = { revision: number; held: boolean; reviewed?: boolean }
export type PairStatus = {
  revision: number
  challenge: string | null
  approved: boolean
  active: boolean
  remaining: number
  drive: number
  steer: number
}

export function readTicket(): Ticket | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(ticketKey) ?? 'null')
    return typeof value?.code === 'string' && /^\d{6}$/.test(value.code) && typeof value.token === 'string'
      ? value
      : null
  } catch {
    return null
  }
}

export function usePhoneRelay(
  inputRef: RefObject<Packet>,
  practice: RefObject<PracticeControl>,
  ready: RefObject<boolean>,
  onConnection: (label: string) => void
) {
  const disconnectRef = useRef<(() => void) | null>(null)
  const [phoneError, setPhoneError] = useState('')
  useEffect(() => {
    const stored = readTicket()
    if (!stored) return
    const ticket = stored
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
        const s = await relay<PairStatus>('poll', ticket, controller.signal)
        if (controller.signal.aborted || sent < newest) return
        newest = sent
        const cycle = practice.current
        armed = ready.current && s.active && !cycle.held && s.revision === cycle.revision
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
        // The pairing page stores the user's approval intent. Do not let the phone arm
        // until the street has rendered and practice's current revision is synced.
        if (!s.approved && ready.current) {
          await relay('approve', ticket, controller.signal)
          if (controller.signal.aborted) return
          approved = true
          retries = 0
          onConnection('Phone paired')
          return
        }
        retries = 0
        approved = s.approved
        onConnection(armed ? 'Phone connected' : s.approved ? 'Phone paired' : 'Pairing phone')
      } catch (e) {
        if (!controller.signal.aborted) {
          inputRef.current = neutral()
          if (!(e instanceof RelayRejected) && retries < (armed ? 4 : 2)) {
            retries++
            return
          }
          setPhoneError(
            e instanceof RelayRejected
              ? e.message
              : 'The phone connection stopped. Desktop keys are ready. Pair again to reconnect.'
          )
          disconnect()
        }
      } finally {
        inFlight--
      }
    }
    onConnection('Pairing phone')
    disconnectRef.current = disconnect
    void poll()
    schedule()
    function hide() {
      if (document.hidden && armed) {
        inputRef.current = neutral()
        disconnect()
      }
    }
    function blur() {
      if (!armed) return
      inputRef.current = neutral()
      disconnect()
    }
    let closed = false
    function stop() {
      controller.abort()
      clearTimeout(timer)
      inputRef.current = neutral()
      window.removeEventListener('blur', blur)
      window.removeEventListener('pagehide', disconnect)
      document.removeEventListener('visibilitychange', hide)
      disconnectRef.current = null
    }
    function close() {
      if (closed) return
      closed = true
      if (readTicket()?.token === ticket.token) sessionStorage.removeItem(ticketKey)
      void relay('close', ticket).catch(() => {})
    }
    function disconnect() {
      stop()
      close()
      onConnection('Keyboard ready')
    }
    window.addEventListener('blur', blur)
    window.addEventListener('pagehide', disconnect)
    document.addEventListener('visibilitychange', hide)
    return () => {
      stop()
      // A development Strict Mode effect replay is not a departure from practice.
      queueMicrotask(() => {
        if (!disconnectRef.current) close()
      })
    }
  }, [inputRef, practice, ready, onConnection])
  return { disconnectPhone: () => disconnectRef.current?.(), phoneError }
}

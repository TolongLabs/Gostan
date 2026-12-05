'use client'
import { useRef, useState, useSyncExternalStore } from 'react'
import { askCoach, RelayRejected, sendPhoneCommand, type Ticket } from '@/lib/controller/client'
import styles from './phone.module.css'

export const quickQuestions = ['Did I turn too early?', 'How far is the kerb?', 'When should I turn?']

type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type RecognitionClass = new () => Recognition

function recognizer(): RecognitionClass | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}
const noSubscribe = () => () => {}

/** Hold to ask GostanAI by voice, or tap a quick question. The answer plays on the laptop. */
export function PhoneTalk({ ticket }: { ticket: Ticket }) {
  const supported = useSyncExternalStore(
    noSubscribe,
    () => recognizer() !== null,
    () => false
  )
  const [denied, setDenied] = useState(false),
    [listening, setListening] = useState(false),
    [caption, setCaption] = useState(''),
    [status, setStatus] = useState('')
  const active = useRef<Recognition | null>(null),
    heard = useRef(''),
    sending = useRef(false)

  async function send(text: string) {
    const question = text.trim().slice(0, 200)
    if (!question) {
      setStatus("Didn't catch that. Hold and speak, or tap a question.")
      return
    }
    if (sending.current) return
    sending.current = true
    setCaption(question)
    setStatus('Sending…')
    try {
      await askCoach(ticket, question)
      setStatus('Sent to GostanAI · Answer on the laptop')
    } catch (e) {
      setStatus(
        e instanceof RelayRejected && e.status !== 503
          ? e.message
          : 'Talk unavailable. Driving still works; ask on the laptop.'
      )
    } finally {
      sending.current = false
    }
  }

  function press() {
    const Speech = recognizer()
    if (!Speech || active.current) return
    heard.current = ''
    setCaption('')
    setStatus('Listening…')
    const r = new Speech()
    r.lang = navigator.language?.toLowerCase().startsWith('ms') ? 'ms-MY' : 'en-MY'
    r.interimResults = true
    r.continuous = true
    r.onresult = (event) => {
      let text = ''
      for (let i = 0; i < event.results.length; i++) text += event.results[i][0]?.transcript ?? ''
      heard.current = text
      setCaption(text)
    }
    r.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setDenied(true)
        setStatus('Microphone blocked. Tap a question instead.')
      }
    }
    r.onend = () => {
      if (active.current !== r) return
      active.current = null
      setListening(false)
      if (heard.current.trim()) void send(heard.current)
      else setStatus((s) => (s === 'Listening…' ? "Didn't catch that. Hold and speak, or tap a question." : s))
    }
    active.current = r
    setListening(true)
    try {
      r.start()
    } catch {
      active.current = null
      setListening(false)
      setDenied(true)
      setStatus('Voice unavailable. Tap a question instead.')
    }
  }

  function release() {
    // Final results can still arrive after stop(); onend sends the transcript.
    active.current?.stop()
  }

  const voice = supported && !denied
  return (
    <div className={styles.talk}>
      {voice && (
        <button
          type="button"
          className={styles.hold}
          aria-pressed={listening}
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
          onContextMenu={(e) => e.preventDefault()}
        >
          {listening ? 'Listening… release to send' : 'Hold to talk'}
        </button>
      )}
      <div className={styles.quick} role="group" aria-label="Quick questions for GostanAI">
        {quickQuestions.map((q) => (
          <button key={q} type="button" onClick={() => void send(q)}>
            {q}
          </button>
        ))}
      </div>
      <div className={styles.heard} role="status" hidden={!status && !caption}>
        {caption && <q tabIndex={0}>{caption}</q>}
        {status && <small tabIndex={0}>{status}</small>}
      </div>
    </div>
  )
}

/** Restarts the same step on the desktop, the same as its Retry or Reset attempt. */
export function RetryButton({ ticket }: { ticket: Ticket }) {
  const [label, setLabel] = useState('Retry')
  const busy = useRef(false)
  async function retry() {
    if (busy.current) return
    busy.current = true
    setLabel('Sending…')
    try {
      await sendPhoneCommand(ticket, 'retry')
      setLabel('Retry sent')
    } catch (e) {
      setLabel(e instanceof RelayRejected && e.status === 429 ? 'Wait a moment' : 'Retry unavailable')
    } finally {
      busy.current = false
      setTimeout(() => setLabel('Retry'), 2500)
    }
  }
  return (
    <button type="button" className={styles.retry} aria-live="polite" onClick={() => void retry()}>
      {label}
    </button>
  )
}

/** Moves the desktop to the next step after a passed attempt, the same as its Advance button. */
export function NextStepButton({ ticket }: { ticket: Ticket }) {
  const [label, setLabel] = useState('Next step')
  const busy = useRef(false)
  async function advance() {
    if (busy.current) return
    busy.current = true
    setLabel('Sending…')
    try {
      await sendPhoneCommand(ticket, 'advance')
      setLabel('Next step sent')
    } catch (e) {
      setLabel(e instanceof RelayRejected && e.status === 429 ? 'Wait a moment' : 'Next step unavailable')
    } finally {
      busy.current = false
      setTimeout(() => setLabel('Next step'), 2500)
    }
  }
  return (
    <button type="button" className={styles.retry} aria-live="polite" onClick={() => void advance()}>
      {label}
    </button>
  )
}

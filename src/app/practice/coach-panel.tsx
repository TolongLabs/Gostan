'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { measuredChip, offlineAnswer, type CoachAnswer, type CoachLanguage } from '@/lib/coach/fake'
import { connectLiveCoach, type LiveCoach } from '@/lib/coach/live'
import type { CarSnapshot } from '@/lib/coach/snapshot'
import type { Trigger } from '@/lib/street/simulation'
import styles from './coach-panel.module.css'

type CoachPanelProps = {
  getSnapshot: () => CarSnapshot | null
  language: CoachLanguage
  trigger: Trigger
  note?: string
  voice: boolean
  disabled?: boolean
  onTalkStart?: () => void
  /** A question asked on the paired phone. Each new `seq` is answered once, like a desktop Talk. */
  remoteQuestion?: { seq: number; text: string } | null
  /**
   * Renders the Talk button here instead of inside the panel, such as in the portrait bubbles.
   * `null` means the target is not mounted yet, so Talk waits instead of rendering in the panel.
   */
  talkTarget?: Element | null
}

type TalkInput = number | 'keyboard'

export function CoachPanel({
  getSnapshot,
  language,
  trigger,
  note,
  voice,
  disabled,
  onTalkStart,
  remoteQuestion,
  talkTarget
}: CoachPanelProps) {
  const hold = useRef<{ input: TalkInput; coach: LiveCoach | null } | null>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const coach = useRef<LiveCoach | null>(null)
  const snapshot = useRef<CarSnapshot | null>(null)
  const tried = useRef<AbortController | null>(null)
  const [mode, setMode] = useState<'offline' | 'connecting' | 'live'>('offline')
  const [reply, setReply] = useState<Pick<CoachAnswer, 'text' | 'chip'> | 'listening' | null>(null)
  const [asked, setAsked] = useState('')

  async function connect(attempt: AbortController) {
    const { signal } = attempt
    try {
      const response = await fetch('/api/coach/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trigger, note }),
        signal
      })
      if (response.status !== 200) return
      const { secret } = await response.json()
      if (signal.aborted || !audio.current || typeof secret !== 'string' || !secret) return
      setMode('connecting')
      const live = await connectLiveCoach({
        secret,
        audio: audio.current,
        signal,
        snapshot: () => snapshot.current,
        onCaption(text) {
          if (signal.aborted) return
          setReply((current) => (current && current !== 'listening' ? { ...current, text } : current))
        },
        onError(message) {
          if (signal.aborted) return
          attempt.abort()
          coach.current?.close()
          coach.current = null
          if (hold.current?.coach) hold.current = null
          setReply({ text: message, chip: null })
          setMode('offline')
        }
      })
      if (signal.aborted) {
        live.close()
        return
      }
      coach.current = live
      setMode('live')
    } catch {
      if (!signal.aborted) setMode('offline')
    }
  }

  function start(input: TalkInput) {
    if (disabled || hold.current !== null) return
    // Pin the coach at press time. A connection can finish before this same press is released.
    hold.current = { input, coach: coach.current }
    setAsked('')
    onTalkStart?.()
    if (coach.current) coach.current.talkStart()
    else if (!tried.current && window.isSecureContext) {
      tried.current = new AbortController()
      void connect(tried.current)
    }
    setReply('listening')
  }

  function end(input: TalkInput) {
    const active = hold.current
    if (active?.input !== input) return
    hold.current = null
    const snap = disabled ? null : getSnapshot()
    snapshot.current = snap
    if (active.coach) {
      setReply({ text: '', chip: snap ? measuredChip(snap, language) : null })
      active.coach.talkEnd()
      return
    }
    setReply(snap ? offlineAnswer('How did that go?', snap, language) : null)
  }

  const cancelHold = useEffectEvent(() => {
    const active = hold.current
    if (!active) return
    // The microphone permission prompt can take focus before the first keyup reaches the page.
    if (mode !== 'offline') end(active.input)
    else {
      hold.current = null
      setReply(null)
    }
  })

  useEffect(
    () => () => {
      tried.current?.abort()
      coach.current?.close()
      coach.current = null
      hold.current = null
    },
    []
  )

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== 't') return
    if (event.type === 'keyup') {
      end('keyboard')
      return
    }
    const target = event.target instanceof Element ? event.target : document.activeElement
    const editable = target?.closest('[contenteditable]')
    if (
      event.repeat ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      target?.closest('input, textarea, select') ||
      (editable && editable.getAttribute('contenteditable') !== 'false')
    )
      return
    event.preventDefault()
    start('keyboard')
  })

  useEffect(() => {
    if (disabled) return
    const key = (event: KeyboardEvent) => handleKey(event)
    const cancel = () => cancelHold()
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', cancel)
      cancel()
    }
  }, [disabled])

  // The phone's words are data: they reach the coach only as the learner's message, never as instructions.
  const askRemote = useEffectEvent((text: string) => {
    if (disabled || hold.current !== null) return
    onTalkStart?.()
    const snap = getSnapshot()
    snapshot.current = snap
    setAsked(text)
    if (coach.current) {
      setReply({ text: '', chip: snap ? measuredChip(snap, language) : null })
      coach.current.ask(text)
      return
    }
    setReply(snap ? offlineAnswer(text, snap, language) : null)
  })
  const answeredSeq = useRef<number | null>(null)
  useEffect(() => {
    if (!remoteQuestion || remoteQuestion.seq === answeredSeq.current) return
    answeredSeq.current = remoteQuestion.seq
    askRemote(remoteQuestion.text)
  }, [remoteQuestion])

  const listening = reply === 'listening'
  const answer = listening ? null : reply
  const talk = (
    <button
      type="button"
      className={'ll-soft ' + styles.talk}
      aria-label="Hold to talk to GostanAI"
      aria-keyshortcuts="T"
      aria-pressed={listening}
      disabled={disabled}
      onPointerDown={(event) => {
        if (disabled || hold.current !== null || event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        start(event.pointerId)
      }}
      onPointerUp={(event) => end(event.pointerId)}
      onPointerCancel={(event) => end(event.pointerId)}
      onLostPointerCapture={(event) => end(event.pointerId)}
    >
      Talk
    </button>
  )
  return (
    <div className={styles.panel}>
      <div className={styles.controls}>
        {talkTarget ? createPortal(talk, talkTarget) : talkTarget === undefined && talk}
        <small>{mode === 'live' ? 'Coach live · OpenAI Realtime' : 'Coach offline · scripted answer'}</small>
      </div>
      <audio ref={audio} hidden autoPlay muted={!voice} />
      <div role="status" hidden={!reply} lang={listening ? 'en' : language} data-listening={listening || undefined}>
        {asked && !listening && <p lang="en">You (phone): {asked}</p>}
        <p>{listening ? 'Listening…' : answer?.text}</p>
        {answer?.chip && (
          <span className={styles.chip}>
            {answer.chip.label} <b>{answer.chip.value}</b>
          </span>
        )}
      </div>
    </div>
  )
}

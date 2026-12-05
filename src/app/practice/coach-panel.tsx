'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { offlineAnswer, type CoachAnswer, type CoachLanguage } from '@/lib/coach/fake'
import type { CarSnapshot } from '@/lib/coach/snapshot'
import styles from './coach-panel.module.css'

type CoachPanelProps = {
  getSnapshot: () => CarSnapshot | null
  language: CoachLanguage
  disabled?: boolean
  onTalkStart?: () => void
}

export function CoachPanel({ getSnapshot, language, disabled, onTalkStart }: CoachPanelProps) {
  const hold = useRef<number | 'keyboard' | null>(null)
  const [reply, setReply] = useState<CoachAnswer | 'listening' | null>(null)

  function start(input: number | 'keyboard') {
    if (disabled || hold.current !== null) return
    hold.current = input
    onTalkStart?.()
    setReply('listening')
  }

  function end(input: number | 'keyboard') {
    if (hold.current !== input) return
    hold.current = null
    const snap = disabled ? null : getSnapshot()
    setReply(snap ? offlineAnswer('How did that go?', snap, language) : null)
  }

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
    const cancel = () => {
      if (hold.current === null) return
      hold.current = null
      setReply(null)
    }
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

  const listening = reply === 'listening'
  const answer = listening ? null : reply
  return (
    <div className={styles.panel}>
      <div className={styles.controls}>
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
        <small>Coach offline · scripted answer</small>
      </div>
      <div role="status" hidden={!reply} lang={listening ? 'en' : language}>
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

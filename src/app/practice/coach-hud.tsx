'use client'

import { useEffect, useId, useRef, useState, type FocusEvent, type ReactNode } from 'react'
import { isSpeaking } from '@/lib/gostan/speech'
import styles from './coach-hud.module.css'

/** How long a coach line stays on screen after it ends. */
const linger = 6000

function inside(event: FocusEvent<HTMLElement>) {
  return event.currentTarget.contains(event.relatedTarget as Node | null)
}

/**
 * The coach dialogue stays hidden until GostanAI says something. Any new line, cue or answer shows it,
 * and it fades about 6 s after the line ends, unless the pointer or focus is on it. The lines stay in
 * the accessibility tree, so their polite live regions are announced even while the box is hidden.
 */
export function CoachDialogue({ className, children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)
  const held = useRef({ pointer: false, focus: false })
  const last = useRef(0)

  useEffect(() => {
    const node = box.current
    if (!node) return
    const observer = new MutationObserver(() => {
      last.current = performance.now()
      setShown(true)
    })
    observer.observe(node, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['hidden']
    })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!shown) return
    const timer = setInterval(() => {
      const listening = !!box.current?.querySelector('[data-listening]')
      if (held.current.pointer || held.current.focus || listening || isSpeaking()) last.current = performance.now()
      else if (performance.now() - last.current >= linger) setShown(false)
    }, 250)
    return () => clearInterval(timer)
  }, [shown])

  return (
    <div
      ref={box}
      className={styles.dialogue + (className ? ' ' + className : '')}
      data-testid="coach-dialogue"
      data-shown={shown}
      onPointerEnter={() => (held.current.pointer = true)}
      onPointerLeave={() => (held.current.pointer = false)}
      onFocus={() => (held.current.focus = true)}
      onBlur={(event) => {
        if (!inside(event)) held.current.focus = false
      }}
    >
      {children}
    </div>
  )
}

/**
 * The coach portrait is the hub for the session controls. Hovering over it or reaching it with the
 * keyboard opens the bubbles; a tap toggles them on a touch screen.
 */
export function CoachHub({
  className,
  portrait,
  children
}: {
  className?: string
  portrait: ReactNode
  children: ReactNode
}) {
  const id = useId()
  const [hover, setHover] = useState(false),
    [pinned, setPinned] = useState(false),
    [keyboard, setKeyboard] = useState(false)
  const open = hover || pinned || keyboard
  // A short grace period lets the pointer travel from the portrait to the bubbles without closing them.
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cancelClose = () => {
    if (closing.current) clearTimeout(closing.current)
    closing.current = null
  }
  useEffect(() => cancelClose, [])
  return (
    <div
      className={styles.hub + (className ? ' ' + className : '')}
      onPointerEnter={(event) => {
        if (event.pointerType === 'touch') return
        cancelClose()
        setHover(true)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'touch') return
        cancelClose()
        closing.current = setTimeout(() => {
          closing.current = null
          setHover(false)
          setPinned(false)
        }, 300)
      }}
      onFocus={(event) => {
        if (event.target.matches(':focus-visible')) setKeyboard(true)
      }}
      onBlur={(event) => {
        if (!inside(event)) setKeyboard(false)
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        setHover(false)
        setPinned(false)
        setKeyboard(false)
      }}
    >
      <button
        type="button"
        className={styles.face}
        aria-label="GostanAI coach controls"
        aria-expanded={open}
        aria-controls={id}
        onClick={(event) => {
          setPinned(!open)
          if (open) setKeyboard(false)
          // After a mouse or touch press, give Space back to the brake instead of this button.
          if (event.detail > 0) event.currentTarget.blur()
        }}
      >
        {portrait}
      </button>
      <div id={id} role="group" aria-label="Coach controls" className={styles.bubbles} data-open={open}>
        {children}
      </div>
    </div>
  )
}

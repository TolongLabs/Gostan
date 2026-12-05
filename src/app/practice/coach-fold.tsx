'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Glyph } from '@/components/gostan/brand'
import styles from './coach-fold.module.css'

type CoachFoldProps = {
  head: ReactNode
  headClassName?: string
  children: ReactNode
}

// Collapses the coach feedback so it never blocks the street. The body stays mounted, so T still talks.
export function CoachFold({ head, headClassName, children }: CoachFoldProps) {
  const id = useId()
  const body = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(true)
  const [fresh, setFresh] = useState(false)

  useEffect(() => {
    const node = body.current
    if (open || !node) return
    const observer = new MutationObserver(() => setFresh(true))
    observer.observe(node, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['hidden']
    })
    return () => observer.disconnect()
  }, [open])

  return (
    <>
      <div className={headClassName}>
        {head}
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={id}
          aria-label={open ? 'Hide coach' : 'Show coach'}
          onClick={(event) => {
            setOpen(!open)
            setFresh(false)
            // After a mouse or touch press, give Space back to the brake instead of this button.
            if (event.detail > 0) event.currentTarget.blur()
          }}
        >
          <Glyph name="caret-down" size={14} />
          {open ? 'Hide' : 'Show'}
          {fresh && <span className={styles.dot} data-testid="coach-new" aria-hidden="true" />}
        </button>
      </div>
      <span className="sr-only" aria-live="polite">
        {fresh ? 'New coach feedback' : ''}
      </span>
      <div id={id} ref={body} className={styles.body} hidden={!open}>
        {children}
      </div>
    </>
  )
}

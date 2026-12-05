'use client'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { offlineReview, summarise, type ReviewLines } from '@/lib/coach/review'
import { usePreferences } from '@/lib/gostan/device'
import type { Attempt } from '@/lib/street/replay'
import type { Mix, Trigger } from '@/lib/street/simulation'
import styles from './attempt-review.module.css'

const face = { clean: 'happy', contact: 'sheepish', unfinished: 'determined' } as const
const labels = {
  en: { well: 'Went well', wrong: 'Watch', next: 'Try next', offline: 'Offline review · from your measurements' },
  ms: { well: 'Bagus', wrong: 'Perhatikan', next: 'Cuba seterusnya', offline: 'Ulasan luar talian · dari ukuran awak' }
}
const motionQuery = () => matchMedia('(prefers-reduced-motion: reduce)')
function subscribeMotion(update: () => void) {
  const q = motionQuery()
  q.addEventListener('change', update)
  return () => q.removeEventListener('change', update)
}

/** Taiga's head and shoulders: the Live2D model when it loads, otherwise the same crop of her expression still. */
function Coach({ reaction, talk }: { reaction: (typeof face)[keyof typeof face]; talk: number }) {
  const motion = useSyncExternalStore(
    subscribeMotion,
    () => !motionQuery().matches,
    () => false
  )
  const ref = useRef<HTMLIFrameElement>(null)
  const [phase, setPhase] = useState<'loading' | 'live' | 'still'>('loading')
  const shown = motion ? phase : 'still'
  useEffect(() => {
    if (!motion) return
    let done = false
    const fallback = () => {
      done = true
      setPhase('still')
    }
    const timer = setTimeout(fallback, 4000)
    function message(e: MessageEvent) {
      if (done || e.origin !== location.origin || e.source !== ref.current?.contentWindow) return
      if (e.data?.gostanHero === 'ready') {
        clearTimeout(timer)
        setPhase('live')
      } else if (e.data?.gostanHero === 'failed') {
        clearTimeout(timer)
        fallback()
      }
    }
    addEventListener('message', message)
    return () => {
      done = true
      clearTimeout(timer)
      removeEventListener('message', message)
    }
  }, [motion])
  useEffect(() => {
    if (shown === 'live') ref.current?.contentWindow?.postMessage({ reaction }, location.origin)
  }, [shown, reaction])
  useEffect(() => {
    if (shown === 'live' && talk) ref.current?.contentWindow?.postMessage({ talk: true }, location.origin)
  }, [shown, talk])
  return (
    <div
      className={styles.coach}
      role="img"
      aria-label="GostanAI coach"
      data-reaction={reaction}
      data-renderer={shown}
      style={{ backgroundImage: shown === 'live' ? undefined : `url(/gostan/coach/${reaction}.png)` }}
    >
      {shown !== 'still' && (
        <iframe
          title="GostanAI coach"
          tabIndex={-1}
          aria-hidden
          ref={ref}
          src="/gostan/hero.html"
          style={{ opacity: shown === 'live' ? 1 : 0 }}
        />
      )}
    </div>
  )
}

/** GostanAI explains one attempt from its measurements: offline lines at once, the model's when they pass checks. */
export function AttemptReview({
  actual,
  reference,
  trigger,
  step,
  voice
}: {
  actual: Attempt
  reference: Attempt
  trigger: Trigger | Mix
  step: number
  /** True only when the coach voice is on and the session is not muted. */
  voice: boolean
}) {
  const { language } = usePreferences()
  const summary = useMemo(() => summarise(actual, reference, trigger, step), [actual, reference, trigger, step])
  const fallback = useMemo(() => offlineReview(summary, language), [summary, language])
  const key = JSON.stringify([summary, language])
  const [ai, setAi] = useState<{ key: string; lines: ReviewLines | null } | null>(null)
  const [talk, setTalk] = useState(0)
  useEffect(() => {
    const abort = new AbortController()
    fetch('/api/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language, summary }),
      signal: abort.signal
    })
      .then((res) => res.json())
      .then((body) =>
        setAi({
          key,
          lines: typeof body?.well === 'string' ? { well: body.well, wrong: body.wrong, next: body.next } : null
        })
      )
      .catch(() => {
        if (!abort.signal.aborted) setAi({ key, lines: null })
      })
    return () => abort.abort()
  }, [key, language, summary])
  const current = ai?.key === key ? ai : null
  const lines = current?.lines ?? fallback
  // Read the settled lines aloud once, only with the coach voice on and the session unmuted.
  // Muting or closing the review runs the cleanup, which cancels speech in flight.
  const spoken = current ? [lines.well, lines.wrong, lines.next].join(' ') : null
  useEffect(() => {
    if (!spoken || !voice || typeof speechSynthesis === 'undefined') return
    const synth = speechSynthesis
    const say = new SpeechSynthesisUtterance(spoken)
    say.lang = language === 'ms' ? 'ms-MY' : 'en-MY'
    synth.cancel()
    synth.speak(say)
    const id = setTimeout(() => setTalk((n) => n + 1))
    return () => {
      clearTimeout(id)
      synth.cancel()
    }
  }, [spoken, voice, language])
  const t = labels[language]
  return (
    <section className={styles.review} aria-label="GostanAI review" aria-busy={!current}>
      <Coach reaction={face[summary.outcome]} talk={talk} />
      <div className={styles.bubble}>
        <small className={styles.source} aria-live="polite">
          {current?.lines ? 'GostanAI review' : t.offline}
          {!current && <span className={styles.pending}> · GostanAI is checking…</span>}
        </small>
        <dl className={styles.lines} lang={language}>
          {(['well', 'wrong', 'next'] as const).map((k) => (
            <div key={k} data-line={k}>
              <dt>{t[k]}</dt>
              <dd>{lines[k]}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

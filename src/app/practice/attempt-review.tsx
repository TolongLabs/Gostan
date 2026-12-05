'use client'
import { useEffect, useMemo, useState } from 'react'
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

/** GostanAI explains one attempt from its measurements: offline lines at once, the model's when they pass checks. */
export function AttemptReview({
  actual,
  reference,
  trigger,
  step
}: {
  actual: Attempt
  reference: Attempt
  trigger: Trigger | Mix
  step: number
}) {
  const { language } = usePreferences()
  const summary = useMemo(() => summarise(actual, reference, trigger, step), [actual, reference, trigger, step])
  const fallback = useMemo(() => offlineReview(summary, language), [summary, language])
  const key = JSON.stringify([summary, language])
  const [ai, setAi] = useState<{ key: string; lines: ReviewLines | null } | null>(null)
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
  const t = labels[language]
  return (
    <section className={styles.review} aria-label="GostanAI review" aria-busy={!current}>
      <span
        className={styles.avatar}
        role="img"
        aria-label="GostanAI coach"
        data-reaction={face[summary.outcome]}
        style={{ backgroundImage: `url(/gostan/coach/${face[summary.outcome]}.png)` }}
      />
      <div className={styles.body}>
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

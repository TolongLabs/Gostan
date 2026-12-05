'use client'
import { useEffect, useState } from 'react'
import type { Ticket } from '@/lib/controller/client'
import { readTicket } from './pair-phone'

export type PhoneQuestion = { seq: number; text: string }
export const questionPollMs = 600
const seqKey = 'gostan.phone-question-seq'

// The last answered sequence survives a page reload, so the coach never answers a question twice.
function answered(code: string) {
  try {
    const stored = JSON.parse(sessionStorage.getItem(seqKey) ?? 'null')
    return stored?.code === code && Number.isInteger(stored.seq) ? (stored.seq as number) : 0
  } catch {
    return 0
  }
}
function remember(code: string, seq: number) {
  try {
    sessionStorage.setItem(seqKey, JSON.stringify({ code, seq }))
  } catch {
    /* Storage is a convenience only. */
  }
}

/** Polls the paired phone's Talk questions while `paired`. Returns the newest unanswered one. */
export function usePhoneQuestions(paired: boolean, ticketFor: () => Ticket | null = readTicket) {
  const [question, setQuestion] = useState<PhoneQuestion | null>(null)
  useEffect(() => {
    if (!paired) return
    const ticket = ticketFor()
    if (!ticket) return
    const abort = new AbortController()
    let after = answered(ticket.code),
      timer: ReturnType<typeof setTimeout>
    async function poll() {
      let wait = questionPollMs
      try {
        const query = new URLSearchParams({ code: ticket!.code, ticket: ticket!.token, after: String(after) })
        const res = await fetch('/api/controller/question?' + query, { cache: 'no-store', signal: abort.signal })
        if (res.status === 403) return
        // Talk unavailable (no table yet) or a hiccup: keep driving, and check again slowly.
        if (!res.ok) wait = 10_000
        else {
          const { questions } = (await res.json()) as { questions: PhoneQuestion[] }
          const newest = questions.filter((q) => q.seq > after).at(-1)
          if (newest && !abort.signal.aborted) {
            after = newest.seq
            remember(ticket!.code, after)
            setQuestion(newest)
          }
        }
      } catch {
        wait = 2000
      }
      if (!abort.signal.aborted) timer = setTimeout(poll, wait)
    }
    void poll()
    return () => {
      abort.abort()
      clearTimeout(timer)
    }
  }, [paired, ticketFor])
  return question
}

'use client'
import { useEffect, useEffectEvent, useState } from 'react'
import type { Ticket } from '@/lib/controller/client'
import { readTicket } from './pair-phone'

export type PhoneQuestion = { seq: number; text: string }
export type PhoneCommand = { seq: number; kind: 'retry' | 'advance' }
type Item = { seq: number; kind?: string; text: string }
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

/**
 * Polls the paired phone's Talk questions and commands while `paired`. Returns the newest unanswered
 * question, and calls `onCommand` once for the newest new command.
 */
export function usePhoneQuestions(
  paired: boolean,
  onCommand: (command: PhoneCommand) => void = () => {},
  ticketFor: () => Ticket | null = readTicket
) {
  const [question, setQuestion] = useState<PhoneQuestion | null>(null)
  const command = useEffectEvent((c: PhoneCommand) => onCommand(c))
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
          const fresh = ((await res.json()) as { questions: Item[] }).questions.filter((q) => q.seq > after)
          if (fresh.length && !abort.signal.aborted) {
            after = fresh.at(-1)!.seq
            remember(ticket!.code, after)
            const asked = fresh.filter((q) => (q.kind ?? 'question') === 'question').at(-1)
            const order = fresh.filter((q) => q.kind === 'retry' || q.kind === 'advance').at(-1)
            if (asked) setQuestion({ seq: asked.seq, text: asked.text })
            if (order) command({ seq: order.seq, kind: order.kind === 'advance' ? 'advance' : 'retry' })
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

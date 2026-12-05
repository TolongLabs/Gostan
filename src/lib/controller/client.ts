export type Ticket = { code: string; token: string }
export type Packet = { drive: number; steer: number; expires: number }
export class RelayRejected extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly reason?: string
  ) {
    super(message)
  }
}
export async function relay<T>(action: string, fields: object = {}, signal?: AbortSignal): Promise<T> {
  const deadline = AbortSignal.timeout(action === 'input' ? 1500 : 6000)
  const res = await fetch('/api/controller', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...fields }),
    signal: signal ? AbortSignal.any([signal, deadline]) : deadline
  })
  const data = await res.json()
  if (!res.ok) throw new RelayRejected(data.error || 'Controller disconnected.', res.status, data.reason)
  return data as T
}
export const neutral = (): Packet => ({ drive: 0, steer: 0, expires: 0 })
/** Sends one Talk question from the paired phone. A missing table or a slow network rejects softly. */
export async function askCoach(ticket: Ticket, text: string): Promise<{ seq: number }> {
  const res = await fetch('/api/controller/question', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: ticket.code, ticket: ticket.token, text }),
    signal: AbortSignal.timeout(6000)
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new RelayRejected(data.error || 'Talk unavailable', res.status)
  return data
}
/** Sends one allowlisted command, such as Retry, from the paired phone to the desktop. */
export async function sendPhoneCommand(ticket: Ticket, command: 'retry' | 'advance'): Promise<{ seq: number }> {
  const res = await fetch('/api/controller/question', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: ticket.code, ticket: ticket.token, command }),
    signal: AbortSignal.timeout(6000)
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new RelayRejected(data.error || 'Retry unavailable', res.status)
  return data
}

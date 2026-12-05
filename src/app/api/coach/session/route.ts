import { z } from 'zod'
import { createRealtimeSecret } from '@/lib/ai'
import { env } from '@/lib/env'

const inputSchema = z.object({
  trigger: z.enum(['traffic', 'marker', 'pedestrian']),
  note: z.string().max(500).optional()
})
const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i
const clients = new Map<string, Set<Date>>()
const windowMs = 10 * 60_000

// Reserve before awaiting the provider so simultaneous presses cannot mint extra secrets.
function reserve(client: string) {
  const now = new Date()
  for (const [key, slots] of clients) {
    for (const slot of slots) {
      if (now.getTime() - slot.getTime() >= windowMs) slots.delete(slot)
    }
    if (!slots.size) clients.delete(key)
  }
  const slots = clients.get(client) ?? new Set<Date>()
  if (slots.size >= 6) return null
  slots.add(now)
  clients.set(client, slots)
  return () => slots.delete(now)
}

function json(body: object, status: number) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const input = inputSchema.safeParse(await request.json().catch(() => null))
  if (!input.success) return json({ error: 'Invalid practice trigger or note.' }, 400)
  // Next can build request.url from the listener address even when the browser used a LAN hostname.
  const host = request.headers.get('host')
  const local = loopback.test(new URL(request.url).hostname) && (host === null || loopback.test(host))
  // On the deployed site, only the site's own pages may mint a session (same-origin browser request).
  const siteHost = new URL(env.NEXT_PUBLIC_APP_URL).host
  const origin = request.headers.get('origin')
  const sameSite = host === siteHost && origin !== null && new URL(origin).host === siteHost
  if (!local && !sameSite) {
    return json({ error: 'The live coach runs on the Gostan site or the presenting laptop.' }, 403)
  }
  const client = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local'
  const release = reserve(client)
  if (!release) return json({ error: 'Too many live coach sessions.' }, 429)
  try {
    const secret = await createRealtimeSecret(input.data)
    if (secret) return json({ secret: secret.value, expiresAt: secret.expiresAt, model: secret.model }, 200)
    release()
    return json({ offline: true }, 503)
  } catch {
    release()
    return json({ offline: true }, 502)
  }
}

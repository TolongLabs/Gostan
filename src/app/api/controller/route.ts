import { command, ControllerError, handleController, SessionExpired } from '@/lib/controller/session'
import { getDb } from '@/lib/db'
import { env } from '@/lib/env'
export async function POST(request: Request) {
  const parsed = command.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Invalid controller request.' }, { status: 400 })
  if (env.NODE_ENV === 'production' && !env.DATABASE_URL)
    return Response.json({ error: 'Phone pairing needs a shared database. Desktop keys are ready.' }, { status: 503 })
  try {
    return Response.json(await handleController(getDb(), parsed.data), { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    return Response.json(
      {
        error: e instanceof ControllerError ? e.message : 'Pairing unavailable. Use desktop keys.',
        reason: e instanceof ControllerError ? e.reason : undefined
      },
      { status: e instanceof SessionExpired ? 410 : 409 }
    )
  }
}

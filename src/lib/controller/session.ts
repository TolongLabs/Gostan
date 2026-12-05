import { createHash, randomBytes, randomInt } from 'node:crypto'
import { and, eq, gt, isNull, isNotNull, lt, sql } from 'drizzle-orm'
import { z } from 'zod'
import type { Db } from '@/lib/db'
import { controllerSessions as sessions } from '@/lib/db/schema'
export const command = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create') }),
  z.object({ action: z.literal('join'), code: z.string().regex(/^\d{6}$/) }),
  z.object({
    action: z.enum(['poll', 'approve', 'close', 'arm', 'pause']),
    code: z.string().length(6),
    token: z.string().length(48)
  }),
  z.object({
    action: z.literal('setPractice'),
    code: z.string().length(6),
    token: z.string().length(48),
    revision: z.number().int().positive().max(2147483647),
    held: z.boolean(),
    reviewed: z.boolean().optional()
  }),
  z.object({
    action: z.literal('input'),
    code: z.string().length(6),
    token: z.string().length(48),
    seq: z.number().int().positive().max(2147483647),
    drive: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
    steer: z.number().finite().min(-1).max(1)
  })
])
export class ControllerError extends Error {
  constructor(
    message: string,
    readonly reason?: 'lease' | 'paused'
  ) {
    super(message)
  }
}
export class SessionExpired extends ControllerError {
  constructor() {
    super('Pairing expired. Scan a new desktop code.')
  }
}
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export const leaseMs = 650
export async function handleController(db: Db, c: z.infer<typeof command>) {
  const now = new Date()
  if (c.action === 'create') {
    await db.delete(sessions).where(lt(sessions.expires, now))
    const token = randomBytes(24).toString('hex')
    for (let i = 0; i < 4; i++) {
      const code = String(randomInt(100000, 1000000))
      const inserted = await db
        .insert(sessions)
        .values({ hostHash: hash(token), code, expires: new Date(+now + 15 * 60 * 1000) })
        .onConflictDoNothing()
        .returning({ code: sessions.code })
      if (inserted.length) return { code, token }
    }
    throw new ControllerError('Try pairing again.')
  }
  const session = and(eq(sessions.code, c.code), gt(sessions.expires, now))
  if (c.action === 'join') {
    const token = randomBytes(24).toString('hex'),
      challenge = String(randomInt(1000, 10000))
    const row = await db
      .update(sessions)
      .set({ phoneHash: hash(token), challenge })
      .where(and(session, isNull(sessions.phoneHash)))
      .returning({ code: sessions.code })
    if (!row.length) throw new ControllerError('Code expired or already paired.')
    return { code: c.code, token, challenge }
  }
  const host = eq(sessions.hostHash, hash(c.token)),
    phone = eq(sessions.phoneHash, hash(c.token))
  if (c.action === 'close') {
    const row = await db.delete(sessions).where(and(session, host)).returning({ code: sessions.code })
    if (!row.length) throw new SessionExpired()
    return { closed: true }
  }
  if (c.action === 'approve') {
    const rows = await db
      .update(sessions)
      .set({ approved: true })
      .where(and(session, host, isNotNull(sessions.phoneHash)))
      .returning({ challenge: sessions.challenge })
    if (!rows[0]?.challenge) throw new ControllerError('Phone has not joined.')
    return { approved: true }
  }
  if (c.action === 'setPractice') {
    // Older host requests can finish after a retry. They must never reopen input.
    await db
      .update(sessions)
      .set({
        hostRevision: c.revision,
        held: c.held,
        reviewed: c.held && c.reviewed === true,
        armed: false,
        drive: 0,
        steer: 0,
        seq: sql`${sessions.seq} + 1000`
      })
      .where(and(session, host, lt(sessions.hostRevision, c.revision)))
    const [state] = await db.select({ revision: sessions.hostRevision }).from(sessions).where(and(session, host))
    if (!state) throw new SessionExpired()
    return state
  }
  if (c.action === 'arm' || c.action === 'pause') {
    const rows = await db
      .update(sessions)
      .set({ armed: c.action === 'arm', seq: sql`${sessions.seq} + 1000`, drive: 0, steer: 0, updated: now })
      .where(
        and(session, phone, eq(sessions.approved, true), c.action === 'arm' ? eq(sessions.held, false) : undefined)
      )
      .returning({ seq: sessions.seq })
    if (!rows.length) {
      const [state] = await db.select({ held: sessions.held }).from(sessions).where(and(session, phone))
      if (!state) throw new SessionExpired()
      throw new ControllerError(
        state.held ? 'Desktop is reviewing. Retry on desktop, then enable controls here.' : 'Pairing approval required.'
      )
    }
    return { armed: c.action === 'arm', seq: rows[0].seq }
  }
  if (c.action === 'input') {
    const rows = await db
      .update(sessions)
      .set({ drive: c.drive, steer: c.steer, seq: c.seq, updated: now })
      .where(
        and(
          session,
          phone,
          eq(sessions.approved, true),
          eq(sessions.armed, true),
          lt(sessions.seq, c.seq),
          gt(sessions.updated, new Date(+now - leaseMs))
        )
      )
      .returning({ seq: sessions.seq })
    if (rows.length) return { seq: rows[0].seq }
    // The phone sends without waiting for replies, so a slower packet can arrive after a newer one.
    // Report it as stale; only a lapsed lease or a desktop pause stops the controls.
    const [row] = await db
      .select({ seq: sessions.seq, armed: sessions.armed, approved: sessions.approved, updated: sessions.updated })
      .from(sessions)
      .where(and(session, phone))
    if (!row) throw new SessionExpired()
    if (!row.approved || !row.armed) throw new ControllerError('Controls paused. Enable them again.', 'paused')
    if (+row.updated <= +now - leaseMs)
      throw new ControllerError('Connection was slow. Reconnecting controls…', 'lease')
    if (row.seq >= c.seq) return { seq: row.seq, stale: true }
    throw new ControllerError('Controls paused. Enable them again.', 'paused')
  }
  const [row] = await db.select().from(sessions).where(session)
  if (!row || (row.hostHash !== hash(c.token) && row.phoneHash !== hash(c.token))) throw new SessionExpired()
  const remaining = Math.max(0, leaseMs - (Date.now() - +row.updated)),
    active = row.approved && row.armed && remaining > 0
  return {
    challenge: row.challenge,
    approved: row.approved,
    active,
    revision: row.hostRevision,
    reviewed: row.approved && row.held && row.reviewed,
    drive: active ? row.drive : 0,
    steer: active ? row.steer : 0,
    remaining: active ? remaining : 0
  }
}

import { and, desc, eq, gt, lte, sql } from 'drizzle-orm'
import { z } from 'zod'
import type { Db } from '@/lib/db'
import { controllerQuestions as questions, controllerSessions as sessions } from '@/lib/db/schema'
import { hash } from './session'

// Phone Talk lives in its own table. If that table is missing (a deploy before its migration), every
// call here reports Talk as unavailable, and pairing and driving carry on untouched.
export const keep = 10,
  perMinute = 10

const ticket = z.string().length(48),
  code = z.string().regex(/^\d{6}$/)
export const askQuestion = z.object({ code, ticket, text: z.string().trim().min(1).max(200) })
export const readQuestions = z.object({
  code,
  ticket,
  after: z.coerce.number().int().min(0).max(2147483647).optional()
})

export type QuestionResult =
  | { status: 200; body: { seq: number } | { questions: { seq: number; text: string }[] } }
  | { status: 403 | 429 | 503; body: { error: string; unavailable?: true } }

const forbidden = { status: 403, body: { error: 'Pairing expired. Scan a new desktop code.' } } as const
export const unavailable = { status: 503, body: { error: 'Talk unavailable', unavailable: true } } as const

async function owns(db: Db, code: string, ticketHash: ReturnType<typeof eq>) {
  const [row] = await db
    .select({ code: sessions.code })
    .from(sessions)
    .where(and(eq(sessions.code, code), gt(sessions.expires, new Date()), eq(sessions.approved, true), ticketHash))
  return Boolean(row)
}

/** The phone asks. Only the approved phone's ticket may write, at most `perMinute` a minute. */
export async function ask(db: Db, q: z.infer<typeof askQuestion>): Promise<QuestionResult> {
  if (!(await owns(db, q.code, eq(sessions.phoneHash, hash(q.ticket))))) return forbidden
  try {
    const [{ recent }] = await db
      .select({ recent: sql<number>`count(*)::int` })
      .from(questions)
      .where(and(eq(questions.code, q.code), gt(questions.created, new Date(Date.now() - 60_000))))
    if (recent >= perMinute) return { status: 429, body: { error: 'Too many questions. Wait a moment.' } }
    const [row] = await db
      .insert(questions)
      .values({
        code: q.code,
        seq: sql`(select coalesce(max(${questions.seq}), 0) + 1 from ${questions} where ${questions.code} = ${q.code})`,
        text: q.text
      })
      .onConflictDoNothing()
      .returning({ seq: questions.seq })
    if (!row) return { status: 429, body: { error: 'Too many questions. Wait a moment.' } }
    await db.delete(questions).where(and(eq(questions.code, q.code), lte(questions.seq, row.seq - keep)))
    return { status: 200, body: { seq: row.seq } }
  } catch {
    return unavailable
  }
}

/** The desktop reads questions newer than `after`, oldest first. */
export async function listQuestions(db: Db, q: z.infer<typeof readQuestions>): Promise<QuestionResult> {
  if (!(await owns(db, q.code, eq(sessions.hostHash, hash(q.ticket))))) return forbidden
  try {
    const rows = await db
      .select({ seq: questions.seq, text: questions.text })
      .from(questions)
      .where(and(eq(questions.code, q.code), gt(questions.seq, q.after ?? 0)))
      .orderBy(desc(questions.seq))
      .limit(keep)
    return { status: 200, body: { questions: rows.reverse() } }
  } catch {
    return unavailable
  }
}

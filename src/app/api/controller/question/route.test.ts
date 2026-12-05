import { beforeAll, expect, it, vi } from 'vitest'
import { sql } from 'drizzle-orm'
import type { Db } from '@/lib/db'
import { handleController } from '@/lib/controller/session'
import { createTestDb } from '@/test/db'
import { GET, POST } from './route'

let db: Db
vi.mock('@/lib/env', () => ({ env: { NODE_ENV: 'test', DATABASE_URL: '' } }))
vi.mock('@/lib/db', () => ({ getDb: () => db }))

beforeAll(async () => {
  db = await createTestDb()
})

async function pair() {
  const host = await handleController(db, { action: 'create' })
  if (!('token' in host) || !host.code) throw Error('No host ticket')
  const joined = await handleController(db, { action: 'join', code: host.code })
  if (!('token' in joined) || !joined.token) throw Error('No phone ticket')
  await handleController(db, { action: 'approve', code: host.code, token: host.token })
  return { code: host.code, host: host.token, phone: joined.token }
}
const ask = (body: object) =>
  POST(new Request('http://localhost/api/controller/question', { method: 'POST', body: JSON.stringify(body) }))
const read = (code: string, ticket: string, after = 0) =>
  GET(new Request(`http://localhost/api/controller/question?code=${code}&ticket=${ticket}&after=${after}`))

it('lets only the approved phone ask and only its desktop read, newest after a sequence', async () => {
  const { code, host, phone } = await pair()
  const asked = await ask({ code, ticket: phone, text: '  How far is the kerb?  ' })
  expect(asked.status).toBe(200)
  expect(asked.headers.get('Cache-Control')).toBe('no-store')
  expect(await asked.json()).toEqual({ seq: 1 })
  await ask({ code, ticket: phone, text: 'When should I turn?' })

  const listed = await read(code, host)
  expect(listed.headers.get('Cache-Control')).toBe('no-store')
  expect(await listed.json()).toEqual({
    questions: [
      { seq: 1, kind: 'question', text: 'How far is the kerb?' },
      { seq: 2, kind: 'question', text: 'When should I turn?' }
    ]
  })
  expect(await (await read(code, host, 1)).json()).toEqual({
    questions: [{ seq: 2, kind: 'question', text: 'When should I turn?' }]
  })

  // A bad ticket gets a 403 and changes nothing; the host ticket cannot ask and the phone cannot read.
  expect((await ask({ code, ticket: host, text: 'Hi' })).status).toBe(403)
  expect((await ask({ code, ticket: 'x'.repeat(48), text: 'Hi' })).status).toBe(403)
  expect((await read(code, phone)).status).toBe(403)
  expect((await (await read(code, host)).json()).questions).toHaveLength(2)
})

it('refuses an unapproved phone', async () => {
  const host = await handleController(db, { action: 'create' })
  if (!('token' in host) || !host.code) throw Error('No host ticket')
  const joined = await handleController(db, { action: 'join', code: host.code })
  if (!('token' in joined) || !joined.token) throw Error('No phone ticket')
  expect((await ask({ code: host.code, ticket: joined.token, text: 'Hi' })).status).toBe(403)
})

it('validates the text as 1 to 200 characters after trimming', async () => {
  const { code, phone } = await pair()
  for (const text of ['', '   ', 'a'.repeat(201)]) expect((await ask({ code, ticket: phone, text })).status).toBe(400)
  expect((await ask({ code, ticket: phone })).status).toBe(400)
  expect((await ask({ code, ticket: phone, text: 'a'.repeat(200) })).status).toBe(200)
  expect((await GET(new Request('http://localhost/api/controller/question?code=1'))).status).toBe(400)
})

it('rate-limits a session to 10 questions a minute and keeps only the last 10', async () => {
  const { code, host, phone } = await pair()
  for (let i = 1; i <= 10; i++) expect((await ask({ code, ticket: phone, text: 'Q' + i })).status).toBe(200)
  expect((await ask({ code, ticket: phone, text: 'Q11' })).status).toBe(429)
  await db.execute(sql`update controller_questions set created = now() - interval '2 minutes' where code = ${code}`)
  expect(await (await ask({ code, ticket: phone, text: 'Q11' })).json()).toEqual({ seq: 11 })
  const { questions } = await (await read(code, host)).json()
  expect(questions.map((q: { seq: number }) => q.seq)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
})

it('takes only allowlisted commands from the approved phone and lists them with their kind', async () => {
  const { code, host, phone } = await pair()
  expect(await (await ask({ code, ticket: phone, text: 'How far is the kerb?' })).json()).toEqual({ seq: 1 })
  const sent = await ask({ code, ticket: phone, command: 'retry' })
  expect(sent.status).toBe(200)
  expect(sent.headers.get('Cache-Control')).toBe('no-store')
  expect(await sent.json()).toEqual({ seq: 2 })
  expect((await ask({ code, ticket: host, command: 'retry' })).status).toBe(403)
  expect((await ask({ code, ticket: 'x'.repeat(48), command: 'retry' })).status).toBe(403)
  for (const command of ['close', 'drive', '', 1])
    expect((await ask({ code, ticket: phone, command })).status).toBe(400)
  expect(await (await read(code, host)).json()).toEqual({
    questions: [
      { seq: 1, kind: 'question', text: 'How far is the kerb?' },
      { seq: 2, kind: 'retry', text: 'retry' }
    ]
  })
})

it('keeps Talk working and reports commands unavailable before the kind column exists', async () => {
  const { code, host, phone } = await pair()
  await db.execute(sql`alter table controller_questions drop column kind`)
  try {
    const sent = await ask({ code, ticket: phone, command: 'retry' })
    expect(sent.status).toBe(503)
    expect(await sent.json()).toMatchObject({ unavailable: true })
    expect((await ask({ code, ticket: phone, text: 'When should I turn?' })).status).toBe(200)
    expect(await (await read(code, host)).json()).toEqual({
      questions: [{ seq: 1, kind: 'question', text: 'When should I turn?' }]
    })
  } finally {
    await db.execute(sql`alter table controller_questions add column kind text not null default 'question'`)
  }
})

it('reports Talk unavailable when the table is missing, and pairing still works', async () => {
  const { code, host, phone } = await pair()
  await db.execute(sql`drop table controller_questions`)
  const asked = await ask({ code, ticket: phone, text: 'How far is the kerb?' })
  expect(asked.status).toBe(503)
  expect(await asked.json()).toMatchObject({ error: 'Talk unavailable', unavailable: true })
  expect((await read(code, host)).status).toBe(503)
  expect(await handleController(db, { action: 'poll', code, token: host })).toMatchObject({ approved: true })
})

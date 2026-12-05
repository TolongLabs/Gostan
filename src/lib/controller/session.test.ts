import { beforeAll, expect, it } from 'vitest'
import type { Db } from '@/lib/db'
import { createTestDb } from '@/test/db'
import { eq } from 'drizzle-orm'
import { controllerSessions } from '@/lib/db/schema'
import { handleController as handle } from './session'
let db: Db
beforeAll(async () => {
  db = await createTestDb()
})
it('requires approval, keeps one controller, expires held inputs and revokes both tickets', async () => {
  const host = await handle(db, { action: 'create' })
  if (!('token' in host) || !host.token || !host.code) throw Error('No host ticket')
  const { code, token } = host
  const joined = await handle(db, { action: 'join', code })
  if (!('token' in joined) || !joined.token) throw Error('No controller')
  const phone = { code, token: joined.token },
    desktop = { code, token }
  await expect(handle(db, { action: 'arm', ...phone })).rejects.toThrow()
  await expect(handle(db, { action: 'join', code })).rejects.toThrow()
  await expect(handle(db, { action: 'approve', ...phone })).rejects.toThrow()
  await handle(db, { action: 'approve', ...desktop })
  const armed = await handle(db, { action: 'arm', ...phone })
  if (!('seq' in armed) || !armed.seq) throw Error('No sequence')
  const input = { action: 'input' as const, ...phone, seq: armed.seq + 1, drive: -1 as const, steer: 0.25 }
  await handle(db, input)
  expect(await handle(db, { action: 'poll', ...desktop })).toMatchObject({ active: true, drive: -1, steer: 0.25 })
  expect(await handle(db, input)).toMatchObject({ stale: true })
  await db
    .update(controllerSessions)
    .set({ updated: new Date(Date.now() - 2000) })
    .where(eq(controllerSessions.code, code))
  expect(await handle(db, { action: 'poll', ...desktop })).toMatchObject({ active: false, drive: 0 })
  await expect(handle(db, { ...input, seq: input.seq + 1 })).rejects.toThrow()
  await handle(db, { action: 'arm', ...phone })
  expect(await handle(db, { ...input, seq: input.seq + 2 })).toMatchObject({ stale: true })
  expect(await handle(db, { action: 'poll', ...desktop })).toMatchObject({ drive: 0, steer: 0 })
  const setPractice = (revision: number, held: boolean, reviewed = false) =>
    handle(db, { action: 'setPractice', ...desktop, revision, held, reviewed })
  await expect(handle(db, { action: 'setPractice', ...phone, revision: 1, held: true })).rejects.toThrow()
  await setPractice(1, true, true)
  expect(await handle(db, { action: 'poll', ...phone })).toMatchObject({ reviewed: true, active: false })
  await expect(handle(db, { action: 'arm', ...phone })).rejects.toThrow('Desktop is reviewing')
  await expect(handle(db, { ...input, seq: input.seq + 10 })).rejects.toThrow()
  expect(await handle(db, { action: 'poll', ...desktop })).toMatchObject({ approved: true, active: false, drive: 0 })
  await setPractice(2, false)
  await setPractice(1, true)
  expect(await handle(db, { action: 'poll', ...desktop })).toMatchObject({
    revision: 2,
    active: false,
    reviewed: false
  })
  const resumed = await handle(db, { action: 'arm', ...phone })
  if (!('seq' in resumed) || !resumed.seq) throw Error('No sequence after retry')
  await setPractice(2, false)
  await handle(db, { ...input, seq: resumed.seq + 1 })
  expect(await handle(db, { action: 'poll', ...desktop })).toMatchObject({ active: true, drive: -1 })
  await handle(db, { action: 'close', ...desktop })
  await expect(handle(db, { action: 'poll', ...phone })).rejects.toThrow()
})

it('answers a late, out-of-order input as stale without pausing the controls', async () => {
  const host = await handle(db, { action: 'create' })
  if (!('token' in host) || !host.token || !host.code) throw Error('No host ticket')
  const joined = await handle(db, { action: 'join', code: host.code })
  if (!('token' in joined) || !joined.token) throw Error('No controller')
  const phone = { code: host.code, token: joined.token },
    desktop = { code: host.code, token: host.token }
  await handle(db, { action: 'approve', ...desktop })
  const armed = await handle(db, { action: 'arm', ...phone })
  if (!('seq' in armed) || !armed.seq) throw Error('No sequence')
  const input = { action: 'input' as const, ...phone, drive: 1 as const, steer: 0 }
  await handle(db, { ...input, seq: armed.seq + 2, steer: 0.5 })
  expect(await handle(db, { ...input, seq: armed.seq + 1, steer: -1 })).toMatchObject({ stale: true })
  expect(await handle(db, { action: 'poll', ...desktop })).toMatchObject({ active: true, drive: 1, steer: 0.5 })
  await db
    .update(controllerSessions)
    .set({ updated: new Date(Date.now() - 2000) })
    .where(eq(controllerSessions.code, host.code))
  await expect(handle(db, { ...input, seq: armed.seq + 3 })).rejects.toMatchObject({ reason: 'lease' })
  await handle(db, { action: 'setPractice', ...desktop, revision: 1, held: true })
  await expect(handle(db, { ...input, seq: armed.seq + 2000 })).rejects.toMatchObject({ reason: 'paused' })
})

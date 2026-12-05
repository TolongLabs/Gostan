import { beforeAll, expect, it, vi } from 'vitest'
import type { Db } from '@/lib/db'
import { createTestDb } from '@/test/db'
import { eq } from 'drizzle-orm'
import { controllerSessions } from '@/lib/db/schema'
import { capMs, handleController as handle, idleMs, SessionExpired, slideUntil } from './session'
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

async function pair() {
  const host = await handle(db, { action: 'create' })
  if (!('token' in host) || !host.token || !host.code) throw Error('No host ticket')
  const joined = await handle(db, { action: 'join', code: host.code })
  if (!('token' in joined) || !joined.token) throw Error('No controller')
  return { phone: { code: host.code, token: joined.token }, desktop: { code: host.code, token: host.token } }
}
const expiryOf = async (code: string) =>
  +(await db.select().from(controllerSessions).where(eq(controllerSessions.code, code)))[0].expires
const setExpiry = (code: string, at: number) =>
  db
    .update(controllerSessions)
    .set({ expires: new Date(at) })
    .where(eq(controllerSessions.code, code))

it('slides the expiry an hour ahead on activity from either side, and expires after an idle hour', async () => {
  const { phone, desktop } = await pair()
  await setExpiry(phone.code, Date.now() + 5 * 60_000)
  await handle(db, { action: 'poll', ...desktop })
  expect(await expiryOf(phone.code)).toBeGreaterThan(Date.now() + idleMs - 5000)
  await handle(db, { action: 'approve', ...desktop })
  const armed = await handle(db, { action: 'arm', ...phone })
  if (!('seq' in armed) || !armed.seq) throw Error('No sequence')
  await setExpiry(phone.code, Date.now() + 5 * 60_000)
  await handle(db, { action: 'input', ...phone, seq: armed.seq + 1, drive: 1, steer: 0 })
  expect(await expiryOf(phone.code)).toBeGreaterThan(Date.now() + idleMs - 5000)
  await setExpiry(phone.code, Date.now() - 1)
  await expect(handle(db, { action: 'poll', ...desktop })).rejects.toBeInstanceOf(SessionExpired)
  await expect(handle(db, { action: 'poll', ...phone })).rejects.toBeInstanceOf(SessionExpired)
})

it('does not extend for a wrong ticket, a wrong code or an unpaired code', async () => {
  const { phone, desktop } = await pair()
  const soon = Date.now() + 5 * 60_000
  await setExpiry(phone.code, soon)
  const forged = '0'.repeat(48),
    other = phone.code === '999999' ? '999998' : '999999'
  await expect(handle(db, { action: 'poll', code: phone.code, token: forged })).rejects.toBeInstanceOf(SessionExpired)
  await expect(handle(db, { action: 'arm', code: phone.code, token: forged })).rejects.toBeInstanceOf(SessionExpired)
  await expect(handle(db, { action: 'approve', code: phone.code, token: phone.token })).rejects.toThrow()
  await expect(handle(db, { action: 'poll', code: other, token: desktop.token })).rejects.toThrow()
  expect(await expiryOf(phone.code)).toBe(soon)
  const host = await handle(db, { action: 'create' })
  if (!('token' in host) || !host.token || !host.code) throw Error('No host ticket')
  const open = Date.now() + 2 * 60_000
  await setExpiry(host.code, open)
  await handle(db, { action: 'poll', code: host.code, token: host.token })
  await handle(db, { action: 'setPractice', code: host.code, token: host.token, revision: 1, held: false })
  expect(await expiryOf(host.code)).toBe(open)
})

it('ends an active pairing 12 hours after the code was made', async () => {
  const start = Date.now()
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    vi.setSystemTime(start)
    const { phone, desktop } = await pair()
    await handle(db, { action: 'poll', ...desktop })
    for (let t = 50 * 60_000, side = 0; t < capMs; t += 50 * 60_000, side++) {
      vi.setSystemTime(start + t)
      await handle(db, { action: 'poll', ...(side % 2 ? phone : desktop) })
      expect(await expiryOf(phone.code)).toBeLessThanOrEqual(start + capMs)
    }
    expect(await expiryOf(phone.code)).toBe(start + capMs)
    vi.setSystemTime(start + capMs + 1)
    await expect(handle(db, { action: 'poll', ...desktop })).rejects.toBeInstanceOf(SessionExpired)
    await expect(handle(db, { action: 'poll', ...phone })).rejects.toBeInstanceOf(SessionExpired)
  } finally {
    vi.useRealTimers()
  }
})

it('reads the creation time from a ticket and ignores tickets without one', () => {
  const now = new Date(1_800_000_000_000),
    created = (ms: number) => (+now - ms).toString(16).padStart(12, '0') + 'a'.repeat(36)
  expect(+slideUntil(created(0), now)).toBe(+now + idleMs)
  expect(+slideUntil(created(capMs - 10 * 60_000), now)).toBe(+now + 10 * 60_000)
  expect(+slideUntil('f'.repeat(48), now)).toBe(+now)
})

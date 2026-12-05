import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createRealtimeSecret } from '@/lib/ai'
import { POST } from './route'

vi.mock('@/lib/ai', () => ({ createRealtimeSecret: vi.fn() }))
const mint = vi.mocked(createRealtimeSecret)
const url = 'http://localhost/api/coach/session'
const body = JSON.stringify({ trigger: 'marker', note: 'Kereta belakang' })

function post(input = body, host = url, ip?: string) {
  return POST(
    new Request(host, {
      method: 'POST',
      body: input,
      headers: ip ? { 'x-forwarded-for': ip } : {}
    })
  )
}

async function response(res: Response, status: number) {
  expect(res.status).toBe(status)
  expect(res.headers.get('Cache-Control')).toBe('no-store')
  return res.json()
}

beforeEach(() => {
  mint.mockReset().mockResolvedValue({ value: 'test-token', expiresAt: 99, model: 'voice-model' })
})
afterEach(() => vi.useRealTimers())

it.each(['{', '{}', '{"trigger":"other"}', JSON.stringify({ trigger: 'marker', note: 'a'.repeat(501) })])(
  'rejects invalid input before minting',
  async (input) => {
    await response(await post(input), 400)
    expect(mint).not.toHaveBeenCalled()
  }
)

it('declines requests made on the LAN', async () => {
  expect(await response(await post(body, 'http://192.168.1.5/api/coach/session'), 403)).toEqual({
    error: 'The live coach runs on the Gostan site or the presenting laptop.'
  })
  expect(mint).not.toHaveBeenCalled()
})

it('declines a LAN Host header when Next constructs the request URL from its local listener', async () => {
  const request = new Request(url, { method: 'POST', body, headers: { host: '192.168.1.5:3100' } })
  await response(await POST(request), 403)
  expect(mint).not.toHaveBeenCalled()
})

it.each(['localhost', '127.0.0.1', '[::1]'])('returns the session on %s', async (host) => {
  expect(await response(await post(body, `http://${host}/api/coach/session`), 200)).toEqual({
    secret: 'test-token',
    expiresAt: 99,
    model: 'voice-model'
  })
  expect(mint).toHaveBeenCalledWith({ trigger: 'marker', note: 'Kereta belakang' })
})

it('keeps the coach offline when the provider is unavailable or fails', async () => {
  mint.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('private upstream message'))
  expect(await response(await post(), 503)).toEqual({ offline: true })
  expect(await response(await post(), 502)).toEqual({ offline: true })
})

it('keeps slots available when no secret is issued', async () => {
  const ip = '192.0.2.3'
  mint.mockResolvedValue(null)
  for (let i = 0; i < 6; i++) await response(await post(body, url, ip), 503)
  mint.mockRejectedValueOnce(new Error('Unavailable'))
  await response(await post(body, url, ip), 502)
  mint.mockResolvedValueOnce({ value: 'test-token', expiresAt: null, model: 'voice-model' })
  await response(await post(body, url, ip), 200)
})

it('limits concurrent mints by first IP over a rolling ten minutes', async () => {
  vi.useFakeTimers()
  const first = '192.0.2.1'
  const same = first + ', 192.0.2.2'
  for (const res of await Promise.all(Array.from({ length: 5 }, () => post(body, url, same)))) {
    await response(res, 200)
  }
  vi.advanceTimersByTime(60_000)
  const pair = await Promise.all([post(body, url, first), post(body, url, same)])
  await response(pair[0], 200)
  await response(pair[1], 429)
  expect(mint).toHaveBeenCalledTimes(6)
  await response(await post(body, url, '192.0.2.2'), 200)
  vi.advanceTimersByTime(9 * 60_000)
  for (let i = 0; i < 5; i++) await response(await post(body, url, first), 200)
  await response(await post(body, url, first), 429)
})

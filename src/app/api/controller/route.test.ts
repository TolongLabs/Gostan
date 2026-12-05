import { expect, it, vi } from 'vitest'
import { POST } from './route'
vi.mock('@/lib/env', () => ({ env: { NODE_ENV: 'production', DATABASE_URL: '' } }))
it('leaves the desktop available when a production instance lacks shared storage', async () => {
  const result = await POST(
    new Request('http://localhost/api/controller', { method: 'POST', body: JSON.stringify({ action: 'create' }) })
  )
  expect(result.status).toBe(503)
  expect(await result.json()).toMatchObject({ error: expect.stringContaining('Desktop keys are ready') })
})

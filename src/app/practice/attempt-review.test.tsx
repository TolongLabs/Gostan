import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { replay } from '@/lib/street/replay'
import { AttemptReview } from './attempt-review'

const speak = vi.fn(),
  cancel = vi.fn()
beforeEach(() => {
  speak.mockReset()
  cancel.mockReset()
  vi.stubGlobal('speechSynthesis', { speak, cancel })
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      lang = ''
      constructor(public text: string) {}
    }
  )
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ offline: true }))
  )
})
afterEach(() => vi.unstubAllGlobals())

const reference = replay('traffic', 0)
const kerb = { ...reference, touches: 1, contacts: ['kerb'], complete: false }

async function settled(voice: boolean) {
  const view = render(<AttemptReview actual={kerb} reference={reference} trigger="traffic" step={0} voice={voice} />)
  const review = screen.getByRole('region', { name: 'GostanAI review' })
  await waitFor(() => expect(review.getAttribute('aria-busy')).toBe('false'))
  expect(review.querySelectorAll('dd')).toHaveLength(3)
  expect(review.textContent).toContain('The rear wheel touched the kerb 1 time.')
  return view
}

it('stays silent when the session is muted or the coach voice is off, and keeps the captions', async () => {
  await settled(false)
  expect(speak).not.toHaveBeenCalled()
})

it('speaks the settled review once when the voice is on and unmuted', async () => {
  await settled(true)
  expect(speak).toHaveBeenCalledTimes(1)
  expect(speak.mock.calls[0][0].text).toContain('The rear wheel touched the kerb 1 time.')
})

it('cancels speech in flight when the session is muted or the review closes', async () => {
  const view = await settled(true)
  cancel.mockClear()
  view.rerender(<AttemptReview actual={kerb} reference={reference} trigger="traffic" step={0} voice={false} />)
  expect(cancel).toHaveBeenCalled()
  expect(speak).toHaveBeenCalledTimes(1)
  view.rerender(<AttemptReview actual={kerb} reference={reference} trigger="traffic" step={0} voice />)
  cancel.mockClear()
  view.unmount()
  expect(cancel).toHaveBeenCalled()
})

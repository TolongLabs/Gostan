import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { questionPollMs, usePhoneQuestions } from './phone-questions'

const ticket = { code: '123456', token: 'h'.repeat(48) }
const ticketFor = () => ticket

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  sessionStorage.clear()
})

it('polls only while paired, returns each new question once and resumes after the last seq', async () => {
  vi.useFakeTimers()
  const replies = [[], [{ seq: 1, text: 'How far is the kerb?' }], [], [{ seq: 2, text: 'When should I turn?' }]]
  const fetch = vi.fn(async (url: string) => {
    void url
    return Response.json({ questions: replies.shift() ?? [] })
  })
  vi.stubGlobal('fetch', fetch)
  const view = renderHook(({ paired }) => usePhoneQuestions(paired, undefined, ticketFor), {
    initialProps: { paired: false }
  })
  await act(() => vi.advanceTimersByTimeAsync(2000))
  expect(fetch).not.toHaveBeenCalled()

  view.rerender({ paired: true })
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(String(fetch.mock.calls[0][0])).toBe(`/api/controller/question?code=123456&ticket=${ticket.token}&after=0`)
  expect(view.result.current).toBeNull()
  await act(() => vi.advanceTimersByTimeAsync(questionPollMs))
  expect(view.result.current).toEqual({ seq: 1, text: 'How far is the kerb?' })
  await act(() => vi.advanceTimersByTimeAsync(questionPollMs))
  expect(String(fetch.mock.calls[2][0])).toContain('after=1')
  expect(view.result.current).toEqual({ seq: 1, text: 'How far is the kerb?' })
  await act(() => vi.advanceTimersByTimeAsync(questionPollMs))
  expect(view.result.current).toEqual({ seq: 2, text: 'When should I turn?' })

  view.rerender({ paired: false })
  const calls = fetch.mock.calls.length
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(fetch).toHaveBeenCalledTimes(calls)

  // A reload of practice resumes after the last answered question.
  view.rerender({ paired: true })
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(String(fetch.mock.calls.at(-1)![0])).toContain('after=2')
  view.unmount()
})

it('backs off when Talk is unavailable and stops on a revoked ticket', async () => {
  vi.useFakeTimers()
  const fetch = vi
    .fn(async () => Response.json({ error: 'Pairing expired.' }, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ error: 'Talk unavailable', unavailable: true }, { status: 503 }))
  vi.stubGlobal('fetch', fetch)
  const view = renderHook(() => usePhoneQuestions(true, undefined, ticketFor))
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(fetch).toHaveBeenCalledTimes(1)
  await act(() => vi.advanceTimersByTimeAsync(questionPollMs * 5))
  expect(fetch).toHaveBeenCalledTimes(1)
  await act(() => vi.advanceTimersByTimeAsync(10_000))
  expect(fetch).toHaveBeenCalledTimes(2)
  await act(() => vi.advanceTimersByTimeAsync(30_000))
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(view.result.current).toBeNull()
  view.unmount()
})

it('hands a new Retry command to the desktop once and keeps it out of the coach questions', async () => {
  vi.useFakeTimers()
  const replies = [
    [
      { seq: 1, kind: 'question', text: 'How far is the kerb?' },
      { seq: 2, kind: 'retry', text: 'retry' }
    ],
    []
  ]
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ questions: replies.shift() ?? [] }))
  )
  const onCommand = vi.fn()
  const view = renderHook(() => usePhoneQuestions(true, onCommand, ticketFor))
  await act(() => vi.advanceTimersByTimeAsync(questionPollMs * 3))
  expect(onCommand).toHaveBeenCalledOnce()
  expect(onCommand).toHaveBeenCalledWith({ seq: 2, kind: 'retry' })
  expect(view.result.current).toEqual({ seq: 1, text: 'How far is the kerb?' })
  view.unmount()
})

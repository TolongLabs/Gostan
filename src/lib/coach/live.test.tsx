import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CoachPanel } from '@/app/practice/coach-panel'
import { createEventHandler, textQuestion } from './live'
import type { CarSnapshot } from './snapshot'

function setup(snapshot: () => CarSnapshot | null = () => null) {
  const ctx = { snapshot, send: vi.fn(), onCaption: vi.fn(), onError: vi.fn() }
  return { ...ctx, handle: createEventHandler(ctx) }
}

it('streams partial captions, uses the final transcript and clears the buffer between turns', () => {
  const { handle, onCaption } = setup()
  const delta = (delta: string) => handle({ type: 'response.output_audio_transcript.delta', delta })
  delta('Stop')
  delta(' first')
  handle({ type: 'response.output_audio_transcript.done', transcript: 'Stop first.' })
  delta('Bagus')
  handle({ type: 'response.output_audio_transcript.done' })
  expect(onCaption.mock.calls).toEqual([
    ['Stop', false],
    ['Stop first', false],
    ['Stop first.', true],
    ['Bagus', false],
    ['Bagus', true]
  ])
})

it('answers each measured-state call and resumes the response once', () => {
  let snapshot: CarSnapshot | null = null
  const { handle, send } = setup(() => snapshot)
  const call = { type: 'function_call', name: 'get_car_state', call_id: 'first' }
  const done = (output: object[]) => handle({ type: 'response.done', response: { output } })
  done([{ ...call, name: 'other' }, { type: 'message' }])
  expect(send).not.toHaveBeenCalled()
  done([call])
  expect(send.mock.calls).toEqual([
    [
      {
        type: 'conversation.item.create',
        item: { type: 'function_call_output', call_id: 'first', output: '{"available":false}' }
      }
    ],
    [{ type: 'response.create' }]
  ])

  snapshot = {
    step: 1,
    trigger: 'marker',
    course: 'parallel',
    vehicle: 'myvi',
    moving: false,
    kerbClearance: 0.82,
    lastContact: null,
    turnOffset: -0.15
  }
  send.mockClear()
  done([call, { type: 'message' }, { ...call, call_id: 'second' }])
  expect(send.mock.calls).toEqual([
    ...['first', 'second'].map((call_id) => [
      {
        type: 'conversation.item.create',
        item: {
          type: 'function_call_output',
          call_id,
          output: JSON.stringify(snapshot)
        }
      }
    ]),
    [{ type: 'response.create' }]
  ])
})

it('ignores unrelated and malformed input and expected cancellation errors', () => {
  const { handle, onCaption, onError, send } = setup()
  for (const event of [
    null,
    false,
    {},
    { type: 'session.created' },
    { type: 'response.done', response: { output: [null, { type: 'message' }] } },
    { type: 'response.output_audio_transcript.delta', delta: 7 },
    { type: 'error', error: { code: 'response_cancel_not_active', message: 'No response active' } },
    { type: 'error', error: { message: 'Cancellation failed: no active response' } }
  ])
    handle(event)
  expect(onCaption).not.toHaveBeenCalled()
  expect(onError).not.toHaveBeenCalled()
  expect(send).not.toHaveBeenCalled()
  handle({ type: 'error', error: { message: 'Connection failed' } })
  handle({ type: 'error' })
  expect(onError.mock.calls).toEqual([['Connection failed'], ['The live coach hit an error.']])
})

// Exercise the live paths through Talk, with browser media, WebRTC and HTTP all local to the test.
describe('push-to-talk in the practice panel', () => {
  const snap: CarSnapshot = {
    step: 1,
    trigger: 'marker',
    course: 'parallel',
    vehicle: 'myvi',
    moving: false,
    kerbClearance: 0.82,
    lastContact: null,
    turnOffset: null
  }

  function browser() {
    const track = { enabled: true, stop: vi.fn() }
    const stream = { getTracks: () => [track], getAudioTracks: () => [track] }
    const mic = vi.fn(async () => stream)
    const channel = {
      readyState: 'connecting',
      send: vi.fn(),
      close: vi.fn(),
      onopen: null as (() => void) | null,
      onmessage: null as ((event: { data: string }) => void) | null
    }
    const pc = {
      addTrack: vi.fn(),
      createDataChannel: vi.fn(() => channel),
      createOffer: async () => ({ sdp: 'test offer' }),
      setLocalDescription: vi.fn(),
      setRemoteDescription: vi.fn(),
      close: vi.fn()
    }
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: mic } })
    vi.stubGlobal('RTCPeerConnection', function () {
      return pc
    })
    vi.stubGlobal('isSecureContext', true)
    const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
      if (url === '/api/coach/session') return Response.json({ secret: 'test-token' })
      if (url === 'https://api.openai.com/v1/realtime/calls') return new Response('test answer')
      throw new Error('Unexpected URL')
    })
    vi.stubGlobal('fetch', fetch)
    const getSnapshot = vi.fn(() => snap)
    const panel = (voice: boolean) => (
      <CoachPanel getSnapshot={getSnapshot} trigger="marker" note="lupa" language="en" voice={voice} />
    )
    const view = render(panel(false))
    return { track, stream, mic, channel, pc, fetch, getSnapshot, view, panel }
  }

  const press = () =>
    act(async () => {
      fireEvent.keyDown(window, { key: 't' })
    })
  const release = () =>
    act(async () => {
      fireEvent.keyUp(window, { key: 't' })
    })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('returns the offline measurement while the session request is still pending', async () => {
    const { mic, fetch } = browser()
    const session = Promise.withResolvers<Response>()
    fetch.mockReturnValueOnce(session.promise)
    await press()
    await release()
    expect(screen.getByText(/Kerb clearance is 0.82 m/)).toBeVisible()
    await press()
    await release()
    expect(fetch).toHaveBeenCalledTimes(1)
    await act(async () => {
      session.resolve(Response.json({ offline: true }, { status: 503 }))
    })
    expect(mic).not.toHaveBeenCalled()
  })

  it('keeps the first hold offline, then sends live turns with the release-time state', async () => {
    const { track, stream, mic, channel, pc, fetch, getSnapshot, view, panel } = browser()
    await press()
    expect(screen.getByText('Listening…')).toBeVisible()
    expect(fetch.mock.calls[0]).toMatchObject([
      '/api/coach/session',
      {
        method: 'POST',
        body: JSON.stringify({ trigger: 'marker', note: 'lupa' })
      }
    ])
    expect(mic).toHaveBeenCalledWith({ audio: true })
    expect(track.enabled).toBe(false)
    expect(pc.addTrack).toHaveBeenCalledWith(track, stream)
    expect(pc.createDataChannel).toHaveBeenCalledWith('oai-events')
    expect(fetch.mock.calls[1]).toMatchObject([
      'https://api.openai.com/v1/realtime/calls',
      {
        method: 'POST',
        body: 'test offer',
        headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/sdp' }
      }
    ])
    expect(pc.setRemoteDescription).toHaveBeenCalledWith({ type: 'answer', sdp: 'test answer' })
    await act(async () => {
      channel.readyState = 'open'
      channel.onopen!()
    })
    expect(screen.getByText('Coach live · OpenAI Realtime')).toBeVisible()
    await release()
    expect(screen.getByText(/Kerb clearance is 0.82 m/)).toBeVisible()
    expect(channel.send).not.toHaveBeenCalled()
    const audio = view.container.querySelector('audio')!
    expect(audio.muted).toBe(true)
    view.rerender(panel(true))
    expect(audio.muted).toBe(false)

    await press()
    expect(track.enabled).toBe(true)
    const atRelease = { ...snap, turnOffset: -0.25 }
    getSnapshot.mockReturnValue(atRelease)
    await release()
    expect(track.enabled).toBe(false)
    expect(screen.getByText('0.25 m earlier')).toBeVisible()
    expect(channel.send.mock.calls.map(([e]) => JSON.parse(e).type)).toEqual([
      'input_audio_buffer.clear',
      'response.cancel',
      'input_audio_buffer.commit',
      'response.create'
    ])
    getSnapshot.mockReturnValue(snap)
    const emit = (event: object) => act(() => channel.onmessage!({ data: JSON.stringify(event) }))
    emit({
      type: 'response.done',
      response: { output: [{ type: 'function_call', name: 'get_car_state', call_id: 'car' }] }
    })
    expect(JSON.parse(channel.send.mock.calls[4][0]).item.output).toBe(JSON.stringify(atRelease))
    emit({ type: 'response.output_audio_transcript.delta', delta: 'You turned' })
    expect(screen.getByText('You turned')).toBeVisible()
    emit({ type: 'response.output_audio_transcript.done', transcript: 'You turned early.' })
    expect(screen.getByText('You turned early.')).toBeVisible()
    emit({ type: 'error', error: { message: 'Voice disconnected.' } })
    expect(screen.getByText('Voice disconnected.')).toBeVisible()
    expect(screen.getByText('Coach offline · scripted answer')).toBeVisible()
    await press()
    await release()
    expect(screen.getByText(/Kerb clearance is 0.82 m/)).toBeVisible()
    view.unmount()
    expect(fetch).toHaveBeenCalledTimes(2)
    for (const close of [track.stop, channel.close, pc.close]) expect(close).toHaveBeenCalledTimes(1)
  })

  it.each(['insecure', 'offline', 'microphone denied', 'SDP rejected', 'channel timeout'])(
    'keeps the scripted coach available after %s',
    async (failure) => {
      vi.useFakeTimers()
      const { mic, fetch, track, pc, channel } = browser()
      if (failure === 'insecure') vi.stubGlobal('isSecureContext', false)
      if (failure === 'offline') fetch.mockResolvedValueOnce(Response.json({ offline: true }, { status: 503 }))
      if (failure === 'microphone denied') mic.mockRejectedValueOnce(new Error('No microphone permission'))
      if (failure === 'SDP rejected')
        fetch
          .mockResolvedValueOnce(Response.json({ secret: 'test-token' }))
          .mockResolvedValueOnce(new Response(null, { status: 401 }))
      await press()
      await release()
      expect(screen.getByText(/Kerb clearance is 0.82 m/)).toBeVisible()
      if (failure === 'channel timeout') await act(() => vi.advanceTimersByTimeAsync(8000))
      await press()
      await release()
      expect(screen.getByText('Coach offline · scripted answer')).toBeVisible()
      expect(fetch.mock.calls.filter(([url]) => url === '/api/coach/session')).toHaveLength(
        failure === 'insecure' ? 0 : 1
      )
      expect(mic).toHaveBeenCalledTimes(failure === 'insecure' || failure === 'offline' ? 0 : 1)
      if (failure === 'SDP rejected' || failure === 'channel timeout') {
        for (const close of [track.stop, channel.close, pc.close]) expect(close).toHaveBeenCalledOnce()
      }
    }
  )

  it('stops the microphone if the learner leaves while the permission prompt is open', async () => {
    const { mic, stream, track, pc, view } = browser()
    const permission = Promise.withResolvers<typeof stream>()
    mic.mockReturnValueOnce(permission.promise)
    await press()
    fireEvent.blur(window)
    expect(screen.getByText(/Kerb clearance is 0.82 m/)).toBeVisible()
    view.unmount()
    await act(async () => {
      permission.resolve(stream)
    })
    expect(track.stop).toHaveBeenCalledOnce()
    expect(pc.addTrack).not.toHaveBeenCalled()
  })

  it('answers a phone question offline with the measured state and shows the learner caption', async () => {
    const { fetch, getSnapshot, view } = browser()
    const ask = (seq: number, text: string) => (
      <CoachPanel
        getSnapshot={getSnapshot}
        trigger="marker"
        language="en"
        voice={false}
        remoteQuestion={{ seq, text }}
      />
    )
    view.rerender(ask(1, 'How far is the kerb?'))
    expect(screen.getByText('You (phone): How far is the kerb?')).toBeVisible()
    expect(screen.getByText(/Kerb clearance is 0.82 m/)).toBeVisible()
    expect(fetch).not.toHaveBeenCalled()
    getSnapshot.mockClear()
    view.rerender(ask(1, 'How far is the kerb?'))
    expect(getSnapshot).not.toHaveBeenCalled()
  })

  it('sends a phone question to the live coach as text and reports the state at that moment', async () => {
    const { channel, getSnapshot, view } = browser()
    await press()
    await act(async () => {
      channel.readyState = 'open'
      channel.onopen!()
    })
    await release()
    channel.send.mockClear()
    const atQuestion = { ...snap, turnOffset: 0.4 }
    getSnapshot.mockReturnValue(atQuestion)
    view.rerender(
      <CoachPanel
        getSnapshot={getSnapshot}
        trigger="marker"
        language="en"
        voice
        remoteQuestion={{ seq: 3, text: 'Did I turn too early?' }}
      />
    )
    expect(screen.getByText('You (phone): Did I turn too early?')).toBeVisible()
    expect(channel.send.mock.calls.map(([e]) => JSON.parse(e))).toEqual(textQuestion('Did I turn too early?'))
    getSnapshot.mockReturnValue(snap)
    act(() =>
      channel.onmessage!({
        data: JSON.stringify({
          type: 'response.done',
          response: { output: [{ type: 'function_call', name: 'get_car_state', call_id: 'car' }] }
        })
      })
    )
    expect(JSON.parse(channel.send.mock.calls[3][0]).item.output).toBe(JSON.stringify(atQuestion))
  })
})

it('builds a typed user message and asks for a spoken reply', () => {
  expect(textQuestion('How far is the kerb?')).toEqual([
    { type: 'response.cancel' },
    {
      type: 'conversation.item.create',
      item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'How far is the kerb?' }] }
    },
    { type: 'response.create' }
  ])
})

import type { CarSnapshot } from './snapshot'

type EventContext = {
  send(event: object): void
  snapshot(): CarSnapshot | null
  onCaption(text: string, final: boolean): void
  onError(message: string): void
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function createEventHandler(ctx: EventContext): (event: unknown) => void {
  let buffer = ''
  return (event) => {
    if (!isRecord(event)) return
    switch (event.type) {
      case 'response.output_audio_transcript.delta':
        if (typeof event.delta === 'string') {
          buffer += event.delta
          ctx.onCaption(buffer, false)
        }
        break
      case 'response.output_audio_transcript.done':
        ctx.onCaption(typeof event.transcript === 'string' ? event.transcript : buffer, true)
        buffer = ''
        break
      case 'response.done': {
        if (!isRecord(event.response) || !Array.isArray(event.response.output)) return
        let sent = false
        for (const item of event.response.output) {
          if (
            !isRecord(item) ||
            item.type !== 'function_call' ||
            item.name !== 'get_car_state' ||
            typeof item.call_id !== 'string'
          )
            continue
          ctx.send({
            type: 'conversation.item.create',
            item: {
              type: 'function_call_output',
              call_id: item.call_id,
              output: JSON.stringify(ctx.snapshot() ?? { available: false })
            }
          })
          sent = true
        }
        if (sent) ctx.send({ type: 'response.create' })
        break
      }
      case 'error': {
        const error = isRecord(event.error) ? event.error : {}
        const message = typeof error.message === 'string' ? error.message : 'The live coach hit an error.'
        const code = typeof error.code === 'string' ? error.code : ''
        if (!/cancel/i.test(code) && !/cancel/i.test(message)) ctx.onError(message)
        break
      }
    }
  }
}

function waitForOpen(dc: RTCDataChannel): Promise<void> {
  if (dc.readyState === 'open') return Promise.resolve()
  if (dc.readyState !== 'connecting') return Promise.reject(new Error('The live coach connection closed.'))
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The live coach connection timed out.')), 8000)
    dc.onopen = () => {
      clearTimeout(timer)
      resolve()
    }
    dc.onerror = dc.onclose = () => {
      clearTimeout(timer)
      reject(new Error('The live coach connection failed.'))
    }
  })
}

/** Events that ask the live coach a typed question (from the phone) and request a spoken answer. */
export function textQuestion(text: string): object[] {
  return [
    { type: 'response.cancel' },
    {
      type: 'conversation.item.create',
      item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] }
    },
    { type: 'response.create' }
  ]
}

export type LiveCoach = { talkStart(): void; talkEnd(): void; ask(text: string): void; close(): void }
type ConnectOptions = Omit<EventContext, 'send'> & { secret: string; audio: HTMLAudioElement; signal?: AbortSignal }

export async function connectLiveCoach(opts: ConnectOptions): Promise<LiveCoach> {
  opts.signal?.throwIfAborted()
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  let pc: RTCPeerConnection | undefined
  let dc: RTCDataChannel | undefined
  let closed = false
  function close() {
    if (closed) return
    closed = true
    opts.signal?.removeEventListener('abort', close)
    for (const track of stream.getTracks()) track.stop()
    dc?.close()
    pc?.close()
    opts.audio.srcObject = null
  }
  function send(event: object) {
    if (dc?.readyState === 'open') dc.send(JSON.stringify(event))
  }

  try {
    opts.signal?.throwIfAborted()
    opts.signal?.addEventListener('abort', close, { once: true })
    const [track] = stream.getAudioTracks()
    track.enabled = false
    pc = new RTCPeerConnection()
    pc.ontrack = (event) => {
      if (!closed) opts.audio.srcObject = event.streams[0]
    }
    pc.addTrack(track, stream)
    dc = pc.createDataChannel('oai-events')
    const handle = createEventHandler({ ...opts, send })
    dc.onmessage = (event) => {
      if (closed) return
      let data: unknown
      try {
        data = JSON.parse(event.data)
      } catch {
        return
      }
      handle(data)
    }
    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)
    const response = await fetch('https://api.openai.com/v1/realtime/calls', {
      method: 'POST',
      body: offer.sdp,
      headers: { Authorization: 'Bearer ' + opts.secret, 'Content-Type': 'application/sdp' },
      signal: opts.signal
    })
    if (!response.ok) throw new Error(`Realtime connection failed: ${response.status}`)
    await pc.setRemoteDescription({ type: 'answer', sdp: await response.text() })
    await waitForOpen(dc)
    opts.signal?.throwIfAborted()
    dc.onerror = dc.onclose = () => {
      if (!closed) opts.onError('The live coach connection closed.')
    }
    return {
      talkStart() {
        track.enabled = true
        send({ type: 'input_audio_buffer.clear' })
        send({ type: 'response.cancel' })
      },
      talkEnd() {
        track.enabled = false
        send({ type: 'input_audio_buffer.commit' })
        send({ type: 'response.create' })
      },
      ask(text) {
        for (const event of textQuestion(text)) send(event)
      },
      close
    }
  } catch (error) {
    close()
    throw error
  }
}

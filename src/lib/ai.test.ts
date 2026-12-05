import { generateText } from 'ai'
import { afterEach, describe, expect, it, vi } from 'vitest'

const ORIGINAL_ENV = { ...process.env }

async function loadAi(overrides: Record<string, string | undefined>) {
  vi.resetModules()
  process.env = { ...ORIGINAL_ENV, ...overrides }
  return import('./ai')
}

afterEach(() => {
  process.env = { ...ORIGINAL_ENV }
})

const NO_KEYS = {
  OPENAI_API_KEY: undefined,
  GOOGLE_GENERATIVE_AI_API_KEY: undefined,
  AI_PROVIDER: undefined,
  AI_MODEL: undefined,
  AI_REALTIME_MODEL: undefined
}

describe('aiProvider', () => {
  it('falls back to the fake model when no key is set', async () => {
    const ai = await loadAi(NO_KEYS)
    expect(ai.aiProvider()).toBe('fake')
  })

  it('prefers OpenAI when both keys are set', async () => {
    const ai = await loadAi({ ...NO_KEYS, OPENAI_API_KEY: 'sk-test', GOOGLE_GENERATIVE_AI_API_KEY: 'g-test' })
    expect(ai.aiProvider()).toBe('openai')
    expect(ai.aiModelId()).toBe('gpt-6-astra')
  })

  it('lets AI_PROVIDER and AI_MODEL override the defaults', async () => {
    const ai = await loadAi({ ...NO_KEYS, OPENAI_API_KEY: 'sk-test', AI_PROVIDER: 'google', AI_MODEL: 'gemini-x' })
    expect(ai.aiProvider()).toBe('google')
    expect(ai.aiModelId()).toBe('gemini-x')
  })
})

describe('fakeModel', () => {
  it('answers with the scripted reply', async () => {
    const ai = await loadAi(NO_KEYS)
    const { text } = await generateText({ model: ai.fakeModel('scripted demo answer'), prompt: 'hi' })
    expect(text).toBe('scripted demo answer')
  })
})

describe('createRealtimeSecret', () => {
  it.each([
    NO_KEYS,
    { ...NO_KEYS, AI_PROVIDER: 'openai' },
    { ...NO_KEYS, AI_PROVIDER: 'google', OPENAI_API_KEY: 'sk-test' }
  ])('skips the network without a configured OpenAI provider', async (env) => {
    const ai = await loadAi(env)
    const fetch = vi.fn()
    expect(await ai.createRealtimeSecret({ trigger: 'marker' }, fetch)).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('mints a secret for a manual-turn session with the measured state tool', async () => {
    const ai = await loadAi({ ...NO_KEYS, OPENAI_API_KEY: 'sk-test' })
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(Response.json({ value: 'test-token', expires_at: 99 }))
    const result = await ai.createRealtimeSecret({ trigger: 'marker', note: 'lupa' }, fetch)
    expect(result).toEqual({ value: 'test-token', expiresAt: 99, model: 'gpt-realtime-2.1' })
    const [[url, init]] = fetch.mock.calls
    expect(url).toBe('https://api.openai.com/v1/realtime/client_secrets')
    expect(init).toMatchObject({
      method: 'POST',
      headers: { Authorization: 'Bearer sk-test', 'Content-Type': 'application/json' }
    })
    expect(JSON.parse(String(init?.body))).toMatchObject({
      session: {
        model: 'gpt-realtime-2.1',
        instructions: expect.stringContaining('lupa'),
        audio: { input: { turn_detection: null } },
        tools: [{ type: 'function', name: 'get_car_state' }]
      }
    })
  })

  it('uses the configured model and handles an omitted expiry', async () => {
    const ai = await loadAi({ ...NO_KEYS, OPENAI_API_KEY: 'sk-test', AI_REALTIME_MODEL: 'voice-model' })
    const fetch = vi.fn().mockResolvedValue(Response.json({ value: 'test-token' }))
    expect(await ai.createRealtimeSecret({ trigger: 'traffic' }, fetch)).toEqual({
      value: 'test-token',
      expiresAt: null,
      model: 'voice-model'
    })
  })

  it('reports the upstream status without exposing the response body', async () => {
    const ai = await loadAi({ ...NO_KEYS, OPENAI_API_KEY: 'sk-test' })
    const fetch = vi.fn().mockResolvedValue(new Response('private error', { status: 401 }))
    await expect(ai.createRealtimeSecret({ trigger: 'traffic' }, fetch)).rejects.toThrow(
      /^Realtime secret failed: 401$/
    )
  })

  it('rejects a successful response with no usable token', async () => {
    const ai = await loadAi({ ...NO_KEYS, OPENAI_API_KEY: 'sk-test' })
    const fetch = vi.fn().mockResolvedValue(Response.json({ expires_at: 99 }))
    await expect(ai.createRealtimeSecret({ trigger: 'traffic' }, fetch)).rejects.toThrow('Realtime secret missing')
  })
})

import { google } from '@ai-sdk/google'
import { openai } from '@ai-sdk/openai'
import { type LanguageModel, simulateReadableStream } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { realtimeSession } from '@/lib/coach/live-config'
import { env } from '@/lib/env'
import type { Trigger } from '@/lib/street/simulation'

export type AiProvider = 'openai' | 'google' | 'fake'

/**
 * Which provider answers. `AI_PROVIDER` wins when set; otherwise the first key
 * found picks it (OpenAI, then Gemini). No key at all means the fake model, so
 * every AI feature runs and demos offline. Fakes first, real model later.
 */
export function aiProvider(): AiProvider {
  if (env.AI_PROVIDER) return env.AI_PROVIDER
  if (env.OPENAI_API_KEY) return 'openai'
  if (env.GOOGLE_GENERATIVE_AI_API_KEY) return 'google'
  return 'fake'
}

/** The model id shown in the UI and logs. */
export function aiModelId(provider: AiProvider = aiProvider()): string {
  if (provider === 'fake') return 'fake'
  if (env.AI_MODEL) return env.AI_MODEL
  return provider === 'openai' ? 'gpt-6-astra' : 'gemini-3.5-flash-lite'
}

export function realtimeModelId(): string {
  return env.AI_REALTIME_MODEL || 'gpt-realtime-2.1'
}

export async function createRealtimeSecret(
  input: { trigger: Trigger; note?: string },
  fetchImpl: typeof fetch = fetch
): Promise<{ value: string; expiresAt: number | null; model: string } | null> {
  if (aiProvider() !== 'openai' || !env.OPENAI_API_KEY) return null
  const model = realtimeModelId()
  const response = await fetchImpl('https://api.openai.com/v1/realtime/client_secrets', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ session: realtimeSession({ model, ...input }) })
  })
  if (!response.ok) throw new Error(`Realtime secret failed: ${response.status}`)
  const { value, expires_at } = await response.json()
  if (typeof value !== 'string' || !value) throw new Error('Realtime secret missing')
  return { value, expiresAt: typeof expires_at === 'number' ? expires_at : null, model }
}

/** The one place a language model is created. Import this, never a provider. */
export function getModel(provider: AiProvider = aiProvider()): LanguageModel {
  const id = aiModelId(provider)
  if (provider === 'openai') return openai(id)
  if (provider === 'google') return google(id)
  return fakeModel()
}

/** Streams a fixed reply word by word. Swap the text to script a demo. */
export function fakeModel(reply = FAKE_REPLY): MockLanguageModelV4 {
  const words = reply.split(/(?<= )/)
  const usage = {
    inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined },
    outputTokens: { total: words.length, text: words.length, reasoning: undefined }
  }
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: 'text', text: reply }],
      finishReason: { unified: 'stop', raw: undefined },
      usage,
      warnings: []
    }),
    doStream: async () => ({
      stream: simulateReadableStream({
        initialDelayInMs: 100,
        chunkDelayInMs: 25,
        chunks: [
          { type: 'text-start', id: 't' },
          ...words.map((delta) => ({ type: 'text-delta' as const, id: 't', delta })),
          { type: 'text-end', id: 't' },
          { type: 'finish', finishReason: { unified: 'stop', raw: undefined }, logprobs: undefined, usage }
        ]
      })
    })
  })
}

const FAKE_REPLY =
  'This is the fake model. Set OPENAI_API_KEY in .env and restart the dev server to get real answers. ' +
  'Everything else (streaming, the UI, tests) already works.'

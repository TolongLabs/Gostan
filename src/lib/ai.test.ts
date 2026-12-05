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
  AI_MODEL: undefined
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

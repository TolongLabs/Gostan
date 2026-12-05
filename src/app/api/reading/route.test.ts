import { expect, it, vi } from 'vitest'
import { library, validatedReading } from '@/lib/street/reading'
import { POST } from './route'
const request = (note: string) =>
  new Request('http://localhost/api/reading', { method: 'POST', body: JSON.stringify({ note }) })
it.each(library)('returns a labelled and source-quoted reading for "$note"', async ({ note, reading }) => {
  const result = await (await POST(request(note))).json()
  expect(result.source).toBe('Saved example')
  expect(validatedReading(note, result.reading)).toEqual(reading)
})
it('declines to invent an offline reading for an edited example', async () => {
  expect((await POST(request(library[0].note + ' Actually it is the opposite.'))).status).toBe(503)
})
it('rejects empty notes and model quotes missing from the source', async () => {
  expect((await POST(request(' '))).status).toBe(400)
  expect(() => validatedReading('At the kerb', { trigger: 'marker', cause: 'in the basement', fine: '' })).toThrow()
})

it.each([
  {
    note: 'I manage on empty streets. A waiting van makes me turn early.',
    reading: { trigger: 'traffic', fine: 'I manage on empty streets', cause: 'A waiting van' }
  },
  {
    note: 'Kereta belakang tak ganggu. Saya lupa masa nak pusing.',
    reading: { trigger: 'marker', fine: 'Kereta belakang tak ganggu', cause: 'Saya lupa masa nak pusing' }
  },
  {
    note: 'Turn sendiri okay lah. Ada lori tunggu then I panic.',
    reading: { trigger: 'traffic', fine: 'Turn sendiri okay lah', cause: 'Ada lori tunggu then I panic' }
  }
])('validates a scripted model response and refuses a fabricated quote for "$note"', async ({ note, reading }) => {
  const provider = await import('@/lib/ai')
  const mode = vi.spyOn(provider, 'aiProvider').mockReturnValue('openai')
  const model = vi.spyOn(provider, 'getModel').mockReturnValue(provider.fakeModel(JSON.stringify(reading)))
  try {
    const res = await POST(request(note))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ source: 'Live reading', reading })
    model.mockReturnValue(provider.fakeModel(JSON.stringify({ ...reading, cause: 'someone honked' })))
    expect((await POST(request(note))).status).toBe(503)
  } finally {
    mode.mockRestore()
    model.mockRestore()
  }
})

it('asks the model for low reasoning effort and logs a failure without the note', async () => {
  const provider = await import('@/lib/ai')
  const note = 'Once a lorry pulls up behind me I panic and cut the wheel too early.'
  const fake = provider.fakeModel(JSON.stringify({ trigger: 'traffic', fine: '', cause: 'a bus honks' }))
  const mode = vi.spyOn(provider, 'aiProvider').mockReturnValue('openai')
  const model = vi.spyOn(provider, 'getModel').mockReturnValue(fake)
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    expect((await POST(request(note))).status).toBe(503)
    expect(fake.doGenerateCalls.at(-1)?.providerOptions?.openai).toEqual({ reasoningEffort: 'low' })
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/^reading failed: invalid after \d+ ms$/))
    expect(String(warn.mock.calls)).not.toContain('lorry')
  } finally {
    mode.mockRestore()
    model.mockRestore()
    warn.mockRestore()
  }
})

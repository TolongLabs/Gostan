import { expect, it, vi } from 'vitest'
import { checkComposition, compositions } from '@/lib/street/compose'
import { POST } from './route'

const request = (note: unknown) =>
  new Request('http://localhost/api/compose', { method: 'POST', body: JSON.stringify({ note }) })

it.each(compositions)('checks the saved example for "$note"', async ({ note, composition }) => {
  const checked = checkComposition(note, composition)
  const res = await POST(request(note))
  expect(res.status).toBe(checked.ok ? 200 : 422)
  const body = await res.json()
  expect(body.source).toBe('Saved example')
  if (checked.ok) expect(body.drill).toEqual(checked.drill)
  else {
    expect(body.refusal).toBe(checked.refusal)
    expect(body.refusal).toMatch(/\S/)
  }
})

it('trims the first example and preserves its people and waiting car quotes', async () => {
  const { note } = compositions[0]
  const res = await POST(request('  ' + note + '  '))
  expect(res.status).toBe(200)
  const { drill } = await res.json()
  expect(drill.people.count).toBe(2)
  expect(drill.waitingCar.lengths).toBe(1)
  expect(note).toContain(drill.people.quote)
  expect(note).toContain(drill.waitingCar.quote)
})

it('returns the offline error for an edited example', async () => {
  const res = await POST(request(compositions[0].note + ' The waiting car is fine now.'))
  expect(res.status).toBe(503)
  expect(await res.json()).toEqual({ error: 'The AI drill builder is offline right now. Drive the saved drill below.' })
})

it.each([' ', 12, 'x'.repeat(1201)])('rejects invalid input (case %#)', async (note) => {
  const res = await POST(request(note))
  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'Enter a note of up to 1,200 characters.' })
})

const note = 'Kalau lori tunggu dekat belakang I rush, and bila budak lintas belakang I panic.'
const composition = {
  course: 'parallel',
  vehicle: 'myvi',
  waitingCar: { lengths: 1, quote: 'lori tunggu dekat belakang' },
  turnCue: null,
  people: { count: 1, quote: 'budak lintas belakang' },
  unsupported: null
}

async function scriptedPost(reply: string) {
  const provider = await import('@/lib/ai')
  const mode = vi.spyOn(provider, 'aiProvider').mockReturnValue('openai')
  const model = vi.spyOn(provider, 'getModel').mockReturnValue(provider.fakeModel(reply))
  try {
    return await POST(request(note))
  } finally {
    mode.mockRestore()
    model.mockRestore()
  }
}

it('composes both quoted blocks from a fresh Manglish note', async () => {
  const res = await scriptedPost(JSON.stringify(composition))
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ drill: composition, source: 'Composed by AI' })
})

it.each([
  { change: { waitingCar: { ...composition.waitingCar, lengths: 5 } }, reason: '1 to 3' },
  { change: { people: { ...composition.people, count: 4 } }, reason: '1 or 2' },
  { change: { turnCue: { cue: 'flashing', quote: 'I rush' } }, reason: 'turn cue' },
  { change: { people: { count: 1, quote: 'people on the kerb' } }, reason: 'not in your note' },
  { change: { course: 'basement' }, reason: 'course' }
])('explains a scripted refusal mentioning "$reason"', async ({ change, reason }) => {
  const res = await scriptedPost(JSON.stringify({ ...composition, ...change }))
  expect(res.status).toBe(422)
  expect(await res.json()).toEqual({ refusal: expect.stringContaining(reason), source: 'Composed by AI' })
})

it('returns the retry message when the model produces invalid JSON', async () => {
  const res = await scriptedPost('not json')
  expect(res.status).toBe(503)
  expect(await res.json()).toEqual({
    error: 'The AI could not build your drill in time. Drive the saved drill below or try again.'
  })
})

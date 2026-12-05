import { expect, it, vi } from 'vitest'
import { checkComposition, compositions, fixedStages } from '@/lib/street/compose'
import { POST } from './route'

const request = (note: unknown) =>
  new Request('http://localhost/api/compose', { method: 'POST', body: JSON.stringify({ note }) })

it.each(compositions)('checks the saved example for "$note"', async ({ note, composition }) => {
  const checked = checkComposition(note, composition)
  const res = await POST(request(note))
  expect(res.status).toBe(checked.ok ? 200 : 422)
  const body = await res.json()
  expect(body.source).toBe('Saved example')
  if (checked.ok) {
    expect(body.composition).toEqual(composition)
    expect(body.drill).toEqual(checked.drill)
    expect(body.drill.stagesNote).toBe('')
  } else {
    expect(body.refusal).toBe(checked.refusal)
    expect(body.refusal).toMatch(/\S/)
  }
})

it('trims the first example and keeps its quotes, titles and rising walker counts', async () => {
  const { note, composition } = compositions[0]
  const res = await POST(request('  ' + note + '  '))
  expect(res.status).toBe(200)
  const { drill } = await res.json()
  expect(note).toContain(drill.people.quote)
  expect(note).toContain(drill.waitingCar.quote)
  expect(drill.stages).toHaveLength(3)
  composition.stages.forEach(({ title }, i) => {
    expect(drill.stages[i].title).toBe(title)
    expect(drill.stages[i].walkers).toHaveLength(i + 1)
  })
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
const walker = (startSeconds: number, speed: number) => ({ startSeconds, speed })
const composition = {
  course: 'parallel',
  vehicle: 'myvi',
  waitingCar: { quote: 'lori tunggu dekat belakang' },
  turnCue: null,
  people: { quote: 'budak lintas belakang' },
  unsupported: null,
  stages: [
    {
      title: 'Lori jauh',
      text: 'One budak crosses behind you while the lori waits three lengths back.',
      people: [walker(0.51, 1.3)],
      waitingCarLengths: 3,
      cue: 'auto'
    },
    {
      title: 'Dua budak lintas',
      text: 'Two budak cross behind you while the lori waits two lengths back.',
      people: [walker(0.5, 1.3), walker(1.5, 1.2)],
      waitingCarLengths: 2,
      cue: 'auto'
    },
    {
      title: 'Lori dekat',
      text: 'Three budak cross together while the lori waits one length behind you.',
      people: [walker(0.5, 1.2), walker(1.1, 1.05), walker(1.7, 0.9)],
      waitingCarLengths: 1,
      cue: 'auto'
    }
  ]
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

it('plays the AI stages and rounds walker start times to ticks for a fresh Manglish note', async () => {
  const res = await scriptedPost(JSON.stringify(composition))
  expect(res.status).toBe(200)
  const body = await res.json()
  expect(body.source).toBe('Composed by AI')
  expect(body.composition).toEqual(composition)
  expect(body.drill.stagesNote).toBe('')
  expect(body.drill.stages).toEqual(
    composition.stages.map(({ title, text, waitingCarLengths, cue, people }) => ({
      title,
      text,
      lengths: waitingCarLengths,
      cue,
      walkers: people.map(({ startSeconds, speed }) => ({ startTick: Math.round(startSeconds * 60), speed }))
    }))
  )
})

const [easy, medium, hard] = composition.stages
const changeLastStage = (change: Partial<typeof hard>) => [easy, medium, { ...hard, ...change }]

it.each([
  { stages: [easy, medium, easy], reason: 'did not get harder' },
  { stages: changeLastStage({ people: [walker(0.5, 3)] }), reason: 'walking speed' },
  { stages: changeLastStage({ people: [...hard.people, walker(2, 1)] }), reason: 'up to 3' },
  { stages: changeLastStage({ waitingCarLengths: 5 }), reason: '1 to 3' },
  { stages: changeLastStage({ people: [walker(10, 1)] }), reason: 'first 6 seconds' },
  { stages: changeLastStage({ cue: 'flashing' }), reason: 'turn cue' },
  { stages: changeLastStage({ title: 'Pass your JPJ test' }), reason: 'licence or test' },
  { stages: changeLastStage({ cue: 'off' }), reason: 'did not mention' },
  { stages: [easy, medium], reason: 'three stages' }
])('uses fixed stages and explains "$reason"', async ({ stages, reason }) => {
  const raw = { ...composition, stages }
  const res = await scriptedPost(JSON.stringify(raw))
  expect(res.status).toBe(200)
  const body = await res.json()
  expect(body.source).toBe('Composed by AI')
  expect(body.composition).toEqual(raw)
  expect(body.drill.stagesNote).toContain(reason)
  expect(body.drill.stagesNote).toMatch(/so these stages follow fixed rules built from your words instead\.$/)
  expect(body.drill.stages).toEqual(fixedStages({ people: true, waitingCar: true, turnCue: false }))
})

it.each([
  { change: { people: { quote: 'people on the kerb' } }, reason: 'not in your note' },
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

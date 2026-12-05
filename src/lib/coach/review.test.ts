import { describe, expect, it } from 'vitest'
import { begin, replay } from '../street/replay'
import { checkReview, LINE_CAP, offlineReview, summarise, type AttemptSummary } from './review'

const base: AttemptSummary = {
  outcome: 'contact',
  touches: 1,
  contacts: ['kerb'],
  turnOffset: 0.18,
  clearance: 0,
  angle: 12,
  walkers: false,
  waited: null,
  cue: 'off',
  step: 1
}

describe('summarise', () => {
  it('reads a clean reference park as clean with a matched turn', () => {
    const reference = replay('traffic', 0)
    const s = summarise(reference, reference, 'traffic', 0)
    expect(s).toMatchObject({ outcome: 'clean', touches: 0, contacts: [], turnOffset: 0, step: 1, cue: 'off' })
    expect(s.clearance).not.toBeNull()
    expect(s.angle).toBeLessThanOrEqual(10)
  })

  it('reads a kerb touch as contact, with the turn sign meaning later', () => {
    const reference = replay('traffic', 0)
    const actual = { ...reference, touches: 1, contacts: ['kerb'], complete: false, turnX: reference.turnX! - 0.4 }
    const s = summarise(actual, reference, 'traffic', 0)
    expect(s.outcome).toBe('contact')
    expect(s.contacts).toEqual(['kerb'])
    expect(s.turnOffset).toBe(0.4)
  })

  it('reads an attempt without a turn as unfinished and records people crossing', () => {
    const s = summarise(begin(), replay('pedestrian', 1), 'pedestrian', 1)
    expect(s).toMatchObject({ outcome: 'unfinished', turnOffset: null, walkers: true, cue: 'auto', step: 2 })
  })

  it('says the clean reference waited for the people to cross', () => {
    const reference = replay('pedestrian', 0)
    expect(summarise(reference, reference, 'pedestrian', 0).waited).toBe(true)
  })
})

describe('checkReview', () => {
  const ok = { well: 'You kept it slow.', wrong: 'The turn was 0.18 m later.', next: 'Start about 0.18 m earlier.' }
  it('accepts lines that only use measured numbers', () => {
    expect(checkReview(ok, base)).toBeNull()
  })
  it('rejects a number that was not measured', () => {
    expect(checkReview({ ...ok, wrong: 'The turn was 0.5 m later.' }, base)).toMatch(/unmeasured number 0.5/)
    expect(checkReview({ ...ok, next: 'Try 3 more times.' }, base)).toMatch(/unmeasured/)
  })
  it('rejects test or road-readiness claims', () => {
    expect(checkReview({ ...ok, well: 'You will pass the JPJ test.' }, base)).toMatch(/claim/)
    expect(checkReview({ ...ok, well: 'Awak sudah sedia lulus.' }, base)).toMatch(/claim/)
    expect(checkReview({ ...ok, next: "You're road ready." }, base)).toMatch(/claim/)
  })
  it('caps each line and rejects empty lines', () => {
    expect(checkReview({ ...ok, next: 'a'.repeat(LINE_CAP + 1) }, base)).toMatch(/too long/)
    expect(checkReview({ ...ok, well: ' ' }, base)).toMatch(/empty/)
  })
})

describe('offlineReview', () => {
  const cases: AttemptSummary[] = [
    base,
    { ...base, outcome: 'clean', touches: 0, contacts: [], turnOffset: 0, angle: 2, step: 3 },
    { ...base, outcome: 'unfinished', touches: 0, contacts: [], turnOffset: null, clearance: null, angle: 40 },
    { ...base, contacts: ['pedestrian'], touches: 0, walkers: true, waited: false, cue: 'auto', step: 2 },
    { ...base, outcome: 'clean', touches: 0, contacts: [], turnOffset: -0.31, walkers: true, waited: true }
  ]
  it.each(cases.flatMap((s) => (['en', 'ms'] as const).map((language) => ({ s, language }))))(
    'passes its own checks ($language, $s.outcome)',
    ({ s, language }) => {
      expect(checkReview(offlineReview(s, language), s)).toBeNull()
    }
  )
  it('names the kerb touch and the turn fix in English and Malay', () => {
    expect(offlineReview(base, 'en')).toEqual({
      well: 'You drove step 1 through. The replay shows each move.',
      wrong: 'The rear wheel touched the kerb 1 time.',
      next: 'On the retry, start the turn about 0.18 m earlier.'
    })
    expect(offlineReview(base, 'ms').wrong).toBe('Tayar belakang tersentuh bebendul 1 kali.')
  })
  it('tells the learner to wait when a person was touched', () => {
    expect(offlineReview(cases[3], 'en').next).toBe('Wait until everyone has crossed, then reverse.')
  })
})

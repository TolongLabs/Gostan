import { describe, expect, it } from 'vitest'
import { blocks, checkComposition, compositions, mix, quotes, savedDrill, stepText, type Composition } from './compose'
import { condition, type Mix } from './simulation'
import { replay } from './replay'

const [demo] = compositions
const built = (note: string, raw: unknown) => {
  const checked = checkComposition(note, raw)
  if (!checked.ok) throw Error(checked.refusal)
  return checked.drill
}
const refusal = (note: string, raw: unknown) => {
  const checked = checkComposition(note, raw)
  if (checked.ok) throw Error('Expected a refusal')
  return checked.refusal
}

describe('composing a drill from building blocks', () => {
  it('builds both worries from one note, each next to its exact words', () => {
    const drill = built(demo.note, demo.composition)
    expect(drill.people).toEqual({ count: 2, quote: 'people walk behind my car while I reverse' })
    expect(drill.waitingCar).toEqual({ lengths: 1, quote: 'a car waits close behind me' })
    for (const q of quotes(drill)) expect(demo.note).toContain(q)
    expect(blocks(drill).map((b) => b.name)).toEqual(['People walking behind the car', 'A car waiting behind you'])
    expect(mix(drill)).toEqual({ lengths: 1, cue: 'auto', people: 2 })
  })

  it.each(compositions)('keeps every quote of the human-authored drill for "$note"', ({ note, composition }) => {
    const checked = checkComposition(note, composition)
    if (checked.ok) for (const q of quotes(checked.drill)) expect(note).toContain(q)
    else expect(composition.waitingCar ?? composition.people ?? composition.turnCue).toBeNull()
  })

  it('eases each step from easy up to the composed hardest values', () => {
    const rules = [0, 1, 2].map((step) => condition(mix(built(demo.note, demo.composition)), step))
    expect(rules.map((r) => r.lengths)).toEqual([3, 2, 1])
    expect(rules.map((r) => r.walkers.length)).toEqual([1, 2, 2])
    expect(rules.map((r) => r.cue)).toEqual(['auto', 'auto', 'auto'])
    expect(stepText(rules[2])).toBe(
      'Two people walk behind the car. The second starts later and walks slower. A car waits 1 car length behind you. Its driver sounds the horn. The coach tells you when to turn.'
    )
    const saved = [0, 1, 2].map((step) => condition(mix(built(savedDrill.note, savedDrill.composition)), step))
    expect(saved.map((r) => [r.lengths, r.cue, r.walkers.length])).toEqual([
      [3, 'auto', 0],
      [2, 'request', 0],
      [2, 'off', 0]
    ])
  })

  it('refuses out-of-range and unsupported values with a plain reason', () => {
    const note = demo.note
    const base = demo.composition
    const change = (patch: Partial<Composition>) => ({ ...base, ...patch })
    const quoteCar = 'a car waits close behind me'
    expect(refusal(note, change({ waitingCar: { lengths: 5, quote: quoteCar } }))).toContain('1 to 3 car lengths')
    expect(refusal(note, change({ waitingCar: { lengths: 1.5, quote: quoteCar } }))).toContain('1 to 3 car lengths')
    expect(refusal(note, change({ people: { count: 4, quote: 'people walk behind my car' } }))).toContain('1 or 2')
    expect(refusal(note, change({ turnCue: { cue: 'flashing', quote: 'I panic' } }))).toContain('turn cue')
    expect(refusal(note, change({ course: 'basement' }))).toContain('course')
    expect(refusal(note, change({ vehicle: 'lorry' }))).toContain('car')
    expect(refusal(note, change({ people: { count: 2, quote: 'children run behind' } }))).toContain('not in your note')
    expect(refusal(note, { blocks: 'everything' })).toContain('nothing was built')
    expect(refusal(note, change({ people: { count: 2, quote: 'a' } }))).toContain('not in your note')
    expect(refusal(note, change({ people: { count: 2, quote: 'eople wal' } }))).toContain('not in your note')
    const easy = { ...base, people: null, waitingCar: { lengths: 3, quote: quoteCar } }
    expect(refusal(note, easy)).toContain('anything harder than the easy start')
    expect(refusal('I struggle with basement pillars at night.', compositions.at(-1)!.composition)).toBe(
      '“basement pillars at night” is not something these drills can show yet. Drills can add a car waiting behind you, take away the turn cue, or have people walk behind the car.'
    )
    expect(() => condition({ lengths: 7, cue: 'off', people: 0 }, 0)).toThrow('Invalid drill')
    expect(() => condition({ lengths: 1, cue: 'off', people: 3 } as Mix, 0)).toThrow('Invalid drill')
  })
})

describe('replays of composed drills', () => {
  const drills = compositions.flatMap(({ note, composition }) => {
    const checked = checkComposition(note, composition)
    return checked.ok ? [checked.drill] : []
  })
  it.each(drills)('repeat exactly and park cleanly on every step and setup for %#', (drill) => {
    for (const course of ['parallel', 'reverse-bay'] as const)
      for (const vehicle of ['myvi', 'sedan', 'mpv'] as const)
        for (const step of [0, 1, 2]) {
          const first = replay(mix(drill), step, false, course, vehicle)
          expect(replay(mix(drill), step, false, course, vehicle)).toEqual(first)
          expect(first, `${course} ${vehicle} step ${step}`).toMatchObject({ complete: true, contacts: [], touches: 0 })
          expect(replay(mix(drill), step, true, course, vehicle)).toEqual(
            replay(mix(drill), step, true, course, vehicle)
          )
        }
  })
})

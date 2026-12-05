import { describe, expect, it } from 'vitest'
import {
  blocks,
  checkComposition,
  compositions,
  difficulty,
  fixedStages,
  minRise,
  mix,
  quotes,
  rises,
  savedDrill,
  summary,
  type Composition
} from './compose'
import { condition, stageBounds, validStage, type Stage, type Walker } from './simulation'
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
const scores = (stages: Stage[]) => stages.map(difficulty)
const risesBy = (stages: Stage[]) => scores(stages).every((s, i, all) => i === 0 || s >= all[i - 1] + minRise)

describe('AI-written drill stages', () => {
  it('builds both worries from one note, each next to its exact words, with the AI stages', () => {
    const drill = built(demo.note, demo.composition)
    expect(drill.stagesNote).toBe('')
    for (const q of quotes(drill)) expect(demo.note).toContain(q)
    expect(drill.stages.map((s) => s.title)).toEqual(demo.composition.stages.map((s) => s.title))
    expect(drill.stages.map((s) => s.walkers.length)).toEqual([1, 2, 3])
    expect(drill.stages.map((s) => s.lengths)).toEqual([3, 2, 1])
    expect(drill.stages[1].walkers[1]).toEqual({ startTick: 90, speed: 1.2 })
    expect(blocks(drill).map((b) => b.amount)).toEqual(['Up to 3 people', 'As close as 1 car length'])
    expect(summary(drill.stages[1])).toBe('2 people crossing together · Waiting car · 2 lengths · Automatic turn cue')
    expect(mix(drill).names).toEqual(drill.stages.map((s) => s.title))
  })

  it.each(compositions.filter((f) => f.composition.stages.length))(
    'plays the saved example stages, rising in difficulty, for "$note"',
    ({ note, composition }) => {
      const drill = built(note, composition)
      expect(drill.stagesNote).toBe('')
      expect(risesBy(drill.stages)).toBe(true)
      for (const q of quotes(drill)) expect(note).toContain(q)
    }
  )

  it('makes the one-worry people drill climb too', () => {
    const steps = [0, 1, 2].map((step) => condition('pedestrian', step))
    expect(steps.map((s) => s.walkers.length)).toEqual([1, 2, 3])
    expect(rises(steps)).toBe(true)
    for (const t of ['traffic', 'marker'] as const)
      expect(rises([0, 1, 2].map((step) => condition(t, step)))).toBe(true)
  })

  it('falls back to fixed rising stages, with one plain sentence, when the AI stages break a rule', () => {
    const named = { people: true, waitingCar: true, turnCue: false }
    const base = demo.composition
    const [one, two, three] = base.stages
    const swap = (patch: Partial<Composition>) => built(demo.note, { ...base, ...patch })
    const cases: [Partial<Composition>, string][] = [
      [{ stages: [one, three, two] }, 'did not get harder each time'],
      [{ stages: [one, two, { ...three, people: [{ startSeconds: 1, speed: 3 }] }] }, 'walking speed'],
      [{ stages: [one, two, { ...three, people: Array(4).fill({ startSeconds: 1, speed: 1 }) }] }, 'up to 3'],
      [{ stages: [one, two, { ...three, waitingCarLengths: 5 }] }, '1 to 3'],
      [{ stages: [one, two, { ...three, people: [{ startSeconds: 10, speed: 1 }] }] }, 'first 6 seconds'],
      [{ stages: [one, two, { ...three, cue: 'flashing' }] }, 'turn cue setting'],
      [{ stages: [one, two, { ...three, title: 'Pass your JPJ test' }] }, 'licence or test'],
      [{ stages: [one, two, { ...three, text: 'x'.repeat(141) }] }, 'too long'],
      [{ stages: [one, two, { ...three, cue: 'off' }] }, 'did not mention'],
      [{ stages: [one, two] }, 'three stages']
    ]
    for (const [patch, reason] of cases) {
      const drill = swap(patch)
      expect(drill.stagesNote, reason).toContain(reason)
      expect(drill.stagesNote).toMatch(/so these stages follow fixed rules built from your words instead\.$/)
      expect(drill.stages).toEqual(fixedStages(named))
    }
  })

  it('keeps every fixed fallback strictly rising for any set of named worries', () => {
    for (const people of [true, false])
      for (const waitingCar of [true, false])
        for (const turnCue of [true, false]) {
          if (!people && !waitingCar && !turnCue) continue
          const stages = fixedStages({ people, waitingCar, turnCue })
          expect(risesBy(stages), JSON.stringify({ people, waitingCar, turnCue })).toBe(true)
          expect(stages.every(validStage)).toBe(true)
        }
    expect(savedDrill.composition.stages).toHaveLength(3)
  })

  it('still refuses quotes and courses outright, in plain words', () => {
    const note = demo.note
    const change = (patch: Partial<Composition>) => ({ ...demo.composition, ...patch })
    expect(refusal(note, change({ people: { quote: 'children run behind' } }))).toContain('not in your note')
    expect(refusal(note, change({ people: { quote: 'a' } }))).toContain('not in your note')
    expect(refusal(note, change({ people: { quote: 'eople wal' } }))).toContain('not in your note')
    expect(refusal(note, change({ course: 'basement' }))).toContain('course')
    expect(refusal(note, change({ vehicle: 'lorry' }))).toContain('car')
    expect(refusal(note, { blocks: 'everything' })).toContain('nothing was built')
    expect(refusal('I struggle with basement pillars at night.', compositions.at(-1)!.composition)).toContain(
      '“basement pillars at night” is not something these drills can show yet.'
    )
    expect(() => condition({ stages: [] }, 0)).toThrow('Invalid drill')
  })
})

describe('replays of generated stages', () => {
  // A seeded sweep of valid stages: any count of people up to 3, any start and speed in bounds.
  let seed = 20261205
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  const sweep: Stage[] = Array.from({ length: 24 }, () => ({
    lengths: 1 + Math.floor(random() * 3),
    cue: (['auto', 'request', 'off'] as const)[Math.floor(random() * 3)],
    walkers: Array.from({ length: Math.floor(random() * (stageBounds.people + 1)) }, (): Walker => ({
      startTick: Math.round(random() * stageBounds.lastTick),
      speed: +(stageBounds.slowest + random() * (stageBounds.fastest - stageBounds.slowest)).toFixed(2)
    }))
  }))
  sweep.push(
    { lengths: 1, cue: 'off', walkers: Array(3).fill({ startTick: stageBounds.lastTick, speed: stageBounds.slowest }) },
    { lengths: 1, cue: 'off', walkers: Array(3).fill({ startTick: 0, speed: stageBounds.fastest }) }
  )
  it.each(['parallel', 'reverse-bay', 'training-range'] as const)(
    'park cleanly and repeat exactly on %s for every car',
    (course) => {
      for (const vehicle of ['myvi', 'sedan', 'mpv'] as const)
        for (const stage of sweep) {
          const drill = { stages: [stage, stage, stage] }
          const first = replay(drill, 2, false, course, vehicle)
          expect(first, `${vehicle} ${JSON.stringify(stage)}`).toMatchObject({
            complete: true,
            contacts: [],
            touches: 0
          })
          expect(replay(drill, 2, false, course, vehicle)).toEqual(first)
        }
    }
  )
})

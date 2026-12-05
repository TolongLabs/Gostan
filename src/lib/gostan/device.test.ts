import { describe, expect, it } from 'vitest'
import { customPracticeQuery, isCustomPractice, journalDrill, parseCustomPractice } from '@/lib/street/journal-drill'
import type { Mix } from '@/lib/street/simulation'

const drill: Mix = {
  stages: [
    { lengths: 3, cue: 'auto', walkers: [] },
    { lengths: 2, cue: 'request', walkers: [{ startTick: 30, speed: 1.3 }] },
    { lengths: 1, cue: 'off', walkers: [{ startTick: 15, speed: 1.1 }] }
  ]
}

describe('anonymous journal drill settings', () => {
  it('copies only simulator settings, including the order and exact timing of walkers', () => {
    const rich = {
      ...drill,
      note: 'private note',
      names: ['private title'],
      stages: drill.stages.map((stage) => ({
        ...stage,
        title: 'private title',
        text: 'private quote',
        walkers: stage.walkers.map((walker) => ({ ...walker, position: [1, 2], quote: 'private text' }))
      }))
    }
    const canonical = journalDrill(rich)!
    expect(canonical).toEqual(drill)
    const query = customPracticeQuery(rich, 'pedestrian', 1, 'reverse-bay', 'mpv')
    expect(decodeURIComponent(query)).not.toMatch(/private|position|quote|title|text|names/)
    expect(parseCustomPractice(Object.fromEntries(new URLSearchParams(query)))).toEqual({
      drill,
      primary: 'pedestrian',
      step: 1,
      course: 'reverse-bay',
      vehicle: 'mpv'
    })
  })

  it('rejects corrupt and out-of-bounds simulator settings', () => {
    for (const bad of [
      null,
      {},
      { stages: null },
      { stages: [] },
      { stages: [...drill.stages, drill.stages[0]] },
      { stages: [null, ...drill.stages.slice(1)] },
      { stages: [{ lengths: 3, cue: 'auto' }, ...drill.stages.slice(1)] },
      { stages: [{ ...drill.stages[0], lengths: '3' }, ...drill.stages.slice(1)] },
      { stages: [{ ...drill.stages[0], cue: null }, ...drill.stages.slice(1)] },
      ...[
        null,
        {},
        [null],
        [{ startTick: 30, speed: '1.3' }],
        [{ startTick: 361, speed: 1.3 }],
        [{ startTick: 0, speed: 10 }],
        Array(4).fill({ startTick: 30, speed: 1.3 })
      ].map((walkers) => ({ stages: [{ ...drill.stages[0], walkers }, ...drill.stages.slice(1)] }))
    ]) {
      expect(journalDrill(bad)).toBeNull()
    }
  })

  it('recognizes malformed custom URLs without treating them as ordinary ladder links', () => {
    const params = { ladder: 'custom', primary: 'traffic', step: '2', course: 'parallel', vehicle: 'myvi' }
    const valid = { ...params, drill: JSON.stringify(drill.stages) }
    expect(isCustomPractice(params)).toBe(true)
    expect(parseCustomPractice(params)).toBeNull()
    for (const bad of [
      { ...valid, ladder: 'traffic' },
      { ...valid, ladder: ['custom', 'traffic'] },
      { ...valid, primary: null },
      { ...valid, step: '4' },
      { ...valid, course: 'constructor' },
      { ...valid, vehicle: null },
      ...[null, [], 'null', '{}', '[]', '[null,null,null]', 'bad JSON', ' '.repeat(2049)].map((drill) => ({
        ...valid,
        drill
      }))
    ]) {
      expect(isCustomPractice(bad)).toBe(true)
      expect(parseCustomPractice(bad)).toBeNull()
    }
    expect(isCustomPractice({ ladder: 'marker', step: '2', course: 'parallel', vehicle: 'myvi' })).toBe(false)
  })
})

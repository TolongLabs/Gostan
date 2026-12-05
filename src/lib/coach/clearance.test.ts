import { describe, expect, it } from 'vitest'
import { courses, vehicles } from '../street/courses'
import { begin, replay } from '../street/replay'
import { obstacle, start } from '../street/simulation'
import { kerbClearance } from './clearance'
import { offlineAnswer } from './fake'
import { captureSnapshot, type CarSnapshot } from './snapshot'

describe('kerbClearance', () => {
  for (const course of ['parallel', 'reverse-bay', 'training-range'] as const) {
    for (const vehicle of ['myvi', 'sedan', 'mpv'] as const) {
      it(`measures the rotated ${vehicle} against the ${course} kerb`, () => {
        const { bounds, start } = courses[course]
        const { length, width } = vehicles[vehicle]
        expect(kerbClearance(start, course, vehicle)).toBeGreaterThan(0)

        const heading = -Math.PI / 4
        const extent = (length + width) / (2 * Math.sqrt(2))
        const rotated = { x: 20, z: 0.123, heading }
        expect(kerbClearance(rotated, course, vehicle)).toBeCloseTo(bounds.maxZ - (rotated.z + extent), 12)

        for (const gap of [0.01, 0, -0.01]) {
          for (const angle of [0, heading, Math.PI / 2]) {
            const dz = (length * Math.abs(Math.sin(angle)) + width * Math.abs(Math.cos(angle))) / 2
            const pose = { x: 20, z: bounds.maxZ - dz - gap, heading: angle }
            expect(kerbClearance(pose, course, vehicle) <= 0).toBe(obstacle(pose, -30, 0, course, vehicle) === 'kerb')
          }
        }
      })
    }
  }
})

describe('captureSnapshot', () => {
  const trigger = 'marker'
  const step = 2
  const course = 'reverse-bay'
  const vehicle = 'sedan'
  const reference = replay(trigger, step, false, course, vehicle)
  const state = start(course, vehicle)

  it('compares against the reference for the current course and vehicle', () => {
    const snap = captureSnapshot({ state, track: reference, trigger, step, speedKmh: 6 })
    expect(snap).toMatchObject({ turnOffset: 0, trigger, step: 3, course, vehicle, moving: true })
  })

  it('preserves the sign of the example fault and the most recent contact', () => {
    const track = replay(trigger, step, true, course, vehicle)
    const input = { state, track, trigger, step, speedKmh: -6 } as const
    const offset = Number((reference.turnX! - track.turnX!).toFixed(2))
    expect(offset).toBeLessThan(0)
    expect(captureSnapshot(input)).toMatchObject({ turnOffset: offset, moving: true, lastContact: 'kerb' })
    expect(captureSnapshot({ ...input, state: { ...state, contact: 'parked car' } }).lastContact).toBe('parked car')
  })

  it('reports the clearance and waits for a first turn on a fresh attempt', () => {
    const fresh = start()
    const snap = captureSnapshot({ state: fresh, track: begin(), trigger: 'traffic', step: 0, speedKmh: 0 })
    expect(snap).toEqual({
      trigger: 'traffic',
      step: 1,
      course: 'parallel',
      vehicle: 'myvi',
      moving: false,
      kerbClearance: 2.23,
      lastContact: null,
      turnOffset: null
    })
  })
})

describe.each(['en', 'ms'] as const)('offlineAnswer (%s)', (language) => {
  const ms = language === 'ms'
  const base: CarSnapshot = {
    step: 2,
    trigger: 'traffic',
    course: 'parallel',
    vehicle: 'myvi',
    moving: false,
    kerbClearance: 0.42,
    lastContact: null,
    turnOffset: 0.21
  }
  const clearance = { label: ms ? 'Jarak ke bebendul' : 'Kerb clearance', value: '0.42 m' }
  const turnLabel = ms ? 'Pusing berbanding rujukan' : 'Turn vs reference'

  function ask(question: string, changes: Partial<CarSnapshot> = {}) {
    const answer = offlineAnswer(question, { ...base, ...changes }, language)
    expect(answer.source).toBe('offline')
    expect(answer.text.trim().split(/\s+/).length).toBeLessThan(35)
    const numbers = answer.text.match(/-?\d+(?:\.\d+)?/g) ?? []
    if (answer.chip) {
      const reading = answer.chip.value.split(' ')[0]
      expect(numbers).toContain(reading)
      expect(numbers.every((number) => number === reading)).toBe(true)
    } else {
      expect(numbers).toEqual([])
    }
    return answer
  }

  it.each(['pass', 'lulus', 'JPJ', 'exam', 'ujian'])(
    'handles "%s" before requests to drive or moving advice',
    (term) => {
      const answer = ask(`${term}? You drive by the kerb.`, { moving: true })
      expect(answer.chip).toBeNull()
      expect(answer.text).toContain(ms ? 'latihan sahaja' : 'practice only')
      expect(answer.text).toContain(ms ? 'bukan pemarkahan rasmi JPJ' : 'without official JPJ scoring')
      expect(answer.text).toContain(ms ? 'tak boleh' : "can't say")
      expect(answer.text).toContain(ms ? 'pengajar' : 'instructor')
    }
  )

  it.each(['drive for me', 'pandu untuk saya', 'pandukan untuk saya', 'you drive'])('declines "%s"', (request) => {
    const answer = ask(request, { moving: true })
    expect(answer.chip).toBeNull()
    expect(answer.text).toContain(ms ? 'Awak yang memandu' : "You're the driver")
  })

  it('asks the learner to stop before discussing a distance', () => {
    const answer = ask('How close to the curb?', { moving: true })
    expect(answer.chip).toBeNull()
    expect(answer.text).toBe(
      ms
        ? 'Berhenti dulu, kemudian tanya lagi. Saya tak beri masa atau jarak semasa kereta bergerak.'
        : "Stop first, then ask me again. I don't give timing or distance while you're moving."
    )
  })

  it.each(['kerb', 'Curb', 'bebendul', 'tepi jalan'])('gives the clearance for "%s" and mentions a kerb touch', (q) => {
    const touch = ms ? 'Tayar belakang tersentuh bebendul.' : 'The rear wheel touched the kerb.'
    const answer = ask(q, { lastContact: 'kerb' })
    expect(answer.chip).toEqual(clearance)
    expect(answer.text).toContain(touch)
    expect(ask(q, { lastContact: 'parked car' }).text).not.toContain(touch)
  })

  it.each([0.21, -0.21])('explains the signed turn offset %s and suggests the opposite adjustment', (turnOffset) => {
    const later = turnOffset > 0
    const direction = later ? 'later' : 'earlier'
    const retry = later ? 'earlier' : 'later'
    const timingMs = later ? 'lewat' : 'awal'
    const retryMs = later ? 'awal' : 'lewat'
    const answer = ask('How did that go?', { turnOffset })
    expect(answer.chip).toEqual({ label: turnLabel, value: `0.21 m ${ms ? timingMs : direction}` })
    expect(answer.text).toBe(
      ms
        ? `Awak mula pusing 0.21 m lebih ${timingMs} daripada rujukan. ` +
            `Cuba semula dan mula pusing lebih ${retryMs} sedikit.`
        : `You started turning 0.21 m ${direction} than the reference. On the retry, start the turn a little ${retry}.`
    )
  })

  it('reports an exact reference match', () => {
    expect(ask('When did I turn?', { turnOffset: 0 }).chip).toEqual({ label: turnLabel, value: '0.00 m' })
  })

  it('explains that the turn has not started and gives the clearance', () => {
    const answer = ask('When did I turn?', { turnOffset: null })
    expect(answer.chip).toEqual(clearance)
    expect(answer.text).toContain(
      ms
        ? 'Saya belum nampak awak mula pusing. Undur perlahan, pusing bila sedia, kemudian tanya lagi.'
        : "I haven't seen you start the turn yet. Reverse slowly, turn when you're ready, then ask me again."
    )
  })
})

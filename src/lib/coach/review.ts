import { z } from 'zod'
import { courses, hillRules } from '../street/courses'
import type { Attempt } from '../street/replay'
import { condition, walkersClear, type Mix, type Trigger } from '../street/simulation'
import { kerbClearance } from './clearance'

/** What the review may talk about: measured values only, no free text. */
export const contactKinds = ['kerb', 'parked car', 'waiting car', 'pedestrian'] as const
export const summarySchema = z.object({
  outcome: z.enum(['clean', 'contact', 'unfinished']),
  touches: z.number().int().min(0).max(99),
  contacts: z.array(z.enum(contactKinds)).max(4),
  // Metres, + means the turn started later than the reference, − earlier.
  turnOffset: z.number().min(-50).max(50).nullable(),
  clearance: z.number().min(0).max(20).nullable(),
  angle: z.number().int().min(0).max(90).nullable(),
  walkers: z.boolean(),
  waited: z.boolean().nullable(),
  cue: z.enum(['auto', 'request', 'off']),
  step: z.number().int().min(1).max(3),
  // A three-point turn has no bay to park in and no turn-in point to compare.
  turn: z.boolean().optional(),
  // Hill start only: the furthest roll-back after stopping at the line, in whole centimetres.
  rollback: z.number().int().min(0).max(9999).optional()
})
export type AttemptSummary = z.infer<typeof summarySchema>
export type ReviewLanguage = 'en' | 'ms' | 'mix'
export type ReviewLines = { well: string; wrong: string; next: string }
export const reviewSchema = z.object({
  well: z.string().describe('What went well, from the measurements'),
  wrong: z.string().describe('What to watch, from the measurements'),
  next: z.string().describe('One thing to try on the next attempt')
})
export const LINE_CAP = 140
const round2 = (n: number) => Math.round(n * 100) / 100
const rollbackLimitCm = Math.round(hillRules.rollbackLimit * 100)

export function summarise(actual: Attempt, reference: Attempt, trigger: Trigger | Mix, step: number): AttemptSummary {
  const contacts = contactKinds.filter((c) => actual.contacts.includes(c))
  const last = actual.frames.at(-1)!
  const setting = condition(trigger, step)
  const bay = courses[actual.course].bay
  const sameCar = actual.course === reference.course && actual.vehicle === reference.vehicle
  const turn = courses[actual.course].kind === 'turn'
  const turnOffset =
    !turn && sameCar && actual.turnX !== null && reference.turnX !== null
      ? round2(reference.turnX - actual.turnX)
      : null
  // The car's long axis against the bay, so 0° is straight in the bay either way round.
  let off = Math.abs(last.heading - bay.heading) % Math.PI
  off = Math.min(off, Math.PI - off)
  const reversed = actual.frames.find((f) => f.drive < 0)
  const walkers = setting.walkers.length > 0
  const waited =
    !walkers || !reversed || reversed.clock === undefined
      ? null
      : !contacts.includes('pedestrian') &&
        reversed.clock >= walkersClear(setting.walkers, actual.course, actual.vehicle)
  return {
    outcome: contacts.length || actual.touches ? 'contact' : actual.complete ? 'clean' : 'unfinished',
    touches: actual.touches,
    contacts,
    turnOffset,
    clearance:
      courses[actual.course].kind === 'parallel'
        ? round2(Math.max(0, kerbClearance(last, actual.course, actual.vehicle)))
        : null,
    angle: Math.min(90, Math.round((off * 180) / Math.PI)),
    walkers,
    waited,
    cue: setting.cue,
    step: step + 1,
    ...(turn && { turn }),
    ...(courses[actual.course].kind === 'hill' && { rollback: Math.round((actual.rollback ?? 0) * 100) })
  }
}

/** Each measurement exactly as the review shows it. */
export function displayed(s: AttemptSummary) {
  return {
    touches: String(s.touches),
    turn: s.turnOffset === null ? null : `${Math.abs(s.turnOffset).toFixed(2)} m`,
    clearance: s.clearance === null ? null : `${s.clearance.toFixed(2)} m`,
    angle: s.angle === null ? null : `${s.angle}°`,
    step: String(s.step),
    rollback: s.rollback === undefined ? null : `${s.rollback} cm`,
    limit: s.rollback === undefined ? null : `${rollbackLimitCm} cm`
  }
}

export function allowedNumbers(s: AttemptSummary) {
  const out = new Set<string>()
  for (const v of Object.values(displayed(s))) if (v) for (const n of v.match(/\d+(?:\.\d+)?/g) ?? []) out.add(n)
  return out
}

const promise =
  /jpj|exam|ujian|lulus|licen[cs]e|lesen|road[- ]?read|ready (for|to drive on) the road|sedia (untuk )?jalan raya|pass (the|your) (test|driving)/i

/** Null when the lines are safe to show; otherwise why they were refused. */
export function checkReview(lines: ReviewLines, s: AttemptSummary): string | null {
  const allowed = allowedNumbers(s)
  for (const line of [lines.well, lines.wrong, lines.next]) {
    if (typeof line !== 'string' || !line.trim()) return 'empty line'
    if (line.length > LINE_CAP) return 'line too long'
    if (promise.test(line)) return 'test or road-readiness claim'
    for (const n of line.match(/\d+(?:[.,]\d+)?/g) ?? []) if (!allowed.has(n)) return `unmeasured number ${n}`
  }
  return null
}

const kind = {
  en: { kerb: 'the kerb', 'parked car': 'a parked car', 'waiting car': 'the waiting car', pedestrian: 'a person' },
  ms: {
    kerb: 'bebendul',
    'parked car': 'kereta yang diparkir',
    'waiting car': 'kereta menunggu',
    pedestrian: 'pejalan kaki'
  }
}

/** The labelled offline review: three lines built only from the measurements. */
export function offlineReview(s: AttemptSummary, language: ReviewLanguage): ReviewLines {
  const ms = language === 'ms'
  const d = displayed(s)
  if (s.rollback !== undefined) return hillReview(s, ms, d)
  const offset = s.turnOffset ?? 0
  const turnClose = s.turnOffset !== null && Math.abs(offset) <= 0.05
  const late = offset > 0
  const turnWord = ms ? (late ? 'lewat' : 'awal') : late ? 'later' : 'earlier'
  const fixWord = ms ? (late ? 'awal' : 'lewat') : late ? 'earlier' : 'later'
  const other = s.contacts.find((c) => c !== 'kerb')

  const well =
    s.outcome === 'clean'
      ? s.turn
        ? ms
          ? 'Awak pusing balik dalam tiga gerakan tanpa sentuhan.'
          : 'You turned around in three moves with no contact.'
        : ms
          ? 'Kereta masuk petak tanpa sebarang sentuhan.'
          : 'You parked in the bay with no contact.'
      : s.waited
        ? ms
          ? 'Awak tunggu orang habis melintas sebelum undur.'
          : 'You waited for the people to cross before reversing.'
        : turnClose
          ? ms
            ? `Awak mula pusing dalam ${d.turn} dari titik rujukan.`
            : `You started the turn within ${d.turn} of the reference point.`
          : s.touches === 0 && !other
            ? ms
              ? 'Tiada sentuhan bebendul kali ini.'
              : 'No kerb touches this time.'
            : ms
              ? `Awak cuba langkah ${d.step} sampai habis. Replay tunjuk setiap gerakan.`
              : `You drove step ${d.step} through. The replay shows each move.`

  const wrong = s.contacts.includes('pedestrian')
    ? ms
      ? 'Kereta tersentuh pejalan kaki yang melintas di belakang.'
      : 'The car touched a person crossing behind it.'
    : s.touches
      ? ms
        ? `Tayar belakang tersentuh bebendul ${d.touches} kali.`
        : `The rear wheel touched the kerb ${d.touches} ${s.touches === 1 ? 'time' : 'times'}.`
      : other
        ? ms
          ? `Kereta tersentuh ${kind.ms[other]}.`
          : `The car touched ${kind.en[other]}.`
        : s.turnOffset !== null && !turnClose
          ? ms
            ? `Awak mula pusing ${d.turn} lebih ${turnWord} daripada rujukan.`
            : `You started the turn ${d.turn} ${turnWord} than the reference.`
          : s.outcome === 'unfinished'
            ? s.turn
              ? ms
                ? 'Cubaan tamat sebelum kereta menghadap arah bertentangan.'
                : 'The attempt ended before the car faced back the other way.'
              : ms
                ? 'Cubaan tamat sebelum kereta masuk petak.'
                : 'The attempt ended before the car was in the bay.'
            : s.angle
              ? ms
                ? `Kereta berhenti ${d.angle} senget${s.turn ? '' : ' dari petak'}.`
                : `The car finished ${d.angle} off straight${s.turn ? '' : ' in the bay'}.`
              : ms
                ? 'Tiada masalah yang diukur kali ini.'
                : 'Nothing measured went wrong this time.'

  const next =
    s.walkers && !s.waited
      ? ms
        ? 'Tunggu semua orang habis melintas, baru undur.'
        : 'Wait until everyone has crossed, then reverse.'
      : s.turnOffset !== null && !turnClose
        ? ms
          ? `Cuba mula pusing lebih ${fixWord} lebih kurang ${d.turn}.`
          : `On the retry, start the turn about ${d.turn} ${fixWord}.`
        : s.touches
          ? s.turn
            ? ms
              ? 'Berhenti lebih awal sebelum setiap bebendul, kemudian tukar gear.'
              : 'Stop earlier before each kerb, then change direction.'
            : ms
              ? 'Undur lebih perlahan dan lihat cermin kiri untuk bebendul.'
              : 'Reverse slower and watch the left mirror for the kerb.'
          : s.outcome === 'unfinished'
            ? s.turn
              ? ms
                ? 'Teruskan pusing dengan stereng penuh sampai kereta menghadap belakang, kemudian berhenti.'
                : 'Keep turning on full lock until the car faces back, then stop.'
              : ms
                ? 'Terus undur perlahan sampai kereta dalam petak bertanda.'
                : 'Keep reversing slowly until the car is inside the marked bay.'
            : s.step < 3
              ? ms
                ? `Cuba langkah ${d.step} sekali lagi, kemudian teruskan.`
                : `Repeat step ${d.step} once more, then move on.`
              : ms
                ? 'Pandu langkah akhir sekali lagi supaya lebih yakin.'
                : 'Drive the last step again to keep it steady.'
  return { well, wrong, next }
}

// The hill start review: the stop, the roll-back in centimetres against the 30 cm limit, and the move-off.
function hillReview(s: AttemptSummary, ms: boolean, d: ReturnType<typeof displayed>): ReviewLines {
  const over = (s.rollback ?? 0) > rollbackLimitCm
  const rolled = over
    ? ms
      ? `Kereta tergelongsor ke belakang ${d.rollback}, melebihi had ${d.limit}.`
      : `Rolled back ${d.rollback}, over the ${d.limit} limit.`
    : ms
      ? `Kereta tergelongsor ke belakang ${d.rollback}.`
      : `Rolled back ${d.rollback}.`
  const well =
    s.outcome === 'clean'
      ? ms
        ? 'Awak berhenti di garisan BERHENTI dan naik ke garisan TAMAT.'
        : 'You held at the STOP line and drove up to the FINISH line.'
      : s.touches === 0 && !s.contacts.length
        ? ms
          ? 'Tiada sentuhan bebendul kali ini.'
          : 'No kerb touches this time.'
        : ms
          ? 'Replay tunjuk setiap gerakan di bukit.'
          : 'The replay shows each move on the slope.'
  const wrong = s.touches
    ? ms
      ? `Tayar tersentuh bebendul ${d.touches} kali.`
      : `The wheel touched the kerb ${d.touches} ${s.touches === 1 ? 'time' : 'times'}.`
    : s.outcome === 'unfinished' && !over && !s.rollback
      ? ms
        ? 'Cubaan tamat sebelum garisan TAMAT.'
        : 'The attempt ended before the FINISH line.'
      : rolled
  const next = over
    ? ms
      ? 'Tahan brek, tekan pedal minyak dahulu, baru lepas brek.'
      : 'Hold the brake, press the accelerator, then release the brake.'
    : s.outcome === 'clean'
      ? ms
        ? 'Cuba sekali lagi dengan lebih sedikit gelongsor.'
        : 'Try again and keep the roll-back smaller still.'
      : ms
        ? 'Berhenti di garisan, tahan brek sesaat, kemudian naik.'
        : 'Stop at the line, hold the brake a moment, then climb.'
  return { well, wrong, next }
}

export function reviewPrompt(s: AttemptSummary, language: ReviewLanguage) {
  const d = displayed(s)
  const lang =
    language === 'ms' ? 'Bahasa Malaysia' : language === 'mix' ? 'Malaysian English mixed with Malay' : 'English'
  return {
    instructions:
      `You are GostanAI, a calm parking practice coach. Review one practice attempt in ${lang}. ` +
      'Write exactly three short lines: well (what went well), wrong (what to watch), next (one thing to try). ' +
      `Each line is one sentence of at most ${LINE_CAP} characters, in plain words a learner understands. ` +
      'Explain only the measurements given. Copy any number exactly as written in the measurements, and use no other numbers. ' +
      'Turn: "later" means the learner started turning after the reference point, "earlier" before it. ' +
      'Never mention JPJ, tests, exams, licences, passing, or being ready for the road. This is practice only.',
    prompt: JSON.stringify({
      ...(s.turn && { manoeuvre: 'three-point turn between two kerbs (no bay)' }),
      outcome: s.outcome,
      kerbTouches: d.touches,
      contacts: s.contacts,
      turnVsReference: d.turn && s.turnOffset ? `${d.turn} ${s.turnOffset > 0 ? 'later' : 'earlier'}` : d.turn,
      finalKerbClearance: d.clearance,
      finalAngleFromStraight: d.angle,
      peopleCrossing: s.walkers,
      waitedForPeople: s.waited,
      turnCue: s.cue,
      step: d.step,
      ...(d.rollback && { hillStartRollback: d.rollback, rollbackLimit: d.limit })
    })
  }
}

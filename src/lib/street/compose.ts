import { z } from 'zod'
import { isCourseId, isVehicleId, type CourseId, type VehicleId } from './courses'
import { cues, stageBounds, tick, type Cue, type Mix, type Stage, type Trigger, type Walker } from './simulation'

// What the model may answer: which worries the note names, in its exact words, and three stages
// built only from tested blocks. Values stay loose here so code, not the model, decides.
const quote = z.string().describe('Exact contiguous words copied from the note')
const block = z.object({ quote }).nullable()
export const stageSchema = z.object({
  title: z.string().describe('Up to 40 characters'),
  text: z.string().describe("One line, up to 140 characters, in the learner's own terms"),
  people: z.array(z.object({ startSeconds: z.number(), speed: z.number() })),
  waitingCarLengths: z.number(),
  cue: z.string()
})
export const compositionSchema = z.object({
  course: z.string().describe('parallel, reverse-bay or training-range'),
  vehicle: z.string().describe('myvi, sedan or mpv'),
  people: block,
  waitingCar: block,
  turnCue: block,
  unsupported: block,
  stages: z.array(stageSchema)
})
export type Composition = z.infer<typeof compositionSchema>
export type DrillStage = Stage & { title: string; text: string }
/** A composition that passed every check below. Only this reaches the street. */
export type Drill = {
  course: CourseId
  vehicle: VehicleId
  people: { quote: string } | null
  waitingCar: { quote: string } | null
  turnCue: { quote: string } | null
  unsupported: { quote: string } | null
  stages: DrillStage[]
  /** Empty when the AI's stages play; otherwise the plain reason fixed stages replaced them. */
  stagesNote: string
}
export type Checked = { ok: true; drill: Drill } | { ok: false; refusal: string }

const blocksOffered =
  'Drills can add a car waiting behind you, take away the turn cue, or have people walk behind the car.'
const refuse = (refusal: string): Checked => ({ ok: false, refusal })
const plural = (n: number, one: string, many: string) => n + ' ' + (n === 1 ? one : many)
const letter = /[\p{L}\p{N}]/u
/** A quote counts only as whole words copied exactly from the note. */
function quoted(note: string, q: string) {
  if (q.trim().length < 3) return false
  for (let i = note.indexOf(q); i !== -1; i = note.indexOf(q, i + 1)) {
    const opens = !letter.test(q[0]) || !letter.test(note[i - 1] ?? ' ')
    const closes = !letter.test(q.at(-1)!) || !letter.test(note[i + q.length] ?? ' ')
    if (opens && closes) return true
  }
  return false
}

// Scoring uses one nominal crossing, so the order of stages never depends on the course or car.
const crossingMetres = 6
const onRoad = (w: Walker) => [w.startTick * tick, w.startTick * tick + crossingMetres / w.speed]
/** Seconds that two people are on the road at the same time, summed over every pair. */
export function overlap(walkers: Walker[]) {
  let total = 0
  walkers.forEach((a, i) =>
    walkers.slice(i + 1).forEach((b) => {
      const [a0, a1] = onRoad(a),
        [b0, b1] = onRoad(b)
      total += Math.max(0, Math.min(a1, b1) - Math.max(a0, b0))
    })
  )
  return total
}
/** More people, people on the road together, slower walkers, a closer car and less cue help all score higher. */
export function difficulty(s: Stage) {
  const lingering = s.walkers.reduce((t, w) => t + crossingMetres / w.speed - crossingMetres / stageBounds.fastest, 0)
  return (
    2 * s.walkers.length +
    0.5 * overlap(s.walkers) +
    0.3 * lingering +
    1.5 * (3 - s.lengths) +
    1.5 * cues.indexOf(s.cue)
  )
}
export const minRise = 1
export const rises = (stages: Stage[]) =>
  stages.every((s, i) => i === 0 || difficulty(s) >= difficulty(stages[i - 1]) + minRise)

/** What happens on one stage, in plain words. */
export function stepText(s: Stage) {
  const n = s.walkers.length
  return [
    n === 0
      ? ''
      : plural(n, 'person walks', 'people walk') +
        ' behind the car' +
        (n > 1 && overlap(s.walkers) > 0 ? ', some on the road together.' : '.'),
    'A car waits ' +
      plural(s.lengths, 'car length', 'car lengths') +
      ' behind you' +
      (s.lengths === 1 ? ' and sounds its horn.' : '.'),
    s.cue === 'auto'
      ? 'The coach tells you when to turn.'
      : s.cue === 'request'
        ? 'Hold H if you want to hear when to turn.'
        : 'No turn cue. Find the turn yourself.'
  ]
    .filter(Boolean)
    .join(' ')
}
/** What changes on a stage, in a short line for the plan and the practice screen. */
export function summary(s: Stage) {
  const n = s.walkers.length
  return [
    n === 0
      ? ''
      : plural(n, 'person', 'people') + (n > 1 && overlap(s.walkers) > 0 ? ' crossing together' : ' crossing behind'),
    'Waiting car · ' + plural(s.lengths, 'length', 'lengths'),
    s.cue === 'auto' ? 'Automatic turn cue' : s.cue === 'request' ? 'Hold H for the turn cue' : 'No turn cue'
  ]
    .filter(Boolean)
    .join(' · ')
}

export const drillStepNames = ['Easy Start', 'A Little Harder', 'Your Full Drill'] as const
const fixedWalkers: Walker[][] = [
  [{ startTick: 30, speed: 1.3 }],
  [
    { startTick: 30, speed: 1.3 },
    { startTick: 90, speed: 1.2 }
  ],
  [
    { startTick: 30, speed: 1.2 },
    { startTick: 66, speed: 1.05 },
    { startTick: 102, speed: 0.9 }
  ]
]
/** Fixed stages from the worries the note named: each named block gets harder at every step. */
export function fixedStages(named: { people: boolean; waitingCar: boolean; turnCue: boolean }): DrillStage[] {
  return drillStepNames.map((title, i) => {
    const stage: Stage = {
      lengths: named.waitingCar ? 3 - i : 3,
      cue: named.turnCue ? cues[i] : 'auto',
      walkers: named.people ? fixedWalkers[i] : []
    }
    return { ...stage, title, text: stepText(stage) }
  })
}

// Stage wording never promises a licence or a test result. "People pass behind the car" is fine.
const promises =
  /\b(jpj|lulus|lesen|licen[cs]e|exams?|tests?|certif\w*|guarantee\w*)\b|\bpass\w*\s+(the\s+|your\s+|a\s+)?(test|exam|jpj|driving)/i
/** The first reason the AI's stages cannot play, in plain words, or '' when they can. */
function stageProblem(c: Composition, stages: DrillStage[]) {
  if (c.stages.length !== 3) return 'The AI did not write three stages'
  for (const s of c.stages) {
    if (!s.title.trim() || s.title.length > 40 || !s.text.trim() || s.text.length > 140)
      return 'The wording of a stage was empty or too long'
    if (promises.test(s.title + ' ' + s.text)) return 'A stage promised a licence or test result'
    if (s.people.length > stageBounds.people)
      return 'The AI asked for ' + s.people.length + ' people at once, and drills allow up to 3'
    if (s.people.some((p) => !(p.speed >= stageBounds.slowest && p.speed <= stageBounds.fastest)))
      return 'The AI asked for a walking speed outside 0.8 to 1.5 metres a second'
    if (s.people.some((p) => !(p.startSeconds >= 0 && p.startSeconds * 60 <= stageBounds.lastTick)))
      return 'The AI asked for someone to start crossing after the first 6 seconds'
    if (![1, 2, 3].includes(s.waitingCarLengths))
      return (
        'The AI asked for a waiting car ' +
        plural(s.waitingCarLengths, 'car length', 'car lengths') +
        ' behind you, and drills allow 1 to 3'
      )
    if (!cues.includes(s.cue as Cue)) return 'The AI asked for a turn cue setting that does not exist'
    if (
      (s.people.length && !c.people) ||
      (s.waitingCarLengths !== 3 && !c.waitingCar) ||
      (s.cue !== 'auto' && !c.turnCue)
    )
      return 'The AI added something your note did not mention'
  }
  if (!rises(stages)) return "The AI's stages did not get harder each time"
  return ''
}

export function checkComposition(note: string, raw: unknown): Checked {
  const parsed = compositionSchema.safeParse(raw)
  if (!parsed.success) return refuse('The answer was not a drill this app can build, so nothing was built.')
  const c = parsed.data
  if (!isCourseId(c.course))
    return refuse(
      'The AI chose a parking course this app does not have. Courses are a street, a market bay and a training range.'
    )
  if (!isVehicleId(c.vehicle))
    return refuse('The AI chose a car this app does not have. Cars are a Myvi, a compact sedan and a family MPV.')
  const words = [c.people, c.waitingCar, c.turnCue, c.unsupported].filter((b) => b !== null).map((b) => b.quote)
  if (words.some((q) => !quoted(note, q)))
    return refuse('The AI quoted words that are not in your note. A drill is only built from your own words.')
  if (!c.people && !c.waitingCar && !c.turnCue)
    return refuse(
      c.unsupported
        ? '“' + c.unsupported.quote + '” is not something these drills can show yet. ' + blocksOffered
        : 'Your note did not name a worry these drills can show. ' + blocksOffered
    )
  const stages: DrillStage[] = c.stages.map((s) => ({
    title: s.title.trim(),
    text: s.text.trim(),
    lengths: s.waitingCarLengths,
    cue: s.cue as Cue,
    walkers: s.people.map((p) => ({ startTick: Math.round(p.startSeconds * 60), speed: p.speed }))
  }))
  const problem = stageProblem(c, stages)
  return {
    ok: true,
    drill: {
      course: c.course,
      vehicle: c.vehicle,
      people: c.people,
      waitingCar: c.waitingCar,
      turnCue: c.turnCue,
      unsupported: c.unsupported,
      stages: problem ? fixedStages({ people: !!c.people, waitingCar: !!c.waitingCar, turnCue: !!c.turnCue }) : stages,
      stagesNote: problem ? problem + ', so these stages follow fixed rules built from your words instead.' : ''
    }
  }
}

/** The three stages as the street plays them, with their titles to show. */
export function mix(d: Drill): Mix {
  return {
    stages: d.stages.map(({ lengths, cue, walkers }) => ({ lengths, cue, walkers })),
    names: d.stages.map((s) => s.title)
  }
}
/** The single ladder closest to the drill, kept for the coach. */
export function primary(d: Drill): Trigger {
  return d.people ? 'pedestrian' : d.waitingCar ? 'traffic' : 'marker'
}
export function quotes(d: Drill) {
  return [d.people, d.waitingCar, d.turnCue].filter((b) => b !== null).map((b) => b.quote)
}
/** One row per building block in the drill, with the learner's exact words. */
export function blocks(d: Drill) {
  const most = Math.max(...d.stages.map((s) => s.walkers.length))
  const closest = Math.min(...d.stages.map((s) => s.lengths))
  const least = Math.max(...d.stages.map((s) => cues.indexOf(s.cue)))
  return [
    d.people && {
      name: 'People walking behind the car',
      amount: 'Up to ' + plural(most, 'person', 'people'),
      quote: d.people.quote
    },
    d.waitingCar && {
      name: 'A car waiting behind you',
      amount: 'As close as ' + plural(closest, 'car length', 'car lengths'),
      quote: d.waitingCar.quote
    },
    d.turnCue && {
      name: 'The turn cue',
      amount:
        least === 2 ? 'Taken away by the last stage' : least === 1 ? 'Only when you ask, by the end' : 'Always given',
      quote: d.turnCue.quote
    }
  ].filter((b) => !!b)
}

type RawStage = Composition['stages'][number]
const stage = (title: string, text: string, people: [number, number][], waitingCarLengths: number, cue: Cue) =>
  ({
    title,
    text,
    people: people.map(([startSeconds, speed]) => ({ startSeconds, speed })),
    waitingCarLengths,
    cue
  }) as RawStage

export type Fixture = { note: string; composition: Composition }
// Human-authored compositions in the same shape as an AI answer keep the builder playable
// offline. The whole note must match, so a change in meaning never reuses an earlier drill.
export const savedDrill: Fixture = {
  note: 'A car waiting behind me makes me rush, and without the turn cue I start turning too late.',
  composition: {
    course: 'parallel',
    vehicle: 'myvi',
    people: null,
    waitingCar: { quote: 'A car waiting behind me' },
    turnCue: { quote: 'without the turn cue' },
    unsupported: null,
    stages: [
      stage('Car Far, Cue On', 'The car waits three lengths back and the coach tells you when to turn.', [], 3, 'auto'),
      stage(
        'Car Closer, Cue If You Ask',
        'The car moves up to two lengths. Hold H if you want the turn cue.',
        [],
        2,
        'request'
      ),
      stage('Car Close, No Cue', 'The car waits one length behind you and you find the turn yourself.', [], 1, 'off')
    ]
  }
}
export const compositions: Fixture[] = [
  {
    note: 'I panic when people walk behind my car while I reverse, and when a car waits close behind me.',
    composition: {
      course: 'parallel',
      vehicle: 'myvi',
      people: { quote: 'people walk behind my car while I reverse' },
      waitingCar: { quote: 'a car waits close behind me' },
      turnCue: null,
      unsupported: null,
      stages: [
        stage(
          'One Person, Car Far Back',
          'One person walks behind your car while a car waits three lengths away.',
          [[0.5, 1.3]],
          3,
          'auto'
        ),
        stage(
          'Two People, Car Closer',
          'Two people cross close together and the waiting car moves up to two lengths.',
          [
            [0.5, 1.3],
            [1.5, 1.2]
          ],
          2,
          'auto'
        ),
        stage(
          'Three People, Car Close',
          'Three people cross while a car waits close behind you, just as you described.',
          [
            [0.5, 1.2],
            [1.1, 1.05],
            [1.7, 0.9]
          ],
          1,
          'auto'
        )
      ]
    }
  },
  savedDrill,
  {
    note: "At the market car park I reverse my dad's MPV into a bay. Without the turn cue I miss the turn, and someone always walks behind the car.",
    composition: {
      course: 'reverse-bay',
      vehicle: 'mpv',
      people: { quote: 'someone always walks behind the car' },
      waitingCar: null,
      turnCue: { quote: 'Without the turn cue' },
      unsupported: null,
      stages: [
        stage(
          'One Walker, Cue On',
          'Someone walks behind the MPV and the coach tells you when to turn.',
          [[0.5, 1.3]],
          3,
          'auto'
        ),
        stage(
          'Two Walkers, Cue If You Ask',
          'Two people pass behind the car. Hold H if you want the turn cue.',
          [
            [0.5, 1.3],
            [1.5, 1.2]
          ],
          3,
          'request'
        ),
        stage(
          'Two Walkers, No Cue',
          'Two people cross together and you find the turn without a cue.',
          [
            [0.5, 1.2],
            [1, 1]
          ],
          3,
          'off'
        )
      ]
    }
  },
  {
    note: 'Bila kereta tunggu rapat belakang I rush, and kalau orang lintas belakang kereta I panic.',
    composition: {
      course: 'parallel',
      vehicle: 'myvi',
      people: { quote: 'orang lintas belakang kereta' },
      waitingCar: { quote: 'kereta tunggu rapat belakang' },
      turnCue: null,
      unsupported: null,
      stages: [
        stage(
          'Satu Orang Lintas',
          'One person lintas belakang while the car waits three lengths back.',
          [[0.5, 1.3]],
          3,
          'auto'
        ),
        stage(
          'Dua Orang, Car Closer',
          'Two people lintas together and the waiting car comes up to two lengths.',
          [
            [0.5, 1.3],
            [1.5, 1.2]
          ],
          2,
          'auto'
        ),
        stage(
          'Kereta Rapat, Tiga Orang',
          'Three people lintas while the kereta tunggu rapat belakang, one length away.',
          [
            [0.5, 1.2],
            [1.1, 1.05],
            [1.7, 0.9]
          ],
          1,
          'auto'
        )
      ]
    }
  },
  {
    note: 'When a car waits two lengths behind me I rush the turn. I also want to practise parking on a slope.',
    composition: {
      course: 'parallel',
      vehicle: 'myvi',
      people: null,
      waitingCar: { quote: 'a car waits two lengths behind me' },
      turnCue: null,
      unsupported: { quote: 'parking on a slope' },
      stages: [
        stage('Car Three Lengths Back', 'The car waits three lengths back while you park.', [], 3, 'auto'),
        stage('Car Two Lengths Back', 'The car waits two lengths behind you, as in your note.', [], 2, 'auto'),
        stage('Car One Length Back', 'The car waits one length behind you and sounds its horn.', [], 1, 'auto')
      ]
    }
  },
  {
    note: 'I struggle with basement pillars at night.',
    composition: {
      course: 'parallel',
      vehicle: 'myvi',
      people: null,
      waitingCar: null,
      turnCue: null,
      unsupported: { quote: 'basement pillars at night' },
      stages: []
    }
  }
]

import { z } from 'zod'
import { isCourseId, isVehicleId, type CourseId, type VehicleId } from './courses'
import { condition, type Cue, type Mix, type Trigger } from './simulation'

// What the model may answer: building blocks and plain values, nothing else.
// Values stay loose here so code, not the model, decides what is in range.
const quote = z.string().describe('Exact contiguous words copied from the note')
export const compositionSchema = z.object({
  course: z.string().describe('parallel or reverse-bay'),
  vehicle: z.string().describe('myvi, sedan or mpv'),
  waitingCar: z.object({ lengths: z.number(), quote }).nullable(),
  turnCue: z.object({ cue: z.string(), quote }).nullable(),
  people: z.object({ count: z.number(), quote }).nullable(),
  unsupported: z.object({ quote }).nullable()
})
export type Composition = z.infer<typeof compositionSchema>

/** A composition that passed every check below. Only this reaches the street. */
export type Drill = {
  course: CourseId
  vehicle: VehicleId
  waitingCar: { lengths: number; quote: string } | null
  turnCue: { cue: Cue; quote: string } | null
  people: { count: number; quote: string } | null
  unsupported: { quote: string } | null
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

export function checkComposition(note: string, raw: unknown): Checked {
  const parsed = compositionSchema.safeParse(raw)
  if (!parsed.success) return refuse('The answer was not a drill this app can build, so nothing was built.')
  const c = parsed.data
  if (!isCourseId(c.course))
    return refuse('The AI chose a parking course this app does not have. Courses are a street and a market bay.')
  if (!isVehicleId(c.vehicle))
    return refuse('The AI chose a car this app does not have. Cars are a Myvi, a compact sedan and a family MPV.')
  const quotes = [c.waitingCar, c.turnCue, c.people, c.unsupported].filter((b) => b !== null).map((b) => b.quote)
  if (quotes.some((q) => !quoted(note, q)))
    return refuse('The AI quoted words that are not in your note. A drill is only built from your own words.')
  if (c.waitingCar && ![1, 2, 3].includes(c.waitingCar.lengths))
    return refuse(
      'The AI asked for a waiting car ' +
        plural(c.waitingCar.lengths, 'car length', 'car lengths') +
        ' behind you. Drills allow 1 to 3 car lengths, so this drill was not built.'
    )
  if (c.people && ![1, 2].includes(c.people.count))
    return refuse(
      'The AI asked for ' +
        plural(c.people.count, 'person', 'people') +
        ' walking behind the car. Drills allow 1 or 2 people, so this drill was not built.'
    )
  if (c.turnCue && !['auto', 'request', 'off'].includes(c.turnCue.cue))
    return refuse(
      'The AI asked for a turn cue setting that does not exist. The cue can be automatic, on request or off.'
    )
  if (!c.waitingCar && !c.turnCue && !c.people)
    return refuse(
      c.unsupported
        ? '“' + c.unsupported.quote + '” is not something these drills can show yet. ' + blocksOffered
        : 'Your note did not name a worry these drills can show. ' + blocksOffered
    )
  if ((c.waitingCar?.lengths ?? 3) === 3 && (c.turnCue?.cue ?? 'auto') === 'auto' && !c.people)
    return refuse(
      'Your note did not ask for anything harder than the easy start, so there is no drill to build. ' + blocksOffered
    )
  return {
    ok: true,
    drill: {
      course: c.course,
      vehicle: c.vehicle,
      waitingCar: c.waitingCar,
      turnCue: c.turnCue && { cue: c.turnCue.cue as Cue, quote: c.turnCue.quote },
      people: c.people,
      unsupported: c.unsupported
    }
  }
}

/** The hardest values the drill reaches. Blocks the note did not name stay easy. */
export function mix(d: Drill): Mix {
  return { lengths: d.waitingCar?.lengths ?? 3, cue: d.turnCue?.cue ?? 'auto', people: d.people?.count ?? 0 }
}
/** The single ladder closest to the drill, kept for the journal and the coach. */
export function primary(d: Drill): Trigger {
  return d.people ? 'pedestrian' : d.waitingCar ? 'traffic' : 'marker'
}
export function quotes(d: Drill) {
  return [d.people, d.waitingCar, d.turnCue].filter((b) => b !== null).map((b) => b.quote)
}

/** One row per building block in the drill, with the learner's exact words. */
export function blocks(d: Drill) {
  return [
    d.people && {
      name: 'People walking behind the car',
      amount: plural(d.people.count, 'person', 'people') + ' at the hardest step',
      quote: d.people.quote
    },
    d.waitingCar && {
      name: 'A car waiting behind you',
      amount: plural(d.waitingCar.lengths, 'car length', 'car lengths') + ' away at the hardest step',
      quote: d.waitingCar.quote
    },
    d.turnCue && {
      name: 'The turn cue',
      amount:
        d.turnCue.cue === 'off'
          ? 'No cue at the hardest step'
          : d.turnCue.cue === 'request'
            ? 'Only when you ask at the hardest step'
            : 'Always given',
      quote: d.turnCue.quote
    }
  ].filter((b) => !!b)
}

export const drillStepNames = ['Easy Start', 'A Little Harder', 'Your Full Drill'] as const
type Rules = ReturnType<typeof condition>
/** What happens on one step, in plain words. */
export function stepText(rules: Rules) {
  const { walkers, lengths, cue } = rules
  return [
    walkers.length === 1
      ? 'One person walks behind the car.'
      : walkers.length === 2
        ? walkers[1].speed < walkers[0].speed
          ? 'Two people walk behind the car. The second starts later and walks slower.'
          : 'Two people walk behind the car, one after the other.'
        : '',
    'A car waits ' + plural(lengths, 'car length', 'car lengths') + ' behind you.',
    lengths === 1 ? 'Its driver sounds the horn.' : '',
    cue === 'auto'
      ? 'The coach tells you when to turn.'
      : cue === 'request'
        ? 'Hold H if you want to hear when to turn.'
        : 'No turn cue. Find the turn yourself.'
  ]
    .filter(Boolean)
    .join(' ')
}
/** A short summary for the practice screen. */
export function summary(rules: Rules) {
  return [
    rules.walkers.length ? plural(rules.walkers.length, 'person', 'people') + ' crossing behind' : '',
    'Waiting car · ' + plural(rules.lengths, 'length', 'lengths'),
    rules.cue === 'auto' ? 'Automatic turn cue' : rules.cue === 'request' ? 'Hold H for the turn cue' : 'No turn cue'
  ]
    .filter(Boolean)
    .join(' · ')
}

export type Fixture = { note: string; composition: Composition }
// Human-authored compositions keep the composer playable offline. The whole note
// must match, so a change in meaning never reuses an earlier drill.
export const savedDrill: Fixture = {
  note: 'A car waiting behind me makes me rush, and without the turn cue I start turning too late.',
  composition: {
    course: 'parallel',
    vehicle: 'myvi',
    waitingCar: { lengths: 2, quote: 'A car waiting behind me' },
    turnCue: { cue: 'off', quote: 'without the turn cue' },
    people: null,
    unsupported: null
  }
}
export const compositions: Fixture[] = [
  {
    note: 'I panic when people walk behind my car while I reverse, and when a car waits close behind me.',
    composition: {
      course: 'parallel',
      vehicle: 'myvi',
      waitingCar: { lengths: 1, quote: 'a car waits close behind me' },
      turnCue: null,
      people: { count: 2, quote: 'people walk behind my car while I reverse' },
      unsupported: null
    }
  },
  savedDrill,
  {
    note: "At the market car park I reverse my dad's MPV into a bay. Without the turn cue I miss the turn, and someone always walks behind the car.",
    composition: {
      course: 'reverse-bay',
      vehicle: 'mpv',
      waitingCar: null,
      turnCue: { cue: 'off', quote: 'Without the turn cue' },
      people: { count: 1, quote: 'someone always walks behind the car' },
      unsupported: null
    }
  },
  {
    note: 'Bila kereta tunggu rapat belakang I rush, and kalau orang lintas belakang kereta I panic.',
    composition: {
      course: 'parallel',
      vehicle: 'myvi',
      waitingCar: { lengths: 1, quote: 'kereta tunggu rapat belakang' },
      turnCue: null,
      people: { count: 2, quote: 'orang lintas belakang kereta' },
      unsupported: null
    }
  },
  {
    note: 'When a car waits two lengths behind me I rush the turn. I also want to practise parking on a slope.',
    composition: {
      course: 'parallel',
      vehicle: 'myvi',
      waitingCar: { lengths: 2, quote: 'a car waits two lengths behind me' },
      turnCue: null,
      people: null,
      unsupported: { quote: 'parking on a slope' }
    }
  },
  {
    note: 'I struggle with basement pillars at night.',
    composition: {
      course: 'parallel',
      vehicle: 'myvi',
      waitingCar: null,
      turnCue: null,
      people: null,
      unsupported: { quote: 'basement pillars at night' }
    }
  }
]

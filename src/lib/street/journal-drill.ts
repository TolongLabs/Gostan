import { isCourseId, isVehicleId, type CourseId, type VehicleId } from './courses'
import { validMix, type Mix, type Trigger } from './simulation'

export type JournalDrill = Pick<Mix, 'stages'>

export function isTrigger(value: unknown): value is Trigger {
  return value === 'traffic' || value === 'marker' || value === 'pedestrian'
}

/** Keep only the bounded simulator settings, never the composition's wording. */
export function journalDrill(value: unknown): JournalDrill | null {
  if (!validMix(value)) return null
  return {
    stages: value.stages.map(({ lengths, cue, walkers }) => ({
      lengths,
      cue,
      walkers: walkers.map(({ startTick, speed }) => ({ startTick, speed }))
    }))
  }
}

export const customStepName = (step: number) => `Custom Step ${step + 1}`

export function customPracticeQuery(
  drill: JournalDrill,
  primary: Trigger,
  step: number,
  course: CourseId,
  vehicle: VehicleId
) {
  const canonical = journalDrill(drill)
  if (!canonical) throw Error('Invalid custom drill')
  return new URLSearchParams({
    ladder: 'custom',
    step: String(step + 1),
    course,
    vehicle,
    primary,
    drill: JSON.stringify(canonical.stages)
  }).toString()
}

/** A custom marker without its full settings must never fall back to a saved example. */
export function isCustomPractice(params: Record<string, unknown>) {
  return (
    params.ladder === 'custom' ||
    (Array.isArray(params.ladder) && params.ladder.includes('custom')) ||
    'drill' in params ||
    'primary' in params
  )
}

export function parseCustomPractice(params: Record<string, unknown>) {
  const { ladder, primary, step, course, vehicle, drill } = params
  if (
    ladder !== 'custom' ||
    !isTrigger(primary) ||
    (step !== '1' && step !== '2' && step !== '3') ||
    !isCourseId(course) ||
    !isVehicleId(vehicle) ||
    typeof drill !== 'string' ||
    drill.length > 2048
  )
    return null
  try {
    const mix = journalDrill({ stages: JSON.parse(drill) })
    return mix ? { drill: mix, primary, step: Number(step) - 1, course, vehicle } : null
  } catch {
    return null
  }
}

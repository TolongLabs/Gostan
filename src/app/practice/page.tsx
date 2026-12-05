import { PortraitPreloads } from './portrait-preloads'
import { hasLivePortrait } from '@/lib/street/portrait-assets'
import { isCourseId, isVehicleId } from '@/lib/street/courses'
import { isCustomPractice, parseCustomPractice } from '@/lib/street/journal-drill'
import Link from 'next/link'
import { Practice } from './practice'
export const metadata = { title: { absolute: 'Parking practice · Gostan' } }
export default async function Page({
  searchParams
}: {
  searchParams: Promise<{
    ladder?: string | string[]
    step?: string | string[]
    course?: string | string[]
    vehicle?: string | string[]
    primary?: string | string[]
    drill?: string | string[]
  }>
}) {
  const params = await searchParams
  const custom = parseCustomPractice(params)
  if (isCustomPractice(params) && !custom)
    return (
      <section className="ll-product">
        <h1>Custom Drill Couldn’t Load</h1>
        <p>This practice link is missing valid drill settings.</p>
        <Link className="ll-action" href="/journal">
          Return to practice journal
        </Link>
      </section>
    )
  const ladder = params.ladder === 'marker' || params.ladder === 'pedestrian' ? params.ladder : 'traffic'
  const step = params.step === '2' ? 1 : params.step === '3' ? 2 : 0
  const course = isCourseId(params.course) ? params.course : 'parallel'
  const vehicle = isVehicleId(params.vehicle) ? params.vehicle : 'myvi'
  const available = hasLivePortrait()
  return (
    <>
      <PortraitPreloads available={available} />
      <Practice
        key={custom ? JSON.stringify(custom) : [ladder, step, course, vehicle].join('-')}
        initialCourse={custom?.course ?? course}
        initialVehicle={custom?.vehicle ?? vehicle}
        livePortrait={available}
        initialTrigger={custom?.primary ?? ladder}
        initialStep={custom?.step ?? step}
        drill={custom?.drill}
      />
    </>
  )
}

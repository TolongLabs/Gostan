import { PortraitPreloads } from './portrait-preloads'
import { hasLivePortrait } from '@/lib/street/portrait-assets'
import { isCourseId, isVehicleId } from '@/lib/street/courses'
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
  }>
}) {
  const params = await searchParams
  const ladder = params.ladder === 'marker' || params.ladder === 'pedestrian' ? params.ladder : 'traffic'
  const step = params.step === '2' ? 1 : params.step === '3' ? 2 : 0
  const course = isCourseId(params.course) ? params.course : 'parallel'
  const vehicle = isVehicleId(params.vehicle) ? params.vehicle : 'myvi'
  const available = hasLivePortrait()
  return (
    <>
      <PortraitPreloads available={available} />
      <Practice
        key={[ladder, step, course, vehicle].join('-')}
        initialCourse={course}
        initialVehicle={vehicle}
        livePortrait={available}
        initialTrigger={ladder}
        initialStep={step}
      />
    </>
  )
}

import { PortraitPreloads } from '../practice/portrait-preloads'
import { hasLivePortrait } from '@/lib/street/portrait-assets'
import { Plan } from './plan'
export default function Page() {
  const available = hasLivePortrait()
  return (
    <>
      <PortraitPreloads available={available} />
      <Plan livePortrait={available} />
    </>
  )
}

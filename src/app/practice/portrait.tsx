'use client'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import styles from './practice.module.css'
const motionPreference = () => matchMedia('(prefers-reduced-motion: reduce)')
function subscribeMotion(update: () => void) {
  const preference = motionPreference()
  preference.addEventListener('change', update)
  return () => preference.removeEventListener('change', update)
}
export function Portrait({
  reaction,
  available
}: {
  available: boolean
  reaction: 'happy' | 'sheepish' | 'determined' | 'relaxed'
}) {
  const motion = useSyncExternalStore(
    subscribeMotion,
    () => !motionPreference().matches,
    () => false
  )
  return <PortraitImage key={String(motion && available)} motion={motion && available} reaction={reaction} />
}
function PortraitImage({ motion, reaction }: { motion: boolean; reaction: string }) {
  const ref = useRef<HTMLIFrameElement>(null),
    [phase, setPhase] = useState<'still' | 'loading' | 'live'>(motion ? 'loading' : 'still')
  useEffect(() => {
    if (!motion) return
    let expired = false
    function fallback() {
      expired = true
      setPhase('still')
      clearTimeout(timer)
    }
    function message(e: MessageEvent) {
      if (expired || e.origin !== location.origin || e.source !== ref.current?.contentWindow) return
      if (e.data?.gostanPortrait === 'ready') {
        clearTimeout(timer)
        setPhase('live')
      } else if (e.data?.gostanPortrait === 'failed') fallback()
    }
    const timer = setTimeout(fallback, 2000)
    window.addEventListener('message', message)
    return () => {
      expired = true
      clearTimeout(timer)
      window.removeEventListener('message', message)
    }
  }, [motion])
  useEffect(() => {
    if (phase === 'live') ref.current?.contentWindow?.postMessage({ reaction }, location.origin)
  }, [phase, reaction])
  return (
    <span
      className={styles.portrait}
      aria-hidden
      data-renderer={phase}
      style={{ backgroundImage: 'url(/gostan/coach/' + reaction + '.png)' }}
    >
      {phase !== 'still' && (
        <iframe
          title="GostanAI portrait"
          tabIndex={-1}
          ref={ref}
          src="/gostan/portrait.html"
          style={{ width: '100%', height: '100%', border: 0, opacity: phase === 'live' ? 1 : 0 }}
        />
      )}
    </span>
  )
}

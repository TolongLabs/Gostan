'use client'
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { Brand, ThemeSwitch, Glyph } from './brand'
export function WebsiteHeader() {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const m = matchMedia('(prefers-reduced-motion: reduce)')
    const mast = ref.current
    const hero = mast?.parentElement?.querySelector<HTMLElement>('.ll-hero')
    if (!mast || !hero) return
    let frame = 0
    const paint = () => {
      frame = 0
      const scroll = Math.max(0, window.scrollY)
      mast.style.setProperty('--mast-opacity', String(m.matches ? 0.96 : Math.min(1, scroll / 240) * 0.96))
      const progress = Math.min(1, scroll / Math.max(1, hero.clientHeight * 0.68))
      hero.style.setProperty('--mist-rise', String(m.matches ? 0.56 : 0.24 + 0.92 * progress))
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint)
    }
    paint()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    m.addEventListener('change', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      m.removeEventListener('change', schedule)
      cancelAnimationFrame(frame)
    }
  }, [])
  return (
    <header className="ll-mast" ref={ref}>
      <Brand />
      <nav aria-label="Primary">
        <ThemeSwitch />
        <Link href="/settings">Settings</Link>
        <Link href="/journal">
          <span className="ll-full-label">Practice </span>Journal <Glyph name="arrow-up-right" size={16} />
        </Link>
      </nav>
    </header>
  )
}

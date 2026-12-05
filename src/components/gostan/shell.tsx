'use client'
import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { Brand, Glyph, ThemeSwitch } from './brand'
const destinations = [
  ['/journal', 'Overview', 'squares-four'],
  ['/journal/analytics', 'Analytics', 'chart-bar'],
  ['/journal/history', 'History', 'clock-counter-clockwise'],
  ['/plan', 'Practice Plan', 'map-trifold'],
  ['/settings', 'Settings', 'gear']
] as const
export function Workspace({ title, children }: { title: string; children: React.ReactNode }) {
  const path = usePathname()
  const [compact, setCompact] = useState(false)
  const menu = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const m = matchMedia('(pointer:fine) and (prefers-reduced-motion:no-preference)')
    const move = (e: PointerEvent) => {
      if (!m.matches) return
      el.style.setProperty('--pointer-x', e.clientX + 'px')
      el.style.setProperty('--pointer-y', e.clientY + 'px')
    }
    el.addEventListener('pointermove', move)
    return () => el.removeEventListener('pointermove', move)
  }, [])
  useEffect(() => {
    const mobile = matchMedia('(max-width: 760px)')
    const resize = (e: MediaQueryListEvent) => {
      if (e.matches || !menu.current?.open) return
      menu.current.close()
      canvas.current?.querySelector<HTMLAnchorElement>('.ll-rail a[aria-current="page"]')?.focus()
    }
    mobile.addEventListener('change', resize)
    return () => mobile.removeEventListener('change', resize)
  }, [])
  function links() {
    return (
      <nav aria-label="Workspace">
        {destinations.map(([href, label, icon]) => (
          <Link
            key={href}
            href={href}
            aria-current={path === href ? 'page' : undefined}
            title={label}
            onClick={() => menu.current?.close()}
          >
            <Glyph name={icon} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    )
  }
  return (
    <div className={'ll-product ll-workspace' + (compact ? ' ll-compact' : '')} ref={canvas}>
      <aside className="ll-rail">
        <div className="ll-rail-top">
          <Brand />
          <button
            className="ll-rail-toggle ll-icon-button"
            title={compact ? 'Expand navigation' : 'Collapse navigation'}
            aria-label={compact ? 'Expand navigation' : 'Collapse navigation'}
            onClick={() => setCompact(!compact)}
          >
            <Glyph name="sidebar-simple" />
          </button>
        </div>
        <small className="ll-rail-label">Workspace</small>
        {links()}
        <Link href="/" className="ll-website">
          <Glyph name="arrow-up-right" />
          <span>Gostan Home</span>
        </Link>
      </aside>
      <div className="ll-mobilebar">
        <button
          className="ll-icon-button"
          aria-label="Open workspace navigation"
          aria-haspopup="dialog"
          onClick={(e) => {
            e.currentTarget.focus()
            menu.current?.showModal()
          }}
        >
          <Glyph name="list" />
          Menu
        </button>
        <b>{title}</b>
        {path !== '/settings' && (
          <Link className="ll-mobile-settings" href="/settings">
            Settings
          </Link>
        )}
        <ThemeSwitch />
      </div>
      <dialog
        className="ll-drawer"
        ref={menu}
        aria-label="Workspace navigation"
        onClick={(e) => {
          if (e.target === menu.current) menu.current?.close()
        }}
      >
        <div>
          <Brand />
          <button
            className="ll-icon-button"
            autoFocus
            aria-label="Close workspace navigation"
            onClick={() => menu.current?.close()}
          >
            <Glyph name="x" />
          </button>
        </div>
        {links()}
        <Link href="/">Gostan Home ↗</Link>
      </dialog>
      <section className="ll-reading" aria-label={title}>
        <div className="ll-shell-theme">
          <ThemeSwitch />
        </div>
        {children}
      </section>
    </div>
  )
}

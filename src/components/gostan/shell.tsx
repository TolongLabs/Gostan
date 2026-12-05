'use client'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Brand, Glyph, ThemeSwitch } from './brand'
const destinations = [
  ['/journal', 'Overview', 'squares-four'],
  ['/journal/analytics', 'Analytics', 'chart-bar'],
  ['/journal/history', 'History', 'clock-counter-clockwise'],
  ['/plan', 'Practice Plan', 'map-trifold'],
  ['/settings', 'Settings', 'gear']
] as const
let compactRail = false
const railListeners = new Set<() => void>()
function subscribeRail(listener: () => void) {
  railListeners.add(listener)
  return () => railListeners.delete(listener)
}
function toggleRail() {
  compactRail = !compactRail
  railListeners.forEach((listener) => listener())
}

export function Workspace({ title, children }: { title: string; children: React.ReactNode }) {
  const path = usePathname()
  const compact = useSyncExternalStore(
    subscribeRail,
    () => compactRail,
    () => false
  )
  const [drawerOpen, setDrawerOpen] = useState(false)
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
      if (!e.matches) setDrawerOpen(false)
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
            aria-label={label}
            title={label}
            onClick={() => setDrawerOpen(false)}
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
          <Button
            variant="ghost"
            className="ll-brand ll-rail-toggle"
            title={compact ? 'Expand navigation' : 'Collapse navigation'}
            aria-label={compact ? 'Expand navigation' : 'Collapse navigation'}
            aria-expanded={!compact}
            onClick={toggleRail}
          >
            <span className="ll-rail-glyph" aria-hidden="true">
              <span className="ll-mark" />
              <Glyph name="sidebar-simple" size={24} />
            </span>
            <span className="ll-rail-wordmark">Gostan</span>
          </Button>
        </div>
        <small className="ll-rail-label">Workspace</small>
        {links()}
        <Link href="/" className="ll-website" aria-label="Gostan Home">
          <Glyph name="arrow-up-right" />
          <span>Gostan Home</span>
        </Link>
      </aside>
      <Dialog open={drawerOpen} onOpenChange={setDrawerOpen}>
        <div className="ll-mobilebar">
          <DialogTrigger asChild>
            <Button variant="ghost" className="ll-icon-button" aria-label="Open workspace navigation">
              <Glyph name="list" />
              Menu
            </Button>
          </DialogTrigger>
          <h1>{title}</h1>
          {path !== '/settings' && (
            <Link className="ll-mobile-settings" href="/settings">
              Settings
            </Link>
          )}
          <ThemeSwitch />
        </div>
        <DialogContent
          variant="drawer"
          className="ll-product ll-drawer"
          showCloseButton={false}
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            if (matchMedia('(max-width: 760px)').matches) return
            event.preventDefault()
            canvas.current?.querySelector<HTMLAnchorElement>('.ll-rail a[aria-current="page"]')?.focus()
          }}
        >
          <DialogTitle className="sr-only">Workspace navigation</DialogTitle>
          <div>
            <Brand />
            <DialogClose asChild>
              <Button variant="ghost" className="ll-icon-button" aria-label="Close workspace navigation" autoFocus>
                <Glyph name="x" />
              </Button>
            </DialogClose>
          </div>
          {links()}
          <DialogClose asChild>
            <Link href="/">Gostan Home ↗</Link>
          </DialogClose>
        </DialogContent>
      </Dialog>
      <section
        className={'ll-reading' + (title === 'Create Practice Plan' ? ' ll-plan-prompt' : '')}
        aria-label={title}
      >
        <div className="ll-shell-theme">
          <ThemeSwitch />
        </div>
        {children}
      </section>
    </div>
  )
}

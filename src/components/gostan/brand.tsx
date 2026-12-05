'use client'
import type { CSSProperties } from 'react'
import Link from 'next/link'
import { useTheme } from 'next-themes'
import { useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'
const subscribe = () => () => {}
export function Glyph({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="ll-icon"
      style={
        { '--glyph': 'url("/gostan/last-light/icons/' + name + '.svg")', width: size, height: size } as CSSProperties
      }
    />
  )
}
export function Brand() {
  return (
    <Link href="/" className="ll-brand" aria-label="Gostan home">
      <span className="ll-mark" aria-hidden="true" />
      Gostan
    </Link>
  )
}
export function ThemeSwitch() {
  const { resolvedTheme, setTheme } = useTheme()
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
  const night = hydrated && resolvedTheme === 'dark'
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="ll-icon-button ll-theme"
      aria-label={night ? 'Switch to Day Theme' : 'Switch to Night Theme'}
      title={night ? 'Switch to Day Theme' : 'Switch to Night Theme'}
      onClick={() => setTheme(night ? 'light' : 'dark')}
    >
      <Glyph name={night ? 'sun' : 'moon'} />
    </Button>
  )
}

import type { CSSProperties } from 'react'
import localFont from 'next/font/local'
const geist = localFont({
  src: '../../node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2',
  variable: '--font-geist',
  weight: '100 900',
  display: 'swap'
})
const mono = localFont({
  src: '../../node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2',
  variable: '--font-geist-mono',
  weight: '100 900',
  display: 'swap'
})
const dm = localFont({
  src: '../../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  variable: '--font-dm',
  weight: '100 1000',
  display: 'swap'
})
const brand = localFont({
  src: '../../public/gostan/last-light/unbounded.woff2',
  variable: '--font-unbounded',
  weight: '100 900',
  display: 'swap'
})
export const fontClassName = [geist.variable, mono.variable, dm.variable, brand.variable].join(' ')
export const fontStyle = {
  '--font-app-sans': 'var(--font-geist)',
  '--font-app-heading': 'var(--font-geist)',
  '--font-app-mono': 'var(--font-geist-mono)'
} as CSSProperties

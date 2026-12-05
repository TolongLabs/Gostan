import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { SiteHeader } from '@/components/site-header'
import { ThemeProvider } from '@/components/theme-provider'
import { env } from '@/lib/env'
import { fontClassName, fontStyle } from './fonts'
import './globals.css'
import './last-light.css'

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_APP_URL),
  title: { default: 'Gostan', template: '%s · Gostan' },
  description: 'Practise the parking moment you want to get right in George Town, Penang.',
  icons: {
    icon: [
      {
        url: '/gostan/last-light/gostan-glyph-light.svg',
        media: '(prefers-color-scheme: light)',
        type: 'image/svg+xml'
      },
      {
        url: '/gostan/last-light/gostan-glyph-dark.svg',
        media: '(prefers-color-scheme: dark)',
        type: 'image/svg+xml'
      }
    ]
  }
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#DADED3' },
    { media: '(prefers-color-scheme: dark)', color: '#1D282C' }
  ]
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${fontClassName} h-full`} style={fontStyle} suppressHydrationWarning>
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          <a
            href="#main"
            className="sr-only rounded-lg bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
          >
            Skip to content
          </a>
          <SiteHeader />
          <main id="main" className="app-main mx-auto flex w-full max-w-5xl flex-1 flex-col px-6 py-10">
            {children}
          </main>
        </ThemeProvider>
      </body>
    </html>
  )
}

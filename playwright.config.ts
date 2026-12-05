import { loadEnvConfig } from '@next/env'
import { defineConfig, devices } from '@playwright/test'

loadEnvConfig(process.cwd())

const PORT = Number(process.env.E2E_PORT ?? 3100)
const BASE_URL = `http://localhost:${PORT}`
const isCI = Boolean(process.env.CI)

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    // A first visit starts in the driver's seat. The suite was written from the Training view,
    // so each test starts there unless it clears this (see e2e/camera.spec.ts).
    storageState: {
      cookies: [],
      origins: [
        {
          origin: BASE_URL,
          localStorage: [{ name: 'gostan.settings.v1', value: JSON.stringify({ camera: 'Training' }) }]
        }
      ]
    }
  },
  // Locally the dev server compiles each route on first visit; a slow laptop needs longer than 5s.
  expect: { timeout: isCI ? 5_000 : 20_000 },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // The e2e run gets its own PGlite directory so your dev database is untouched.
    command: isCI
      ? `bun run db:migrate && bun run build && bun run start --port ${PORT}`
      : `bun run db:migrate && bun run dev --port ${PORT}`,
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: !isCI,
    timeout: 240_000,
    env: {
      PGLITE_DATA_DIR: './.data/e2e',
      DATABASE_URL: isCI ? (process.env.E2E_DATABASE_URL ?? '') : '',
      // Never spend real credits in tests: the fake model streams a fixed reply.
      AI_PROVIDER: 'fake',
      BETTER_AUTH_URL: BASE_URL,
      NEXT_PUBLIC_APP_URL: BASE_URL,
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? 'e2e-only-secret-0123456789abcdef0123456789'
    }
  }
})

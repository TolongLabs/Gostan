import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Values every test can rely on. `bun run` loads .env into the environment, so blank out
// anything that would make a test call a paid API or depend on a teammate's local setup.
const TEST_ENV = {
  BETTER_AUTH_SECRET: 'vitest-only-secret-0123456789abcdef0123456789',
  BETTER_AUTH_URL: 'http://localhost:3000',
  NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
  DATABASE_URL: '',
  AI_PROVIDER: 'fake',
  AI_MODEL: '',
  OPENAI_API_KEY: '',
  GOOGLE_GENERATIVE_AI_API_KEY: ''
}

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    env: TEST_ENV,
    // Each createTestDb() boots a fresh PGlite (~100ms idle, seconds on a busy laptop). Fail on bugs, not load.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    projects: [
      {
        extends: true,
        test: { name: 'unit', environment: 'node', include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] }
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['src/**/*.test.tsx'],
          setupFiles: ['src/test/setup-dom.ts']
        }
      }
    ]
  }
})

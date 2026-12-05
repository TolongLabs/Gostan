import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'
import prettier from 'eslint-config-prettier/flat'

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // Formatting is Prettier's job (config lives in the repo root).
  prettier,
  // One seam for AI vendors: everything goes through getModel() in src/lib/ai.ts.
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/lib/ai.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [{ group: ['@ai-sdk/openai', '@ai-sdk/google'], message: 'Use getModel() from @/lib/ai instead.' }]
        }
      ]
    }
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'drizzle/**',
    'public/gostan/live/**',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    '.claude/**',
    '.agents/**',
    '.husky/**',
    '.superpowers/**',
    '.rtk/**'
  ])
])

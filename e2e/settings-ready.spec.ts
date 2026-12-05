import { expect, test } from '@playwright/test'

test('the first available settings choice persists on a slow connection', async ({ page }) => {
  let release = () => {}
  const ready = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/_next/static/**/*.js*', async (route) => {
    await ready
    await route.continue().catch(() => {})
  })
  const language = page.getByLabel('Spoken cue language')
  const camera = page.getByLabel('Starting camera')
  const effects = page.getByRole('switch', { name: 'Driving sounds' })
  const coach = page.getByRole('switch', { name: 'Coach speech' })
  const preview = page.getByRole('button', { name: 'Preview coach voice' })
  try {
    await page.goto('/settings', { waitUntil: 'commit' })
    await expect(language).toBeVisible()
    for (const control of [language, camera, effects, coach, preview]) await expect(control).toBeDisabled()
    await expect(page.getByRole('status').filter({ hasText: 'Loading your preferences' })).toBeVisible()
  } finally {
    release()
  }
  await expect(language).toBeEnabled()
  await language.selectOption('ms')
  await camera.selectOption('Follow')
  await effects.click()
  await page.reload()
  await expect(language).toBeEnabled()
  await expect(language).toHaveValue('ms')
  await expect(camera).toHaveValue('Follow')
  await expect(effects).not.toBeChecked()
  await expect(coach).toBeChecked()
  await expect(preview).toBeEnabled()
})

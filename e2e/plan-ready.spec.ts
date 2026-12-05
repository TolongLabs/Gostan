import { expect, test } from '@playwright/test'

test('the first enabled tap opens the chosen plan even on a slow connection', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/_next/static/**/*.js*', async (route) => {
    await gate
    await route.continue()
  })
  try {
    await page.goto('/plan', { waitUntil: 'commit' })
    await expect(page.getByText('Preparing your practice plan…')).toBeVisible()
    await expect(page.getByRole('textbox')).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Read my note' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Build a drill from my words' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'A car creeps closer' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'I lose my turn marker' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'People walk behind me' })).toBeDisabled()
  } finally {
    release()
  }
  await expect(page.getByRole('textbox')).toBeEnabled()
  await expect(page.getByRole('button', { name: 'I lose my turn marker' })).toBeEnabled()
  await page.getByRole('button', { name: 'I lose my turn marker' }).click()
  const reading = page.getByRole('region', { name: 'Note reading' })
  await expect(reading).toContainText('Without a turn-in marker')
  await expect(page.getByRole('heading', { name: 'Finding Your Turn' })).toBeVisible()
  await expect(page.getByText('Guided Turn')).toBeVisible()
})

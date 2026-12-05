import { expect, test } from '@playwright/test'

test.use({ launchOptions: { args: ['--disable-webgl'] } })

test('session mute silences the live coach and preserves its speech preference', async ({ page }) => {
  await page.goto('/practice')
  await expect(page.getByText('Plan view', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reverse', exact: true })).toBeEnabled()

  // The live voice element exists without connecting to any voice or AI service.
  const voice = page.locator('audio[autoplay]')
  await expect(voice).toBeAttached()
  await expect(voice).toHaveJSProperty('muted', false)

  await page.getByRole('button', { name: 'Mute sound', exact: true }).click()
  await expect(voice).toHaveJSProperty('muted', true)

  await page.getByRole('button', { name: 'Unmute sound', exact: true }).click()
  await expect(voice).toHaveJSProperty('muted', false)

  await page.getByRole('button', { name: 'Simulator settings' }).click()
  const dialog = page.getByRole('dialog', { name: 'Simulator Settings' })
  await dialog.getByRole('switch', { name: 'Coach speech' }).click()
  await dialog.getByRole('button', { name: 'Return to session' }).click()
  await expect(dialog).toBeHidden()

  await page.getByRole('button', { name: 'Mute sound', exact: true }).click()
  await expect(voice).toHaveJSProperty('muted', true)
  await page.getByRole('button', { name: 'Unmute sound', exact: true }).click()
  await expect(voice).toHaveJSProperty('muted', true)

  await expect(page.getByRole('status')).toContainText('Reverse the gold car')
})

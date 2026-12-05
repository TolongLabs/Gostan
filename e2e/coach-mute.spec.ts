import { expect, test } from '@playwright/test'

test('Mute sound also silences live coach replies, and unmute restores them', async ({ page }) => {
  await page.goto('/practice')
  await expect(page.getByRole('button', { name: 'Hold to talk to GostanAI' })).toBeEnabled()
  const coach = page.locator('audio')
  await expect.poll(() => coach.evaluate((a: HTMLAudioElement) => a.muted)).toBe(false)
  await page.getByRole('button', { name: 'Mute sound' }).click()
  await expect.poll(() => coach.evaluate((a: HTMLAudioElement) => a.muted)).toBe(true)
  await page.getByRole('button', { name: 'Unmute sound' }).click()
  await expect.poll(() => coach.evaluate((a: HTMLAudioElement) => a.muted)).toBe(false)
})

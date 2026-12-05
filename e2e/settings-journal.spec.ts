import { expect, test } from '@playwright/test'

test('a learner mutes a playing Malay cue without muting driving sounds', async ({ page }) => {
  // Observe the real audio element. Playback still uses the browser decoder and the shipped MP3.
  await page.addInitScript(() => {
    const original = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      Object.assign(window, { lastCoachClip: this })
      return original.call(this)
    }
  })
  await page.goto('/settings')
  const voice = page.getByRole('switch', { name: 'Coach speech' })
  const effects = page.getByRole('switch', { name: 'Driving sounds' })
  await page.getByLabel('Spoken cue language').selectOption('ms')
  await page.getByLabel('Starting camera').selectOption('Follow')
  await page.getByRole('button', { name: 'Preview coach voice' }).click()
  const clip = () =>
    page.evaluate(() => {
      const audio = (window as Window & { lastCoachClip?: HTMLMediaElement }).lastCoachClip
      return { paused: audio?.paused, src: audio?.currentSrc }
    })
  await expect.poll(clip).toEqual({ paused: false, src: expect.stringContaining('turn-ms.mp3') })
  await voice.click()
  await expect.poll(async () => (await clip()).paused).toBe(true)
  await expect(effects).toBeChecked()
  await page.reload()
  await expect(voice).not.toBeChecked()
  await expect(effects).toBeChecked()
  await expect(page.getByLabel('Spoken cue language')).toHaveValue('ms')
  await expect(page.getByLabel('Starting camera')).toHaveValue('Follow')
  await page.getByRole('link', { name: /Open the simulator/ }).click()
  await expect(page.getByRole('button', { name: 'Unmute coach voice' })).toBeVisible()
  await expect(page.getByRole('status')).toContainText('Reverse the gold car')
  await page.getByRole('button', { name: 'Simulator settings' }).click()
  const dialog = page.getByRole('dialog', { name: 'Simulator Settings' })
  await dialog.getByRole('switch', { name: 'Driving sounds' }).click()
  await dialog.getByRole('switch', { name: 'Coach speech' }).click()
  await dialog.getByRole('button', { name: 'Return to session' }).click()
  await expect(page.getByRole('button', { name: 'Mute coach voice' })).toBeVisible()
  await page.goto('/settings')
  await expect(voice).toBeChecked()
  await expect(effects).not.toBeChecked()
})

test('journal counts a personal replay once, excludes the example and survives reload', async ({ page }) => {
  await page.goto('/journal/history')
  await expect(page.getByRole('heading', { name: 'No Sessions Yet' })).toBeVisible()
  await page.goto('/practice')
  const example = page.getByRole('button', { name: 'Watch an example correction' })
  await example.click()
  await page.getByRole('link', { name: /View Session History/ }).click()
  await expect(page.getByRole('heading', { name: 'No Sessions Yet' })).toBeVisible()
  await page.goto('/practice')
  await expect(page.getByRole('button', { name: 'Reverse', exact: true })).toBeEnabled()
  await page.keyboard.down('s')
  try {
    await expect(page.getByRole('button', { name: 'Review my attempt' })).toBeEnabled()
  } finally {
    await page.keyboard.up('s')
  }
  await page.getByRole('button', { name: 'Review my attempt' }).click()
  await page.getByRole('button', { name: 'Back to street' }).click()
  await page.getByRole('button', { name: 'Review my attempt' }).click()
  await page.getByRole('link', { name: /View Session History/ }).click()
  await expect(page).toHaveURL(/\/journal\/history$/)
  await page.reload()
  await expect(page.getByText('1 session', { exact: true })).toBeVisible()
  await expect(page.getByText('Unfinished attempt')).toBeVisible()
  await page.goto('/journal/analytics')
  await expect(page.getByText('One Attempt Recorded')).toBeVisible()
  await page.goto('/journal/history')
  await page.getByRole('button', { name: 'Clear history' }).click()
  await page.getByRole('button', { name: 'Keep history' }).click()
  await expect(page.getByText('1 session', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Clear history' }).click()
  await page.getByRole('button', { name: 'Clear attempts' }).click()
  await expect(page.getByRole('heading', { name: 'No Sessions Yet' })).toBeVisible()
})

test('mobile navigation and theme preserve the learner’s plan in the current tab', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.goto('/plan')
  const note = 'A waiting car is fine. I lose my marker.'
  await page.getByRole('textbox').fill(note)
  await page.getByRole('button', { name: 'Switch to Night Theme' }).click()
  await expect(page.getByRole('textbox')).toHaveValue(note)
  await page.getByRole('button', { name: 'Open workspace navigation' }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Simulator Settings' })).toBeVisible()
  await page.getByRole('button', { name: 'Open workspace navigation' }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Practice Plan' }).click()
  await expect(page.getByRole('textbox')).toHaveValue(note)
  await page.getByRole('button', { name: 'I lose my turn marker' }).click()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Note reading' })).toContainText('Without a turn-in marker')
  await expect(page.getByRole('button', { name: 'Switch to Day Theme' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

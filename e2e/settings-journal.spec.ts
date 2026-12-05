import { expect, test } from '@playwright/test'

for (const viewport of [
  { name: 'mobile', width: 320, height: 844 },
  { name: 'desktop', width: 1280, height: 800 }
]) {
  test(`guest pages link directly to Settings on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    const effects = page.getByRole('switch', { name: 'Driving sounds' })

    for (const path of ['/', '/plan', '/journal']) {
      await page.goto(path)
      const navigation =
        path === '/'
          ? page.locator('.ll-mast')
          : viewport.name === 'mobile'
            ? page.locator('.ll-mobilebar')
            : page.getByRole('navigation', { name: 'Workspace', exact: true })
      const settings = navigation.getByRole('link', { name: 'Settings', exact: true })
      await expect(settings).toBeVisible()

      if (viewport.name === 'mobile') {
        await expect(navigation).toBeInViewport({ ratio: 1 })
        await expect(settings).toBeInViewport({ ratio: 1 })
        await expect(navigation.getByRole('button', { name: /Switch to (Day|Night) Theme/ })).toBeInViewport({
          ratio: 1
        })
        if (path === '/') {
          await expect(navigation.getByRole('link', { name: 'Gostan home' })).toBeInViewport({ ratio: 1 })
          await expect(navigation.getByRole('link', { name: /Journal/ })).toBeInViewport({ ratio: 1 })
        } else {
          await expect(navigation.getByRole('button', { name: 'Open workspace navigation' })).toBeInViewport({
            ratio: 1
          })
          await expect(page.getByRole('dialog', { name: 'Workspace navigation' })).toBeHidden()
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
      }

      await settings.click()
      await expect(page).toHaveURL(/\/settings$/)
      await expect(page.getByRole('heading', { name: 'Simulator Settings' })).toBeVisible()
      await expect(effects).toBeVisible()
      if (path === '/') {
        await expect(effects).toBeChecked()
        await effects.click()
      }
      await expect(effects).not.toBeChecked()
      if (path === '/') {
        if (viewport.name === 'mobile') await page.getByRole('button', { name: 'Open workspace navigation' }).click()
        await page.getByRole('link', { name: 'Gostan home', exact: true }).first().click()
        await expect(page).toHaveURL(/\/$/)
        await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
      }
    }
  })
}

test('settings opens over an illustrated example without leaving the debrief', async ({ page }) => {
  await page.goto('/practice')
  await page.getByRole('button', { name: 'Watch an example correction' }).click()
  const debrief = page.getByRole('region', { name: 'Attempt debrief' })
  await expect(debrief.getByRole('heading', { name: 'Example attempt' })).toBeVisible()
  await debrief.getByRole('button', { name: 'Settings', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Simulator Settings' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('switch', { name: 'Coach speech' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Return to session' }).click()
  await expect(dialog).toBeHidden()
  await expect(debrief.getByRole('heading', { name: 'Example attempt' })).toBeVisible()
  await expect(debrief.getByLabel('Overhead replay of a clean park')).toBeVisible()
  const retry = debrief.getByRole('button', { name: 'Retry this step' })
  await expect(retry).toBeVisible()
  await expect(retry).toBeEnabled()
})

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
  const language = page.getByRole('combobox', { name: 'Spoken cue language' })
  await language.click()
  await page.getByRole('option', { name: 'Bahasa Melayu' }).click()
  const camera = page.getByRole('combobox', { name: 'Starting camera' })
  await camera.click()
  await page.getByRole('option', { name: 'Follow' }).click()
  await page.getByRole('button', { name: 'Preview coach voice' }).click()
  const clip = () =>
    page.evaluate(() => {
      const audio = (window as Window & { lastCoachClip?: HTMLMediaElement }).lastCoachClip
      return { paused: audio?.paused, src: audio?.currentSrc }
    })
  await expect.poll(clip).toEqual({ paused: false, src: expect.stringContaining('turn-ms.mp3') })
  await page.getByText('Coach speech', { exact: true }).click()
  await expect.poll(async () => (await clip()).paused).toBe(true)
  await expect(effects).toBeChecked()
  await page.reload()
  await expect(voice).not.toBeChecked()
  await expect(effects).toBeChecked()
  await expect(language).toHaveText('Bahasa Melayu')
  await expect(camera).toHaveText('Follow')
  await page.getByRole('link', { name: /Open the simulator/ }).click()
  await expect(page.getByRole('button', { name: 'Unmute coach voice' })).toBeVisible()
  await expect(page.getByRole('status')).toContainText('Reverse the gold car')
  await page.getByRole('button', { name: 'Simulator settings' }).click()
  const dialog = page.getByRole('dialog', { name: 'Simulator Settings' })
  const dialogLanguage = dialog.getByRole('combobox', { name: 'Spoken cue language' })
  const preview = dialog.getByRole('button', { name: 'Preview coach voice' })
  await expect(dialogLanguage).toHaveText('Bahasa Melayu')
  await expect(dialog.getByRole('combobox', { name: 'Starting camera' })).toHaveText('Follow')
  await expect(preview).toBeDisabled()
  await dialogLanguage.click()
  await expect(dialog.getByRole('option', { name: 'Bahasa Melayu' })).toHaveAttribute('aria-selected', 'true')
  await dialog.getByRole('option', { name: 'English' }).click()
  await expect(dialogLanguage).toHaveText('English')
  await dialogLanguage.click()
  await dialog.getByRole('option', { name: 'Bahasa Melayu' }).click()
  await expect(dialogLanguage).toHaveText('Bahasa Melayu')
  await dialog.getByRole('switch', { name: 'Driving sounds' }).click()
  await dialog.getByRole('switch', { name: 'Coach speech' }).click()
  await expect(preview).toBeEnabled()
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
  const debrief = page.getByRole('region', { name: 'Attempt debrief' })
  await expect(debrief.getByRole('heading', { name: 'Park Incomplete' })).toBeVisible()
  const retry = debrief.getByRole('button', { name: 'Retry this step' })
  const details = debrief.locator('details')
  await expect(retry).toBeVisible()
  expect(
    await retry.evaluate(
      (button) =>
        button.getBoundingClientRect().bottom <=
        document.querySelector('canvas[aria-label*="Overhead replay"]')!.getBoundingClientRect().top
    )
  ).toBe(true)
  await expect(details).not.toHaveAttribute('open', '')
  await debrief.getByText('Compare this attempt', { exact: true }).click()
  await expect(details.getByText('This attempt', { exact: true })).toBeVisible()
  await expect(debrief).toContainText('0 kerb touches')
  await expect(debrief).toContainText('Finish reversing into the marked bay without contact to unlock step 2')
  await expect(debrief.getByRole('button', { name: /Advance/ })).toHaveCount(0)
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

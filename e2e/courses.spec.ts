import { expect, test } from '@playwright/test'

test.use({ launchOptions: { args: ['--disable-webgl'] } })

test('the hero fills the window and the coastal fade honours reduced motion', async ({ page }) => {
  await page.goto('/')
  const hero = page.locator('.ll-hero')
  for (const [width, height] of [
    [3440, 1440],
    [1366, 768],
    [820, 1180],
    [390, 844],
    [844, 390],
    [320, 568]
  ]) {
    await page.setViewportSize({ width, height })
    const { width: w, height: h } = (await hero.boundingBox())!
    expect(w).toBe(width)
    expect(h).toBe(height)
    const title = (await hero.getByRole('heading').boundingBox())!
    expect(title.x + title.width).toBeLessThanOrEqual(width)
    expect(title.y + title.height).toBeLessThanOrEqual(height)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  const mistScale = () => hero.evaluate((el) => new DOMMatrix(getComputedStyle(el, '::after').transform).d)
  const still = await mistScale()
  await page.evaluate(() => scrollTo(0, innerHeight * 0.5))
  await expect.poll(mistScale).toBeGreaterThan(still)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const quiet = await mistScale()
  await page.evaluate(() => scrollTo(0, 0))
  await expect.poll(mistScale).toBe(quiet)
  await page.getByRole('link', { name: 'Explore the drill' }).click()
  await expect(page.getByRole('link', { name: 'Try the parking drill' })).toBeInViewport()
})

test.describe('course and vehicle selection', () => {
  test.use({ reducedMotion: 'reduce' })

  test('a learner selects the sedan, reverse parks it and resumes the same course from the journal', async ({
    page
  }) => {
    test.setTimeout(90000)
    await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
    await page.goto('/plan')
    await page.getByRole('button', { name: 'I lose my turn marker' }).click()
    await page.getByRole('radio', { name: 'Reverse Bay Parking' }).check()
    await page.getByLabel('Practice Vehicle').selectOption('sedan')
    await page.getByRole('button', { name: 'Start practice' }).click()
    await expect(page.getByText('Plan view', { exact: true })).toBeVisible()
    await expect(page.getByRole('status')).toContainText('blue sedan')
    await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
    await page.getByRole('button', { name: 'Reset attempt' }).evaluate((el: HTMLButtonElement) => el.click())
    await page.clock.runFor(160)
    await page.keyboard.down('s')
    await page.clock.runFor(168)
    await page.keyboard.down('a')
    await page.clock.runFor(4000)
    await page.keyboard.up('a')
    await page.clock.runFor(2300)
    await page.keyboard.up('s')
    const review = page.getByRole('region', { name: 'Attempt debrief' })
    await expect(review).toContainText('Parked in the bay.')
    await expect(review).toContainText('Reverse Bay Parking · Compact Sedan')
    await expect(review).toContainText('0 kerb touches')
    await page.clock.resume()
    await review.getByRole('link', { name: /View Session History/ }).click()
    await expect(page).toHaveURL(/\/journal\/history$/)
    await expect(page.getByRole('listitem').filter({ hasText: 'Reverse Bay Parking · Compact Sedan' })).toBeVisible()
    await page.goto('/journal')
    await page.getByRole('link', { name: /Current Practice/ }).click()
    const setupTab = page.getByRole('button', { name: 'Setup', exact: true })
    await setupTab.click()
    await expect(page.getByRole('radio', { name: 'Reverse Bay Parking' })).toBeChecked()
    await expect(page.getByLabel('Practice Vehicle')).toHaveValue('sedan')
    await page.keyboard.press('Escape')
    await expect(page.getByText('Practice Step 2 of 3')).toBeVisible()
    await expect(page.getByText('Plan view', { exact: true })).toBeVisible()
    const street = page.getByLabel(/Reverse Bay Parking\. Drive the Compact Sedan/)
    const reviewAttempt = page.getByRole('button', { name: 'Review my attempt', includeHidden: true })
    const drive = page.getByRole('button', { name: 'Drive this setup' })
    const keep = page.getByRole('button', { name: 'Keep current setup' })
    const currentUrl = page.url()
    await street.focus()
    await page.keyboard.down('w')
    try {
      await expect(reviewAttempt).toBeEnabled()
    } finally {
      await page.keyboard.up('w')
      await page.keyboard.press(' ')
    }
    await setupTab.click()
    await page.getByLabel('Practice Vehicle').selectOption('mpv')
    await expect(page.getByText('Practice Step 2 of 3')).toBeVisible()
    await expect(reviewAttempt).toBeEnabled()
    await page.getByRole('radio', { name: 'Parallel Parking' }).check()
    await expect(drive).toHaveAccessibleDescription('Changing setup starts step 1 and ends your current attempt.')
    await expect(page.getByText('Practice Step 2 of 3')).toBeVisible()
    await expect(reviewAttempt).toBeEnabled()
    await expect(street).toBeVisible()
    await expect(page).toHaveURL(currentUrl)
    await keep.click()
    await expect(page.getByRole('radio', { name: 'Reverse Bay Parking' })).toBeChecked()
    await expect(page.getByLabel('Practice Vehicle')).toHaveValue('sedan')
    await expect(keep).not.toBeVisible()
    await expect(page.getByText('Practice Step 2 of 3')).toBeVisible()
    await expect(reviewAttempt).toBeEnabled()

    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'GostanAI coach controls' }).hover()
    await page.getByRole('button', { name: 'Pause session' }).click()
    await expect(page.getByText('Session paused')).toBeVisible()
    await setupTab.click()
    await drive.click()
    await expect(street).toBeFocused()
    await expect(page.getByText('Session paused')).toBeHidden()
    await expect(page.getByText('Practice Step 2 of 3')).toBeVisible()
    await expect(reviewAttempt).toBeEnabled()
    await expect(page).toHaveURL(currentUrl)

    await setupTab.click()
    await page.getByRole('radio', { name: 'Parallel Parking' }).check()
    await page.getByLabel('Practice Vehicle').selectOption('mpv')
    await drive.click()
    await expect(page.getByText('Practice Step 1 of 3')).toBeVisible()
    await expect(reviewAttempt).toBeDisabled()
    await expect(page.getByText('Plan view', { exact: true })).toBeVisible()
    await expect(page.getByText('Session paused')).toBeHidden()
    await page.getByRole('button', { name: 'Open course map' }).click()
    await expect(page.getByRole('img', { name: 'Course map showing your Family MPV', exact: false })).toBeVisible()
    await page.getByRole('button', { name: 'Close course map' }).click()
    await page.reload()
    await expect(page.getByText('Practice Step 1 of 3')).toBeVisible()
    await setupTab.click()
    await expect(page.getByRole('radio', { name: 'Parallel Parking' })).toBeChecked()
    await expect(page.getByLabel('Practice Vehicle')).toHaveValue('mpv')
  })
})

// Speed builds up over about 0.45 s, so the parallel runs reverse straight about 0.3 s longer.
const parkingRuns = [
  { course: 'parallel', vehicle: 'mpv', name: 'Family MPV', align: 432, turn: 1728, counter: 1936 },
  { course: 'reverse-bay', vehicle: 'mpv', name: 'Family MPV', align: 64, turn: 4160, counter: 0 },
  { course: 'parallel', vehicle: 'sedan', name: 'Compact Sedan', align: 464, turn: 1728, counter: 1856 },
  { course: 'reverse-bay', vehicle: 'myvi', name: 'Perodua Myvi 1.5 AV', align: 352, turn: 3776, counter: 0 }
]
for (const { course, vehicle, name, align, turn, counter } of parkingRuns) {
  test(name + ' parks cleanly on ' + course + ' after consulting the course map', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
    await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
    await page.goto('/practice?ladder=marker&course=' + course + '&vehicle=' + vehicle)
    await expect(page.getByText('Plan view', { exact: true })).toBeVisible()
    const press = (name: string) =>
      page.getByRole('button', { name, exact: true }).evaluate((el: HTMLButtonElement) => el.click())
    const map = page.getByRole('dialog', { name: 'Course Map' })
    // P is the pause key; the Pause bubble stays closed until the portrait is opened.
    await page.keyboard.press('p')
    await press('Open course map')
    await expect(map.getByRole('img', { name: 'Course map showing your ' + name, exact: false })).toBeVisible()
    await expect(map).toContainText('72 m practice area')
    const start = await map.locator('strong').innerText()
    await page.keyboard.down('w')
    await page.clock.runFor(240)
    await page.keyboard.up('w')
    await press('Close course map')
    await page.clock.runFor(32)
    await expect(page.getByText('Session paused')).toBeVisible()
    await press('Open course map')
    await expect(map.locator('strong')).toHaveText(start)
    await press('Return to session')
    await page.clock.runFor(32)
    await page.keyboard.press('p')
    await page.clock.runFor(160)
    await page.keyboard.down('s')
    await page.clock.runFor(align)
    await page.keyboard.down('a')
    await page.clock.runFor(turn)
    await page.keyboard.up('a')
    if (counter) {
      await page.keyboard.down('d')
      await page.clock.runFor(counter)
      await page.keyboard.up('d')
    }
    await page.clock.runFor(course === 'parallel' ? 800 : 2300)
    await page.keyboard.up('s')
    const review = page.getByRole('region', { name: 'Attempt debrief' })
    await expect(review).toContainText('Parked in the bay.')
    await expect(review).toContainText(name)
    await expect(review).toContainText('0 kerb touches')
  })
}

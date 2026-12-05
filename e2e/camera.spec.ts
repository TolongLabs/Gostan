import { expect, test } from '@playwright/test'
test.use({
  launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  reducedMotion: 'reduce',
  viewport: { width: 740, height: 660 }
})

test('switching to Follow preserves the same personal turn and keeps it drivable', async ({ page }) => {
  test.setTimeout(90000)
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  await page.goto('/practice')
  await expect(page.getByText('Street view', { exact: true })).toBeVisible()
  const press = (name: string) =>
    page.getByRole('button', { name, exact: true }).evaluate((el: HTMLButtonElement) => el.click())
  const review = page.getByRole('region', { name: 'Attempt debrief' })
  async function snapshot() {
    await press('Review my attempt')
    await expect(review).toContainText('0 kerb touches')
    await expect(review).toContainText('Attempt ended before parking.')
    await page.clock.runFor(64)
    const pixels = await review.locator('canvas').evaluate((el: HTMLCanvasElement) => el.toDataURL())
    await press('Back to street')
    return pixels
  }
  await press('Reset attempt')
  await page.clock.runFor(160)
  await page.keyboard.down('s')
  await page.clock.runFor(144)
  await page.keyboard.down('a')
  await page.clock.runFor(320)
  await page.keyboard.up('a')
  await page.keyboard.up('s')
  const training = await snapshot()
  // The clock is stopped at the same driven pose. Change perspective with input
  // down, before another simulation tick, and compare the recorded path itself.
  await page.keyboard.down('s')
  await page.keyboard.down('a')
  await press('View: Training')
  await expect(page.getByText('Rear view', { exact: true })).toBeVisible()
  await page.keyboard.up('a')
  await page.keyboard.up('s')
  expect(await snapshot()).toBe(training)
  await page.keyboard.down('s')
  await page.clock.runFor(320)
  await page.keyboard.up('s')
  expect(await snapshot()).not.toBe(training)
})

test('the full-course map locates the driven MPV in the 3D market court', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  await page.goto('/practice?course=reverse-bay&vehicle=mpv')
  await expect(page.getByText('Street view', { exact: true })).toBeVisible()
  const press = (name: string) =>
    page.getByRole('button', { name, exact: true }).evaluate((el: HTMLButtonElement) => el.click())
  const map = page.getByRole('dialog', { name: 'Course Map' })
  await press('View: Training')
  await page.clock.runFor(48)
  await expect(page.getByText('Rear view', { exact: true })).toBeVisible()
  await press('Open course map')
  await expect(map).toContainText('8.5 m')
  await press('Return to session')
  await page.clock.runFor(48)
  await page.keyboard.down('ArrowUp')
  await page.clock.runFor(640)
  await page.keyboard.up('ArrowUp')
  await press('Open course map')
  const currentDistance = parseFloat(await map.locator('strong').innerText())
  expect(currentDistance).toBeGreaterThan(9)
  await page.keyboard.down('ArrowUp')
  await page.clock.runFor(240)
  await page.keyboard.up('ArrowUp')
  await press('Close course map')
  await page.clock.runFor(64)
  await press('Open course map')
  await expect(map.locator('strong')).toHaveText(currentDistance.toFixed(1) + ' m')
  await page.keyboard.press('Escape')
  await page.clock.runFor(64)
  await expect(page.getByRole('button', { name: 'Pause session' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Review my attempt' })).toBeEnabled()
})

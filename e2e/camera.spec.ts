import { expect, test, type Page } from '@playwright/test'

// The top bar ends with pairing, then the View button flush top right, in every view.
async function topRight(page: Page, view: string) {
  const pairing = page.getByRole('link', { name: 'Keyboard ready' })
  await expect(pairing).toBeVisible()
  const button = (await page.getByRole('button', { name: view, exact: true }).boundingBox())!
  const pair = (await pairing.boundingBox())!
  expect(page.viewportSize()!.width - (button.x + button.width)).toBeLessThanOrEqual(24)
  expect(button.x - (pair.x + pair.width)).toBeGreaterThanOrEqual(0)
  expect(button.x - (pair.x + pair.width)).toBeLessThanOrEqual(12)
  expect(Math.abs(button.y - pair.y)).toBeLessThanOrEqual(6)
}
test.use({
  launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  reducedMotion: 'reduce',
  viewport: { width: 740, height: 660 }
})

test.describe('a first visit with no saved settings', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test("starts in the driver's seat", async ({ page }) => {
    test.setTimeout(90000)
    await page.goto('/practice')
    // The first frame builds the cockpit and its mirrors, which is slow on CI's software renderer.
    await expect(page.getByText('Street view', { exact: true })).toBeVisible({ timeout: 30000 })
    await expect(page.getByRole('button', { name: "View: Driver's Seat", exact: true })).toBeVisible()
    await expect(page.getByText('Hold Q or E to look', { exact: false })).toBeVisible()
  })
})

test("switching to Follow or the driver's seat preserves the same turn and keeps it drivable", async ({ page }) => {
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
  await press('View: Follow')
  await expect(page.getByRole('button', { name: "View: Driver's Seat", exact: true })).toBeVisible()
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
  // Speed builds up over about 0.45 s before the car covers the half metre.
  await page.clock.runFor(960)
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
  await expect(page.getByText('Session paused')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Review my attempt' })).toBeEnabled()
})

test("the driver's seat view turns the cockpit wheel with the steering keys", async ({ page }) => {
  test.setTimeout(90000)
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  await page.goto('/practice')
  await expect(page.getByText('Street view', { exact: true })).toBeVisible()
  const press = (name: string) =>
    page.getByRole('button', { name, exact: true }).evaluate((el: HTMLButtonElement) => el.click())
  await topRight(page, 'View: Training')
  await press('View: Training')
  await press('View: Follow')
  await expect(page.getByRole('button', { name: "View: Driver's Seat", exact: true })).toBeVisible()
  // The seat clears the street: the coach portrait, the view switch, the brake and the way out stay; the cockpit
  // mirrors replace the overview. The coach's bubbles stay closed until the portrait is opened.
  await expect(page.getByText('Rear view', { exact: true })).toBeHidden()
  await expect(page.getByTestId('steering-wheel')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Pause session' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Open course map' })).toBeHidden()
  // Pairing and the View button stay flush top right, not stranded where the hidden tools were.
  await topRight(page, "View: Driver's Seat")
  await expect(page.getByRole('button', { name: 'GostanAI coach controls' })).toBeVisible()
  await expect(page.getByText('WASD or arrows · Space to brake', { exact: false })).toBeVisible()
  const canvas = page.locator('div[tabindex="0"] canvas')
  await page.clock.runFor(64)
  await expect(canvas).toHaveAttribute('data-wheel', '0')
  await page.locator('[aria-label*="Drive the"]').focus()
  await page.keyboard.down('a')
  await page.clock.runFor(320)
  await page.keyboard.up('a')
  await page.clock.runFor(32)
  expect(Number(await canvas.getAttribute('data-wheel'))).toBeLessThan(-100)
  await page.screenshot({ path: 'test-results/driver-seat.png' })
  await press("View: Driver's Seat")
  await expect(page.getByRole('button', { name: 'View: Training', exact: true })).toBeVisible()
})

test("holding E in the driver's seat turns the view without moving the car", async ({ page }) => {
  // The seated view also draws the cockpit and its mirrors, which is slow on CI's software renderer.
  test.setTimeout(90000)
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  await page.goto('/practice')
  await expect(page.getByText('Street view', { exact: true })).toBeVisible()
  const press = (name: string) =>
    page.getByRole('button', { name, exact: true }).evaluate((el: HTMLButtonElement) => el.click())
  await press('View: Training')
  await press('View: Follow')
  await expect(page.getByText('Hold Q or E to look', { exact: false })).toBeVisible()
  const canvas = page.locator('div[tabindex="0"] canvas')
  await page.clock.runFor(96)
  const ahead = await canvas.screenshot()
  await page.locator('[aria-label*="Drive the"]').focus()
  await page.keyboard.down('e')
  await page.clock.runFor(480)
  expect((await canvas.screenshot()).equals(ahead)).toBe(false)
  await page.keyboard.up('e')
  await page.clock.runFor(960)
  await page.screenshot({ path: 'test-results/driver-look.png' })
})

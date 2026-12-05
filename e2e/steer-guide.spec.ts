import { expect, test, type Page } from '@playwright/test'
test.use({
  launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  reducedMotion: 'reduce',
  viewport: { width: 1440, height: 900 },
  // A first visit starts in the driver's seat.
  storageState: { cookies: [], origins: [] }
})

async function seat(page: Page, url: string) {
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  await page.goto(url)
  await expect(page.getByText('Street view', { exact: true })).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('button', { name: "View: Driver's Seat", exact: true })).toBeVisible()
  await page.clock.runFor(64)
}

test("the driver's seat shows the wheel angle and, with the auto cue, what to do next", async ({ page }) => {
  test.setTimeout(90000)
  await seat(page, '/practice?ladder=marker&step=1')
  const degrees = page.getByTestId('wheel-degrees')
  const instruction = page.getByTestId('steer-instruction')
  await expect(degrees).toHaveText('Wheel straight')
  await expect(instruction).toHaveText('Reverse straight · turn in at the marker')
  await page.locator('[aria-label*="Drive the"]').focus()
  await page.keyboard.down('a')
  await page.clock.runFor(320)
  await page.keyboard.up('a')
  await page.clock.runFor(32)
  await expect(degrees).toHaveText(/^Wheel \d+° left$/)
  expect(Number(await degrees.getAttribute('data-degrees'))).toBeLessThan(-300)
  await page.screenshot({ path: 'test-results/guide-1440.png' })
  await page.setViewportSize({ width: 844, height: 390 })
  await page.clock.runFor(64)
  await page.screenshot({ path: 'test-results/guide-844.png' })
})

test('the default drill guides a beginner from the first frame', async ({ page }) => {
  test.setTimeout(90000)
  await seat(page, '/practice')
  await expect(page.getByTestId('wheel-degrees')).toHaveText('Wheel straight')
  await expect(page.getByTestId('steer-instruction')).toHaveText('Reverse straight · turn in at the marker')
})

test('the hardest marker step keeps the wheel angle but hides the instruction', async ({ page }) => {
  test.setTimeout(90000)
  await seat(page, '/practice?ladder=marker&step=3')
  await expect(page.getByTestId('wheel-degrees')).toHaveText('Wheel straight')
  await expect(page.getByTestId('steer-instruction')).toBeHidden()
  await page.locator('[aria-label*="Drive the"]').focus()
  await page.keyboard.down('a')
  await page.clock.runFor(160)
  await page.keyboard.up('a')
  await page.clock.runFor(32)
  await expect(page.getByTestId('wheel-degrees')).toContainText('° left')
  await expect(page.getByTestId('steer-instruction')).toBeHidden()
})

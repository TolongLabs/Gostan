import { expect, test } from '@playwright/test'
test.use({
  launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  reducedMotion: 'reduce'
})

test('a note about people behind the car builds the pedestrian drill', async ({ page }) => {
  await page.goto('/plan')
  await page.getByRole('button', { name: /People walk behind me/ }).click()
  const reading = page.getByRole('region', { name: 'Note reading' })
  await expect(reading).toContainText('people walk behind the car while I reverse')
  await expect(reading).toContainText('People Behind You')
  await expect(reading).toContainText('One Person Crossing')
  await reading.getByRole('button', { name: 'Start practice' }).click()
  await expect(page.getByText('1 person crossing behind')).toBeVisible()
})

test('reversing straight into a crossing person stops the car and counts it', async ({ page }) => {
  test.setTimeout(90000)
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  await page.goto('/practice?ladder=pedestrian&step=1')
  await expect(page.getByText('Street view', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Reset attempt', exact: true }).evaluate((el: HTMLButtonElement) => el.click())
  await page.clock.runFor(1000)
  await expect(page.getByRole('status')).toHaveText('Someone is crossing behind the car. Wait before you reverse.')
  await page.screenshot({ path: 'test-results/pedestrian-crossing.png' })
  await page.locator('[aria-label*="Drive the"]').focus()
  await page.keyboard.down('s')
  await page.clock.runFor(3000)
  await expect(page.getByRole('status')).toHaveText('You reversed into someone crossing. Stop and review.')
  await page.keyboard.up('s')
  await page.clock.runFor(200)
  const review = page.getByRole('region', { name: 'Attempt debrief' })
  await expect(review).toBeVisible()
  await expect(review).toContainText('people cross behind the car')
  await expect(review).toContainText('wait until everyone has crossed before reversing')
})

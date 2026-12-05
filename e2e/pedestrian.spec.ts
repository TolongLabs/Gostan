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

test('a person who has crossed walks away along the pavement instead of waiting in the bay', async ({ page }) => {
  test.setTimeout(90000)
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  await page.goto('/practice?ladder=pedestrian&step=1')
  await expect(page.getByText('Street view', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Reset attempt', exact: true }).evaluate((el: HTMLButtonElement) => el.click())
  await page.clock.runFor(1000)
  await expect(page.getByRole('status')).toHaveText('Someone is crossing behind the car. Wait before you reverse.')
  for (let i = 0; i < 20; i++) {
    await page.clock.runFor(500)
    if ((await page.getByRole('status').textContent()) === 'The road behind is clear.') break
  }
  await expect(page.getByRole('status')).toHaveText('The road behind is clear.')
  await page.clock.runFor(1500)
  const walkers = async () =>
    JSON.parse((await page.locator('canvas').first().getAttribute('data-walkers')) ?? '[]') as [number, number][]
  // The parallel bay spans x -3.15..3.15 and z 0.65..2.75; the near pavement starts at z 2.8.
  const shown = await walkers()
  expect(shown.length).toBe(1)
  for (const [x, z] of shown) expect(z > 2.8 || Math.abs(x) > 3.6).toBe(true)
  // The figure keeps walking: it is not frozen where it stopped crossing.
  await page.clock.runFor(1000)
  expect(await walkers()).not.toEqual(shown)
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
  await expect(page.getByRole('status')).toHaveText('You hit a person crossing. Stop and check the path before moving.')
  await page.keyboard.up('s')
  await page.clock.runFor(200)
  const review = page.getByRole('region', { name: 'Attempt debrief' })
  await expect(review).toBeHidden()
  const warning = page.getByRole('region', { name: 'Collision warning' })
  await expect(warning).toContainText('1 hit this run.')
  await expect(warning).toContainText('Stop and check the path')
  await page.getByRole('button', { name: 'End and review' }).click()
  await expect(review).toBeVisible()
  await expect(review).toContainText('people cross behind the car')
  await expect(review).toContainText('wait until everyone has crossed before reversing')
})

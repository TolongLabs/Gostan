import { expect, test, type Page } from '@playwright/test'

// The plan view drives the same simulation without a GPU.
test.use({ launchOptions: { args: ['--disable-webgl'] } })

const shots = process.env.HILL_SHOTS

// About 7.5 s of full drive brings the Myvi's front to about 30 cm short of the STOP line; the brake stops it there.
async function driveToTheLine(page: Page) {
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  await page.goto('/practice?course=range-hill')
  await expect(page.getByText('Plan view', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Hill Start' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Practice controls' })).toContainText('JPJ-style training range')
  await page.keyboard.down('w')
  await page.clock.runFor(7550)
  await page.keyboard.up('w')
  await page.keyboard.down(' ')
  await page.clock.runFor(1600)
  await expect(page.getByText('Held at the STOP line. Move off without rolling back.').first()).toBeVisible()
  if (shots) await page.screenshot({ path: shots + '/hill-held-at-line.png' })
}

test('the hill start holds at the STOP line and moves off without rolling back', async ({ page }) => {
  test.setTimeout(150000)
  await driveToTheLine(page)
  // Accelerator first, then release the brake: no roll-back.
  await page.keyboard.down('w')
  await page.keyboard.up(' ')
  await page.clock.runFor(9000)
  await page.keyboard.up('w')
  const review = page.getByRole('region', { name: 'Attempt debrief' })
  await expect(review).toContainText('Rolled back 0 cm. Crossed the FINISH line.')
  await expect(review).toContainText('Hill Start · Perodua Myvi')
  if (shots) await page.screenshot({ path: shots + '/hill-debrief-pass.png' })
})

test('releasing the brake with no pedal rolls back over the limit and ends the attempt', async ({ page }) => {
  test.setTimeout(150000)
  await driveToTheLine(page)
  await page.keyboard.up(' ')
  await page.clock.runFor(2000)
  const review = page.getByRole('region', { name: 'Attempt debrief' })
  await expect(review.getByRole('heading', { name: 'Rolled Back Too Far' })).toBeVisible()
  await expect(review).toContainText('over the 30 cm limit')
  if (shots) await page.screenshot({ path: shots + '/hill-debrief-rollback.png' })
})

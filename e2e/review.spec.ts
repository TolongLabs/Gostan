import { expect, test, type Page } from '@playwright/test'

test.use({ launchOptions: { args: ['--disable-webgl'] }, reducedMotion: 'reduce' })

async function kerbTouch(page: Page) {
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.goto('/practice')
  await expect(page.getByText('Plan view', { exact: true })).toBeVisible()
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  await page.keyboard.down('s')
  await page.keyboard.down('a')
  await page.clock.runFor(3800)
  await page.keyboard.up('a')
  await page.keyboard.up('s')
  await page.clock.runFor(48)
  // A kerb touch no longer ends the attempt; the learner ends it here.
  await page.getByRole('button', { name: 'End and review' }).first().click()
}

for (const width of [1440, 390]) {
  test(`GostanAI reviews a kerb-touch attempt in three measured lines at ${width} px`, async ({ page }) => {
    test.setTimeout(60000)
    await page.setViewportSize({ width, height: width > 500 ? 900 : 844 })
    await kerbTouch(page)
    const review = page.getByRole('region', { name: 'GostanAI review' })
    const coach = review.getByRole('img', { name: 'GostanAI coach' })
    await expect(coach).toBeVisible()
    await expect(coach).toHaveAttribute('data-reaction', 'sheepish')
    // Without WebGL and with reduced motion, the still shows as a compact head crop at the top.
    await expect(coach).toHaveAttribute('data-renderer', 'still')
    const box = (await coach.boundingBox())!
    expect(box.height).toBeGreaterThanOrEqual(120)
    expect(box.height).toBeLessThanOrEqual(150)
    const bubble = (await review.locator('dl').boundingBox())!
    expect(bubble.x).toBeGreaterThan(box.x + box.width)
    expect((await review.boundingBox())!.height).toBeLessThan(width > 1000 ? 260 : 460)
    await expect(review.locator('dt')).toHaveText(['Went well', 'Watch', 'Try next'])
    await expect(review.locator('[data-line="wrong"] dd')).toHaveText('The rear wheel touched the kerb 1 time.')
    for (const line of await review.locator('dd').allTextContents()) {
      expect(line.length).toBeGreaterThan(0)
      expect(line.length).toBeLessThanOrEqual(140)
    }
    // The fake provider answers offline, so the labelled offline review stays.
    await expect(review).toHaveAttribute('aria-busy', 'false')
    await expect(review).toContainText('Offline review · from your measurements')
    const shots = process.env.REVIEW_SHOTS
    if (shots) {
      await review.scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${shots}/review-v3-${width}-page.png` })
      await review.screenshot({ path: `${shots}/review-v3-${width}.png` })
    }
  })
}

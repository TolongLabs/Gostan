import { expect, test, type Page } from '@playwright/test'

test.use({ launchOptions: { args: ['--disable-webgl'] }, reducedMotion: 'reduce' })

const warning = (page: Page) => page.getByRole('region', { name: 'Collision warning' })
const reviewButton = (page: Page) => page.getByRole('button', { name: /^(Review my attempt|End and review)$/i })

async function openPractice(page: Page) {
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.goto('/practice?course=reverse-bay&vehicle=mpv&ladder=traffic&step=2')
  await expect(page.getByText('Plan view', { exact: true })).toBeVisible()
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  await expect(warning(page)).toBeHidden()
}

async function expectCollision(page: Page, hits: number) {
  const notice = warning(page)
  await expect(notice).toBeVisible()
  await expect(notice.getByText('You hit the waiting car.', { exact: true })).toBeVisible()
  await expect(
    notice.getByText(hits === 1 ? '1 hit this run.' : `${hits} hits this run.`, { exact: true })
  ).toBeVisible()
  await expect(notice.getByRole('button', { name: 'Keep driving', exact: true })).toBeVisible()
  await expect(notice.getByRole('button', { name: 'Restart run', exact: true })).toBeVisible()
  await expect(notice.getByRole('button', { name: 'End run and review', exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Attempt debrief' })).toBeHidden()

  const box = (await notice.boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeLessThanOrEqual(24)
  expect(Math.abs(box.x + box.width / 2 - page.viewportSize()!.width / 2)).toBeLessThanOrEqual(2)
  for (const control of [page.locator('a[href*="/pair"]').first(), page.getByTitle('Change the camera view')]) {
    const bounds = (await control.boundingBox())!
    const overlaps =
      box.x < bounds.x + bounds.width &&
      box.x + box.width > bounds.x &&
      box.y < bounds.y + bounds.height &&
      box.y + box.height > bounds.y
    expect(overlaps).toBe(false)
  }
}

async function expectRestarted(page: Page) {
  await expect(warning(page)).toBeHidden()
  await expect(reviewButton(page)).toBeDisabled()
  await expect(page.getByRole('region', { name: /Reverse Bay Parking\. Drive the Family MPV/ })).toBeVisible()
  const setup = new URL(page.url()).searchParams
  expect([setup.get('step'), setup.get('ladder')]).toEqual(['2', 'traffic'])
}

async function expectCleanRecording(page: Page) {
  const debrief = page.getByRole('region', { name: 'Attempt debrief' })
  await expect(debrief.getByRole('heading', { name: 'Park Incomplete' })).toBeVisible()
  await expect(debrief).toContainText('0 kerb touches')
  await expect(debrief).not.toContainText('Contact with waiting car.')
}

test('the warning counts separate hits, permits driving and guards the R shortcut', async ({ page }) => {
  test.setTimeout(60000)
  await openPractice(page)
  const viewport = page.getByRole('region', { name: /Drive the .* with WASD or the arrow keys/ })
  const speed = page.getByText('Speed', { exact: true }).locator('..').locator('b')
  await page.keyboard.down('s')
  await page.clock.runFor(1000)
  await expect(reviewButton(page)).toBeEnabled()
  await reviewButton(page).focus()
  // Hold R before a warning exists; its subsequent keydown must be treated as a repeat.
  await page.keyboard.down('r')
  await expect(reviewButton(page)).toBeEnabled()
  await expect(speed).toHaveText(/^6\s*km\/h$/)
  // Straight reverse reaches the waiting car without triggering the kerb/pedestrian debrief.
  await page.clock.runFor(12000)
  await expectCollision(page, 1)
  await expect(reviewButton(page)).toBeFocused()
  await page.keyboard.down('r')
  await page.keyboard.up('r')
  await expectCollision(page, 1)
  for (const shortcut of ['Control+r', 'Meta+r', 'Alt+r', 'Shift+r']) {
    await page.keyboard.press(shortcut)
    await expectCollision(page, 1)
  }
  // The reverse key is still held against the same obstacle.
  await page.clock.runFor(1600)
  await expectCollision(page, 1)
  await page.keyboard.up('s')
  await page.clock.runFor(48)
  await page.keyboard.down('w')
  await page.clock.runFor(1400)
  await expect(speed).toHaveText(/^6\s*km\/h$/)
  await expectCollision(page, 1)
  await page.keyboard.up('w')

  await warning(page).getByRole('button', { name: 'Keep driving' }).click()
  await expect(warning(page)).toBeHidden()
  await expect(viewport).toBeFocused()
  await page.keyboard.press('r')
  await expect(reviewButton(page)).toBeEnabled()
  await page.keyboard.down('s')
  await page.clock.runFor(3500)
  await page.keyboard.up('s')
  await expectCollision(page, 2)

  await page.keyboard.press('r')
  await expectRestarted(page)
  await expect(viewport).toBeFocused()
  await expect(speed).toHaveText(/^0\s*km\/h$/)
  // A short new, contact-free drive must have its own recording.
  await page.keyboard.down('w')
  await page.clock.runFor(640)
  await page.keyboard.up('w')
  await reviewButton(page).click()
  await expectCleanRecording(page)
  await page.getByRole('button', { name: 'Back to street' }).click()
  await page.keyboard.down('s')
  await page.clock.runFor(12000)
  await page.keyboard.up('s')
  await expectCollision(page, 1)
})

test.describe('collision warnings on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('the visible restart button clears the warning and recording without changing the setup', async ({ page }) => {
    test.setTimeout(60000)
    await openPractice(page)
    await expect(page.getByRole('region', { name: /Drive the .* with the on-screen arrows/ })).toBeVisible()
    const touch = await page.context().newCDPSession(page)
    async function hold(direction: 'Reverse' | 'Forward', milliseconds: number) {
      const button = page.getByRole('button', { name: direction, exact: true })
      await button.scrollIntoViewIfNeeded()
      const box = (await button.boundingBox())!
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }]
      })
      await page.clock.runFor(milliseconds)
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }

    await hold('Reverse', 12000)
    await expectCollision(page, 1)
    await warning(page).getByRole('button', { name: 'Restart run', exact: true }).tap()
    await expectRestarted(page)
    await hold('Forward', 640)
    await reviewButton(page).tap()
    await expectCleanRecording(page)
    await page.getByRole('button', { name: 'Back to street' }).tap()
    await hold('Reverse', 12000)
    await expectCollision(page, 1)
  })
})

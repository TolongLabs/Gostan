import { expect, test } from '@playwright/test'

test.use({ launchOptions: { args: ['--disable-webgl'] }, reducedMotion: 'reduce' })

test('released keys leave the car creeping until the brake', async ({ page }) => {
  test.setTimeout(60000)
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.goto('/practice')
  await expect(page.getByText('Plan view', { exact: true })).toBeVisible()
  await expect(page.getByText('Space to brake', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Brake', exact: true })).toBeVisible()
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  const gauges = page.locator('[class*="gauges"]')
  await page.getByLabel(/Drive the .* with WASD/).focus()
  await page.keyboard.down('s')
  await page.clock.runFor(320)
  await expect(gauges).toContainText('6 km/h')
  await page.keyboard.up('s')
  await page.clock.runFor(480)
  // 0.5 m/s in reverse: the gear stays R and the readout shows the creep.
  await expect(gauges).toContainText('2 km/h')
  await expect(gauges).toContainText('R')
  await page.keyboard.press(' ')
  await page.clock.runFor(480)
  await expect(gauges).toContainText('0 km/h')
  await expect(gauges).toContainText('N')
})

test.describe('driving directly on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('touch directions move and stop the car on the same device', async ({ page }) => {
    await page.goto('/practice?ladder=marker&step=2')
    await expect(page.getByText('Plan view', { exact: true })).toBeVisible()
    await expect(page.getByText('Drive on this phone.', { exact: false })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Pair another phone' })).toBeVisible()
    await expect(page.getByText('Hold the cue button when you need help turning')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Hold for cue' })).toBeVisible()
    await expect(page.getByLabel(/Drive the .* with the on-screen arrows/)).toBeVisible()
    const reverse = page.getByRole('button', { name: 'Reverse', exact: true })
    await reverse.scrollIntoViewIfNeeded()
    const box = (await reverse.boundingBox())!
    const touch = await page.context().newCDPSession(page)
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }]
    })
    const speed = page.getByText('Speed', { exact: true }).locator('..').locator('b')
    await expect(speed).toHaveText(/^[1-9]\d*\s*km\/h$/)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(speed).toHaveText(/^[1-9]\d*\s*km\/h$/)
    await page.getByRole('button', { name: 'Brake', exact: true }).tap()
    await expect(speed).toHaveText(/^0\s*km\/h$/)
  })
})

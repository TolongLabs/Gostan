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

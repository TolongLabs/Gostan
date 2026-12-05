import { expect, test } from '@playwright/test'

test.use({ launchOptions: { args: ['--disable-webgl'] }, reducedMotion: 'reduce' })

test('speed builds up, eases to a creep on release and takes distance to brake', async ({ page }) => {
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
  // Speed builds up to the full 1.6 m/s over about 0.6 s.
  await page.clock.runFor(160)
  await expect(gauges).not.toContainText('0 km/h')
  await expect(gauges).not.toContainText('6 km/h')
  await page.clock.runFor(640)
  await expect(gauges).toContainText('6 km/h')
  await page.keyboard.up('s')
  // Engine braking eases down to 0.5 m/s in reverse: the gear stays R and the readout shows the creep.
  await page.clock.runFor(1000)
  await expect(gauges).toContainText('2 km/h')
  await expect(gauges).toContainText('R')
  await page.keyboard.down('s')
  await page.clock.runFor(800)
  await expect(gauges).toContainText('6 km/h')
  await page.keyboard.up('s')
  await page.keyboard.press(' ')
  // The brake takes about 0.4 s and 0.3 m: the car still rolls just after it.
  await page.clock.runFor(160)
  await expect(gauges).not.toContainText('0 km/h')
  await expect(gauges).not.toContainText('6 km/h')
  await page.clock.runFor(480)
  await expect(gauges).toContainText('0 km/h')
  await expect(gauges).toContainText('N')
})

test('the Brake key fits its label at desktop and phone widths', async ({ page }) => {
  for (const size of [
    { width: 1355, height: 900 },
    { width: 390, height: 844 }
  ]) {
    await page.setViewportSize(size)
    await page.goto('/practice')
    const brake = page.getByRole('button', { name: 'Brake', exact: true })
    await expect(brake).toBeVisible()
    const fits = await brake.evaluate((b) => b.scrollWidth <= b.clientWidth && b.scrollHeight <= b.clientHeight)
    expect(fits).toBe(true)
  }
})

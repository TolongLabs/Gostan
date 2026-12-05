import { expect, test } from '@playwright/test'
test.use({
  launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  viewport: { width: 740, height: 660 }
})

test('the body dips when braking and settles back level', async ({ page }) => {
  test.setTimeout(60000)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  await page.goto('/practice')
  await expect(page.getByText('Street view', { exact: true })).toBeVisible()
  await page
    .getByRole('button', { name: 'View: Training', exact: true })
    .evaluate((el: HTMLButtonElement) => el.click())
  const canvas = page.locator('div[tabindex="0"] canvas')
  await page.getByLabel(/Drive the .* with WASD/).focus()
  await page.keyboard.down('w')
  await page.clock.runFor(800)
  await page.keyboard.up('w')
  await page.keyboard.press(' ')
  // The brake takes about 0.4 s, so the dip builds over the first 0.2 s.
  await page.clock.runFor(200)
  expect(Number(await canvas.getAttribute('data-pitch'))).toBeGreaterThan(0.01)
  await page.clock.runFor(2400)
  await expect(canvas).toHaveAttribute('data-pitch', '0.000')
})

test('reduced motion keeps the body level', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  await page.goto('/practice')
  await expect(page.getByText('Street view', { exact: true })).toBeVisible()
  const canvas = page.locator('div[tabindex="0"] canvas')
  await page.getByLabel(/Drive the .* with WASD/).focus()
  await page.keyboard.down('w')
  await page.clock.runFor(800)
  await page.keyboard.up('w')
  await page.keyboard.press(' ')
  await page.clock.runFor(96)
  await expect(canvas).toHaveAttribute('data-pitch', '0.000')
})

import { expect, test } from '@playwright/test'

test('with no key, holding T asks GostanAI and shows a measured chip within 3 seconds', async ({ page }) => {
  await page.goto('/practice')
  const talk = page.getByRole('button', { name: 'Hold to talk to GostanAI' })
  await expect(talk).toBeEnabled()
  await expect(page.getByText('Coach offline · scripted answer')).toBeVisible()

  const session = page.waitForResponse(
    (res) => res.url().endsWith('/api/coach/session') && res.request().method() === 'POST'
  )
  await page.keyboard.down('t')
  await expect(page.getByText('Listening…')).toBeVisible()
  await page.keyboard.up('t')

  // Before the first turn the coach reports kerb clearance; the chip value must appear in the caption.
  const chip = page.locator('span').filter({ hasText: /^Kerb clearance \d+\.\d\d m$/ })
  await expect(chip).toBeVisible({ timeout: 3000 })
  const value = (await chip.locator('b').textContent())?.trim()
  expect(value).toMatch(/^\d+\.\d\d m$/)
  await expect(page.getByText(`Kerb clearance is ${value}.`, { exact: false })).toBeVisible()
  expect((await session).status()).toBe(503)
})

test('holding the Talk button stops at release and leaves keyboard driving unchanged', async ({ page }) => {
  await page.goto('/practice')
  await page.getByRole('combobox', { name: 'Saved example' }).selectOption('marker')
  const talk = page.getByRole('button', { name: 'Hold to talk to GostanAI' })
  await expect(talk).toBeEnabled()
  await talk.hover()
  await page.mouse.down()
  await expect(talk).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.up()
  await expect(talk).toHaveAttribute('aria-pressed', 'false')

  await page.keyboard.down('s')
  try {
    await expect(page.getByRole('status').first()).toHaveText('Turn in now.')
  } finally {
    await page.keyboard.up('s')
  }
})

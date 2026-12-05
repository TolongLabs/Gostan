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

test('the coach collapses and expands, T still answers while collapsed, and new feedback is flagged', async ({
  page
}) => {
  await page.goto('/practice')
  const talk = page.getByRole('button', { name: 'Hold to talk to GostanAI' })
  await expect(talk).toBeEnabled()
  const hide = page.getByRole('button', { name: 'Hide coach' })
  await expect(hide).toHaveAttribute('aria-expanded', 'true')
  // Focus pins the quiet coach open (#75), so the toggle can be used at any time.
  await hide.focus()
  await hide.click()
  const show = page.getByRole('button', { name: 'Show coach' })
  await expect(show).toHaveAttribute('aria-expanded', 'false')
  await expect(talk).toBeHidden()

  await page.keyboard.down('t')
  await page.keyboard.up('t')
  await expect(page.getByTestId('coach-new')).toBeVisible()
  await expect(page.getByText('New coach feedback')).toBeAttached()

  await show.click()
  await expect(hide).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByTestId('coach-new')).toHaveCount(0)
  await expect(page.locator('span').filter({ hasText: /^Kerb clearance \d+\.\d\d m$/ })).toBeVisible()
})

test('clicking the coach toggle leaves keyboard driving unchanged', async ({ page }) => {
  await page.goto('/practice')
  await page.getByRole('combobox', { name: 'Saved example' }).selectOption('marker')
  await expect(page.getByRole('button', { name: 'Hold to talk to GostanAI' })).toBeEnabled()
  await page.getByRole('button', { name: 'Hide coach' }).focus()
  await page.getByRole('button', { name: 'Hide coach' }).click()
  // Space is the brake, not a second press of the focused toggle.
  await page.keyboard.press(' ')
  await expect(page.getByRole('button', { name: 'Show coach' })).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('button', { name: 'Show coach' }).click()

  await page.keyboard.down('s')
  try {
    await expect(page.getByRole('status').first()).toHaveText('Turn in now.')
  } finally {
    await page.keyboard.up('s')
  }
})

for (const size of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1280, height: 800 }
]) {
  test(`at ${size.width}x${size.height} long feedback scrolls inside a bounded coach panel`, async ({ page }) => {
    await page.setViewportSize(size)
    await page.goto('/practice')
    await expect(page.getByRole('button', { name: 'Hold to talk to GostanAI' })).toBeEnabled()
    await page.keyboard.down('t')
    await page.keyboard.up('t')
    const id = await page.getByRole('button', { name: 'Hide coach' }).getAttribute('aria-controls')
    const hide = page.locator(`[aria-controls="${id}"]`)
    const body = page.locator(`[id="${id}"]`)
    await body.evaluate((node) => {
      for (let i = 0; i < 30; i++) {
        const line = document.createElement('p')
        line.textContent = 'Repeated feedback line ' + i
        node.append(line)
      }
    })
    const panel = hide.locator('xpath=../..')
    const box = await panel.boundingBox()
    expect(box!.height).toBeLessThan(size.height * 0.45)
    expect(await body.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true)
    // Expanded or collapsed, the coach stays clear of the on-screen Brake button.
    const brake = page.getByRole('button', { name: 'Brake', exact: true })
    for (const state of ['expanded', 'collapsed']) {
      if (state === 'collapsed') await hide.click()
      await brake.scrollIntoViewIfNeeded()
      const [coach, pedal] = [await panel.boundingBox(), await brake.boundingBox()]
      const apart =
        coach!.y + coach!.height <= pedal!.y ||
        pedal!.y + pedal!.height <= coach!.y ||
        coach!.x + coach!.width <= pedal!.x ||
        pedal!.x + pedal!.width <= coach!.x
      expect(apart, state).toBe(true)
    }
  })
}

test('the coach stays quiet until it speaks, and the portrait opens the pause bubble', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.goto('/practice')
  const talk = page.getByRole('button', { name: 'Hold to talk to GostanAI' })
  await expect(talk).toBeEnabled()
  const box = page
    .locator('div', { has: talk })
    .filter({ has: page.getByText('GostanAI', { exact: true }) })
    .last()
  await page.clock.runFor(7000)
  await expect(box).toHaveClass(/idle/)
  await page.keyboard.down('t')
  await page.keyboard.up('t')
  await expect(box).not.toHaveClass(/idle/)
  await expect(page.locator('span').filter({ hasText: /^Kerb clearance \d+\.\d\d m$/ })).toBeVisible()
  const face = page.getByRole('button', { name: 'GostanAI coach options' })
  await expect(face).toHaveAttribute('aria-expanded', 'false')
  await face.hover()
  await expect(face).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('button', { name: 'Pause session' }).click()
  await expect(page.getByRole('button', { name: 'Resume session' })).toBeVisible()
})

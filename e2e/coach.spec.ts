import { expect, test, type Page } from '@playwright/test'

const portrait = (page: Page) => page.getByRole('button', { name: 'GostanAI coach controls' })
const dialogue = (page: Page) => page.getByTestId('coach-dialogue')

test('with no key, holding T asks GostanAI and shows a measured chip within 3 seconds', async ({ page }) => {
  await page.goto('/practice')
  // T works while the Talk bubble is closed.
  const talk = page.getByRole('button', { name: 'Hold to talk to GostanAI', includeHidden: true })
  await expect(talk).toBeEnabled()

  const session = page.waitForResponse(
    (res) => res.url().endsWith('/api/coach/session') && res.request().method() === 'POST'
  )
  await page.keyboard.down('t')
  await expect(page.getByText('Listening…')).toBeVisible()
  await expect(dialogue(page)).toHaveAttribute('data-shown', 'true')
  await page.keyboard.up('t')

  // Before the first turn the coach reports kerb clearance; the chip value must appear in the caption.
  const chip = page.locator('span').filter({ hasText: /^Kerb clearance \d+\.\d\d m$/ })
  await expect(chip).toBeVisible({ timeout: 3000 })
  const value = (await chip.locator('b').textContent())?.trim()
  expect(value).toMatch(/^\d+\.\d\d m$/)
  await expect(page.getByText(`Kerb clearance is ${value}.`, { exact: false })).toBeVisible()
  await expect(page.getByText('Coach offline · scripted answer')).toBeVisible()
  // The answer sits in a polite live region, so it is announced without the dialogue being open.
  await expect(page.getByRole('status').filter({ hasText: `Kerb clearance is ${value}.` })).toBeAttached()
  expect((await session).status()).toBe(503)
})

for (const size of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 }
]) {
  test(`at ${size.width}px an idle street shows only the portrait, and hovering it opens the bubbles`, async ({
    page
  }) => {
    await page.setViewportSize(size)
    await page.goto('/practice')
    await expect(page.getByRole('button', { name: 'Hold to talk to GostanAI', includeHidden: true })).toBeEnabled()
    await expect(portrait(page)).toBeVisible()
    await expect(dialogue(page)).toHaveAttribute('data-shown', 'false')
    await expect(dialogue(page)).toHaveCSS('opacity', '0')
    for (const name of ['Pause session', 'Hold to talk to GostanAI', 'Mute coach voice'])
      await expect(page.getByRole('button', { name })).toBeHidden()

    await portrait(page).hover()
    await expect(portrait(page)).toHaveAttribute('aria-expanded', 'true')
    for (const name of ['Pause session', 'Hold to talk to GostanAI', 'Mute coach voice'])
      await expect(page.getByRole('button', { name })).toBeVisible()
    await page.mouse.move(5, 5)
    await expect(page.getByRole('button', { name: 'Pause session' })).toBeHidden()
  })
}

test('a spoken line shows the dialogue, which hides about 6 s later unless the pointer is on it', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.goto('/practice')
  await expect(page.getByRole('button', { name: 'Hold to talk to GostanAI', includeHidden: true })).toBeEnabled()
  await page.keyboard.down('t')
  await page.keyboard.up('t')
  await expect(page.locator('span').filter({ hasText: /^Kerb clearance \d+\.\d\d m$/ })).toBeVisible()
  await expect(dialogue(page)).toHaveAttribute('data-shown', 'true')

  // The pointer on the dialogue keeps it open.
  await dialogue(page).hover()
  await page.clock.runFor(9000)
  await expect(dialogue(page)).toHaveAttribute('data-shown', 'true')
  await page.mouse.move(5, 5)
  await page.clock.runFor(4000)
  await expect(dialogue(page)).toHaveAttribute('data-shown', 'true')
  await page.clock.runFor(3000)
  await expect(dialogue(page)).toHaveAttribute('data-shown', 'false')
})

test('holding the Talk bubble stops at release and leaves keyboard driving unchanged', async ({ page }) => {
  await page.goto('/practice')
  // Wait for the page to hydrate before choosing the drill, so the choice is not lost.
  await expect(page.getByRole('button', { name: 'Hold to talk to GostanAI', includeHidden: true })).toBeEnabled()
  await page.getByRole('combobox', { name: 'Saved example' }).selectOption('marker')
  await expect(page.getByText('Automatic turn cue')).toBeVisible()
  await portrait(page).hover()
  const talk = page.getByRole('button', { name: 'Hold to talk to GostanAI' })
  await talk.hover()
  await page.mouse.down()
  await expect(talk).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.up()
  await expect(talk).toHaveAttribute('aria-pressed', 'false')

  await page.keyboard.down('s')
  try {
    await expect(page.locator('b').filter({ hasText: /^R$/ })).toBeVisible()
  } finally {
    await page.keyboard.up('s')
  }
})

test('clicking a bubble gives Space back to the brake, and P pauses and resumes', async ({ page }) => {
  await page.goto('/practice')
  // Wait for the page to hydrate before choosing the drill, so the choice is not lost.
  await expect(page.getByRole('button', { name: 'Hold to talk to GostanAI', includeHidden: true })).toBeEnabled()
  await page.getByRole('combobox', { name: 'Saved example' }).selectOption('marker')
  await expect(page.getByText('Automatic turn cue')).toBeVisible()
  await portrait(page).hover()
  const mute = page.getByRole('button', { name: 'Mute coach voice' })
  await mute.click()
  await expect(page.getByRole('button', { name: 'Unmute coach voice' })).toHaveAttribute('aria-pressed', 'true')
  // Space brakes instead of pressing the focused bubble again.
  await page.keyboard.press(' ')
  await expect(page.getByRole('button', { name: 'Unmute coach voice' })).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('p')
  await expect(page.getByText('Session paused')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Resume session' })).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('p')
  await expect(page.getByText('Session paused')).toBeHidden()

  // The keyboard still drives: S selects reverse.
  await page.keyboard.down('s')
  try {
    await expect(page.locator('b').filter({ hasText: /^R$/ })).toBeVisible()
  } finally {
    await page.keyboard.up('s')
  }
})

test('Tab reaches the portrait, opens the bubbles and reaches Pause, Talk and Mute', async ({ page }) => {
  await page.goto('/practice')
  await expect(page.getByRole('button', { name: 'Hold to talk to GostanAI', includeHidden: true })).toBeEnabled()
  await portrait(page).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(portrait(page)).toBeFocused()
  await expect(portrait(page)).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Pause session' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Hold to talk to GostanAI' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Mute coach voice' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Unmute coach voice' })).toBeFocused()
})

test('a tap on the portrait toggles the bubbles on a touch screen', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  await page.goto('/practice')
  await expect(page.getByRole('button', { name: 'Hold to talk to GostanAI', includeHidden: true })).toBeEnabled()
  await portrait(page).tap()
  await expect(page.getByRole('button', { name: 'Pause session' })).toBeVisible()
  await portrait(page).tap()
  await expect(page.getByRole('button', { name: 'Pause session' })).toBeHidden()
  await context.close()
})

for (const size of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1280, height: 800 }
]) {
  test(`at ${size.width}x${size.height} long feedback scrolls inside a bounded coach dialogue`, async ({ page }) => {
    await page.setViewportSize(size)
    await page.goto('/practice')
    await expect(page.getByRole('button', { name: 'Hold to talk to GostanAI', includeHidden: true })).toBeEnabled()
    await page.keyboard.down('t')
    await page.keyboard.up('t')
    const body = dialogue(page)
    await body.evaluate((node) => {
      for (let i = 0; i < 30; i++) {
        const line = document.createElement('p')
        line.textContent = 'Repeated feedback line ' + i
        node.append(line)
      }
    })
    const box = await body.boundingBox()
    expect(box!.height).toBeLessThan(size.height * 0.45)
    expect(await body.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true)
    // Shown, or with the bubbles open, the coach stays clear of the on-screen Brake button.
    const brake = page.getByRole('button', { name: 'Brake', exact: true })
    for (const state of ['dialogue', 'bubbles']) {
      if (state === 'bubbles') await portrait(page).hover()
      await brake.scrollIntoViewIfNeeded()
      const pedal = await brake.boundingBox()
      const boxes = [await body.boundingBox(), await portrait(page).boundingBox()]
      if (state === 'bubbles') boxes.push(await page.getByRole('group', { name: 'Coach controls' }).boundingBox())
      for (const coach of boxes) {
        const apart =
          coach!.y + coach!.height <= pedal!.y ||
          pedal!.y + pedal!.height <= coach!.y ||
          coach!.x + coach!.width <= pedal!.x ||
          pedal!.x + pedal!.width <= coach!.x
        expect(apart, state).toBe(true)
      }
    }
  })
}

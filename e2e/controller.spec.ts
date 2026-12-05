import { expect, test } from '@playwright/test'
test('a phone pairs, drives the desktop and loses authority when disconnected', async ({ browser, page }) => {
  test.setTimeout(90000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/pair?next=%2Fpractice%3Fladder%3Dmarker')
  await page.getByRole('button', { name: 'Pair phone', exact: true }).click()
  const link = page.getByRole('link', { name: 'Open phone controller' })
  await expect(link).toBeVisible()
  const address = (await link.getAttribute('href'))!
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  try {
    const phone = await mobile.newPage()
    await phone.goto(address)
    await phone.getByRole('button', { name: 'Join desktop' }).click()
    await page.getByRole('button', { name: 'Approve phone' }).click()
    await expect(page).toHaveURL(/\/practice\?ladder=marker/)
    await phone.getByRole('button', { name: 'Enable controls' }).click()
    await expect(page.getByRole('link', { name: 'Phone connected' })).toBeVisible()
    await page.getByRole('button', { name: 'Watch an example correction' }).click()
    await expect(phone.getByText('Controls paused', { exact: true })).toBeVisible()
    await phone.getByRole('button', { name: 'Enable controls' }).click()
    await expect(phone.getByRole('main').getByRole('alert')).toContainText('Desktop is reviewing')
    await page.getByRole('button', { name: 'Retry this step' }).click()
    await expect(page.getByRole('link', { name: 'Phone paired' })).toBeVisible()
    await expect(async () => {
      await phone.getByRole('button', { name: 'Enable controls' }).click()
      await expect(phone.getByRole('button', { name: 'Accelerator' })).toBeVisible({ timeout: 1000 })
    }).toPass({ timeout: 6000 })
    const move = phone.getByRole('button', { name: 'Accelerator' })
    await move.hover()
    await phone.mouse.down()
    try {
      await expect(page.getByRole('status')).toHaveText('Turn in now.')
      await mobile.setOffline(true)
    } finally {
      await phone.mouse.up()
    }
    await expect(page.getByRole('link', { name: 'Phone paired' })).toBeVisible()
    const canvas = page.locator('div[tabindex="0"] canvas')
    const a = await canvas.screenshot()
    await page.waitForTimeout(250)
    expect((await canvas.screenshot()).equals(a)).toBe(true)
    await page.getByRole('button', { name: 'Disconnect phone' }).click()
    await expect(page.getByRole('link', { name: 'Keyboard ready' })).toBeVisible()
    await page.keyboard.down('w')
    await page.waitForTimeout(450)
    await page.keyboard.up('w')
    expect((await canvas.screenshot()).equals(a)).toBe(false)
    await mobile.setOffline(false)
    await page.getByRole('link', { name: 'Keyboard ready' }).click()
    await expect(page).toHaveURL(/\/pair\?next=/)
    await page.getByRole('button', { name: 'Pair phone', exact: true }).click()
    await expect(link).toBeVisible()
    const nextAddress = await link.getAttribute('href')
    expect(nextAddress).not.toBe(address)
    await phone.goto(nextAddress!)
    await expect(phone.getByRole('textbox')).toHaveValue(nextAddress!.split('#')[1])
    await phone.getByRole('button', { name: 'Join desktop' }).click()
    await page.getByRole('button', { name: 'Approve phone' }).click()
    await expect(page).toHaveURL(/\/practice\?ladder=marker/)
    await phone.getByRole('button', { name: 'Enable controls' }).waitFor()
    // Returning from a new pairing starts a fresh practice attempt.
    await expect(page.getByRole('button', { name: 'Forward', includeHidden: true })).toBeEnabled()
    await page.keyboard.down('w')
    await page.waitForTimeout(450)
    await page.keyboard.up('w')
    await page.getByRole('button', { name: 'End and review' }).click()
    await expect(phone.getByRole('heading', { name: 'Attempt Saved' })).toBeVisible()
    await expect(phone.getByRole('button', { name: 'Accelerator' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Retry this step' }).click()
    await expect(phone.getByRole('button', { name: 'Enable controls' })).toBeVisible()
  } finally {
    await mobile.close()
  }
})

test('a landscape phone drives with brake, lever and accelerator, and the brake wins', async ({ browser, page }) => {
  test.setTimeout(90000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/pair')
  await page.getByRole('button', { name: 'Pair phone', exact: true }).click()
  const link = page.getByRole('link', { name: 'Open phone controller' })
  const address = (await link.getAttribute('href'))!
  const mobile = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true })
  try {
    const phone = await mobile.newPage()
    await phone.emulateMedia({ reducedMotion: 'no-preference' })
    await phone.addInitScript(() => {
      const calls: VibratePattern[] = []
      Object.defineProperty(window, 'vibrationCalls', { value: calls })
      Object.defineProperty(navigator, 'vibrate', {
        value: (pattern: VibratePattern) => {
          calls.push(pattern)
          return true
        }
      })
    })
    await phone.goto(address)
    await phone.getByRole('button', { name: 'Join desktop' }).click()
    await page.getByRole('button', { name: 'Approve phone' }).click()
    await expect(page).toHaveURL(/\/practice(?:\?|$)/)
    // Wait for the street, then enable the phone once rather than retrying the tap.
    await expect(page.getByRole('button', { name: 'Forward', includeHidden: true })).toBeEnabled({ timeout: 15000 })
    await expect(phone.getByRole('button', { name: 'Enable controls' })).toBeVisible()
    await phone.getByRole('button', { name: 'Enable controls' }).click()
    await expect(page.getByRole('link', { name: 'Phone connected' })).toBeVisible()
    await expect(phone.getByRole('button', { name: 'Accelerator' })).toBeVisible()
    await expect(phone.getByText('Turn your phone sideways to drive.')).toBeHidden()
    await phone.getByRole('radio', { name: /Forward/ }).click()
    await expect(phone.getByRole('radio', { name: /Forward/ })).toHaveAttribute('aria-checked', 'true')
    await expect.poll(() => phone.evaluate(() => Reflect.get(window, 'vibrationCalls'))).toContain(15)
    await phone.screenshot({ path: 'test-results/phone-landscape.png' })
    const speed = page.getByText('Speed', { exact: true }).locator('..').locator('b')
    const attempt = page.getByRole('button', { name: 'End and review' })
    const acceptedInput = (drive: number) =>
      phone.waitForResponse((response) => {
        const request = response.request()
        if (!response.ok() || !request.url().endsWith('/api/controller') || request.method() !== 'POST') return false
        const input = request.postDataJSON()
        return input.action === 'input' && input.drive === drive
      })
    const brake = phone.getByRole('button', { name: 'Brake' }),
      accelerator = phone.getByRole('button', { name: 'Accelerator' })
    // Hold the brake with one finger, then the accelerator with another: the car stays put.
    const tap = async (target: typeof brake, type: 'pointerdown' | 'pointerup', pointerId: number) =>
      target.dispatchEvent(type, { pointerId, pointerType: 'touch', isPrimary: pointerId === 1, bubbles: true })
    await tap(brake, 'pointerdown', 1)
    await tap(accelerator, 'pointerdown', 2)
    await expect(phone.getByRole('radio', { name: /Reverse/ })).toBeDisabled()
    await acceptedInput(0)
    await acceptedInput(0)
    await expect(speed).toHaveText(/^0\s*km\/h$/)
    await expect(attempt).toBeDisabled()
    await Promise.all([acceptedInput(1), tap(brake, 'pointerup', 1)])
    await expect(attempt).toBeEnabled({ timeout: 10000 })
    await expect(speed).toHaveText(/^[1-9]\d*\s*km\/h$/, { timeout: 10000 })
    await Promise.all([acceptedInput(0), tap(brake, 'pointerdown', 1)])
    await expect(speed).toHaveText(/^0\s*km\/h$/, { timeout: 10000 })
  } finally {
    await mobile.close()
  }
})

test('a paired landscape phone steers through full turns and re-centres the desktop wheel', async ({
  browser,
  page
}) => {
  test.setTimeout(90000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/pair?next=%2Fpractice')
  await page.getByRole('button', { name: 'Pair phone', exact: true }).click()
  const address = (await page.getByRole('link', { name: 'Open phone controller' }).getAttribute('href'))!
  const mobile = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    permissions: ['accelerometer', 'gyroscope']
  })
  try {
    const phone = await mobile.newPage()
    await phone.goto(address)
    await phone.getByRole('button', { name: 'Join desktop' }).click()
    await page.getByRole('button', { name: 'Approve phone' }).click()
    await expect(page).toHaveURL(/\/practice$/)
    await phone.getByRole('button', { name: 'Use tilt steering' }).click()
    await expect(phone.getByRole('button', { name: 'Centre tilt' })).toBeVisible()
    // Rotate a screen held 65° above horizontal. The coupled Euler angles stay in
    // the real DeviceOrientation ranges even when the wheel passes 90° or 180°.
    const tilt = (roll: number) =>
      phone.evaluate((roll) => {
        const radians = (roll * Math.PI) / 180
        const lean = (65 * Math.PI) / 180
        const beta = (Math.asin(Math.sin(lean) * Math.cos(radians)) * 180) / Math.PI
        const gamma = (Math.atan2(Math.sin(lean) * Math.sin(radians), Math.cos(lean)) * 180) / Math.PI
        window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta, gamma }))
      }, roll)
    const wheel = page.getByTestId('steering-wheel')
    await tilt(100)
    await tilt(110)
    await expect(phone.getByText('10°', { exact: true })).toBeVisible()
    // Tilt can be calibrated before arming but must not control the desktop yet.
    await expect(wheel).toHaveAttribute('data-angle', '0')
    await phone.getByRole('button', { name: 'Centre tilt' }).click()
    await phone.getByRole('button', { name: 'Enable controls' }).click()
    await expect(page.getByRole('link', { name: 'Phone connected' })).toBeVisible()

    let centre = 110
    async function steer(roll: number, command: number) {
      await tilt(roll)
      await expect(phone.getByText(`Tilt to steer · ${roll - centre}°`, { exact: true })).toBeVisible()
      // Check an actual post-event input packet too: the desktop wheel might
      // already be at lock before an incorrect new command reaches it.
      const input = await phone.waitForRequest(
        (request) => request.url().endsWith('/api/controller') && request.postDataJSON()?.action === 'input'
      )
      expect(input.postDataJSON().steer).toBeCloseTo(command)
      await expect(wheel).toHaveAttribute('data-angle', String(Math.round(command * 450)))
    }
    await steer(120, 0.5)
    await steer(145, 1)
    await steer(200, 1)
    await steer(250, 1)
    await steer(145, 1)
    await steer(110, 0)
    await steer(100, -0.5)
    await steer(75, -1)
    await steer(15, -1)
    await steer(-40, -1)
    await steer(75, -1)
    await steer(110, 0)

    await steer(145, 1)
    await phone.getByRole('button', { name: 'Centre tilt' }).click()
    await expect(wheel).toHaveAttribute('data-angle', '0')
    centre = 145
    await steer(135, -0.5)
    await steer(145, 0)
  } finally {
    await mobile.close()
  }
})

test('a paired phone asks GostanAI with a quick question and the desktop coach answers', async ({ browser, page }) => {
  test.setTimeout(90000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/pair?next=%2Fpractice')
  await page.getByRole('button', { name: 'Pair phone', exact: true }).click()
  const address = (await page.getByRole('link', { name: 'Open phone controller' }).getAttribute('href'))!
  const mobile = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true })
  try {
    const phone = await mobile.newPage()
    await phone.goto(address)
    await phone.getByRole('button', { name: 'Join desktop' }).click()
    await page.getByRole('button', { name: 'Approve phone' }).click()
    await expect(page).toHaveURL(/\/practice$/)
    await expect(page.getByRole('button', { name: 'Hold to talk to GostanAI', includeHidden: true })).toBeEnabled({
      timeout: 15000
    })
    await expect(page.getByRole('link', { name: 'Phone paired' })).toBeVisible()
    await phone.getByRole('button', { name: 'How far is the kerb?' }).click()
    await expect(phone.getByText('Sent to GostanAI · Answer on the laptop')).toBeVisible()
    await expect(page.getByText('You (phone): How far is the kerb?')).toBeVisible({ timeout: 5000 })
    await expect(page.getByText(/Kerb clearance is \d+\.\d\d m\./)).toBeVisible({ timeout: 5000 })
  } finally {
    await mobile.close()
  }
})

test('Retry on the paired phone closes the desktop review and restarts the same step', async ({ browser, page }) => {
  test.setTimeout(90000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/pair?next=%2Fpractice')
  await page.getByRole('button', { name: 'Pair phone', exact: true }).click()
  const address = (await page.getByRole('link', { name: 'Open phone controller' }).getAttribute('href'))!
  const mobile = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true })
  try {
    const phone = await mobile.newPage()
    await phone.goto(address)
    await phone.getByRole('button', { name: 'Join desktop' }).click()
    await page.getByRole('button', { name: 'Approve phone' }).click()
    await expect(page).toHaveURL(/\/practice$/)
    await expect(page.getByRole('button', { name: 'Forward', includeHidden: true })).toBeEnabled({ timeout: 15000 })
    await expect(page.getByRole('link', { name: 'Phone paired' })).toBeVisible()
    await page.keyboard.down('w')
    await page.waitForTimeout(450)
    await page.keyboard.up('w')
    const review = page.getByRole('button', { name: 'End and review' })
    await expect(review).toBeEnabled()
    await review.click()
    await expect(page.getByRole('button', { name: 'Retry this step' })).toBeVisible()
    await expect(phone.getByRole('heading', { name: 'Attempt Saved' })).toBeVisible()

    await phone.getByRole('button', { name: 'Retry', exact: true }).click()
    await expect(phone.getByRole('button', { name: 'Retry sent' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Retry this step' })).toHaveCount(0, { timeout: 5000 })
    await expect(page.getByText('Retry from phone', { exact: true })).toBeVisible()
    await expect(review).toBeDisabled()
    await expect(phone.getByRole('button', { name: 'Enable controls' })).toBeVisible()
  } finally {
    await mobile.close()
  }
})

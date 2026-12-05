import { expect, test } from '@playwright/test'
test('a guest can change the saved drill, drive to its cue and reset', async ({ page }) => {
  await page.goto('/practice')
  const choice = page.getByRole('combobox', { name: 'Saved example' })
  await choice.click()
  await page.getByRole('option', { name: 'Waiting cars are fine. I lose my turn-in marker.' }).click()
  await expect(page.getByText('Automatic turn cue')).toBeVisible()
  await expect(page.getByRole('status')).toContainText('Reverse the gold car')
  const reverse = page.getByRole('button', { name: 'Reverse', exact: true })
  await expect(reverse).toBeEnabled()
  await reverse.hover()
  await page.mouse.down()
  try {
    await expect(page.getByRole('status')).toHaveText('Turn in now.')
  } finally {
    await page.mouse.up()
  }
  await page.getByRole('button', { name: 'Reset attempt' }).click()
  await expect(page.getByRole('status')).toContainText('Reverse the gold car')
})

test('S reverses the car from the keyboard and triggers the turn cue', async ({ page }) => {
  await page.goto('/practice')
  await page.getByRole('combobox', { name: 'Saved example' }).click()
  await page.getByRole('option', { name: 'Waiting cars are fine. I lose my turn-in marker.' }).click()
  await expect(page.getByRole('status')).toContainText('Reverse the gold car')
  await expect(page.getByRole('combobox', { name: 'Saved example' })).toBeFocused()
  await page.locator('[aria-label*="Drive the"]').focus()
  await page.keyboard.down('s')
  try {
    await expect(page.getByRole('status')).toHaveText('Turn in now.')
  } finally {
    await page.keyboard.up('s')
  }
})
test('the home link leads a guest from a quoted note to a corrected drill', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Try the parking drill' }).click()
  await page.getByRole('button', { name: 'Read my note' }).click()
  const reading = page.getByRole('region', { name: 'Note reading' })
  await expect(reading).toContainText('the car behind creeps closer')
  await reading.getByRole('button', { name: 'Correct the reading' }).click()
  await reading.getByRole('button', { name: 'Help with the turn-in marker' }).click()
  await reading.getByRole('button', { name: 'Start practice' }).click()
  await expect(page.getByText('Automatic turn cue')).toBeVisible()
})

test('a stalled reading keeps the original words and offers a saved drill', async ({ page }) => {
  await page.route('**/api/reading', () => {})
  await page.goto('/plan')
  const note = 'Kereta belakang okay. Susah nak cari tanda belok.'
  const field = page.getByRole('textbox')
  await field.fill(note)
  await page.getByRole('button', { name: 'Read my note' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Choose a saved example', { timeout: 8000 })
  await expect(field).toHaveValue(note)
  await page.getByRole('button', { name: 'I lose my turn marker' }).click()
  await expect(page.getByRole('region', { name: 'Note reading' })).toContainText('Saved example')
})

for (const width of [390, 768, 1024, 1440]) {
  test(`keyboard picker and overlays preserve pause at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/practice')
    const choice = page.getByRole('combobox', { name: 'Saved example' })
    const pause = page.getByRole('button', { name: 'Pause session', exact: true })
    const resume = page.getByRole('button', { name: 'Resume session', exact: true })
    const mapButton = page.getByRole('button', { name: 'Open course map' })
    await expect(mapButton).toBeEnabled()
    await choice.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('option', { name: 'When a car waits behind me, I rush the turn.' })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByText('Automatic turn cue')).toBeVisible()
    await expect(choice).toBeFocused()
    await pause.click()
    await choice.focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')
    await expect(choice).toBeFocused()
    await expect(resume).toBeVisible()
    await mapButton.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Course Map' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(mapButton).toBeFocused()
    await expect(resume).toBeVisible()
    await resume.click()
    const settingsButton = page.getByRole('button', { name: 'Simulator settings' })
    await settingsButton.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Simulator Settings' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(settingsButton).toBeFocused()
    await expect(pause).toBeVisible()
  })
}

test('a cancelled held driving button stops the car without resetting the attempt', async ({ page }) => {
  await page.goto('/practice?ladder=marker')
  const reverse = page.getByRole('button', { name: 'Reverse', exact: true })
  const review = page.getByRole('button', { name: 'Review my attempt' })
  await expect(reverse).toBeEnabled()
  await reverse.hover()
  await page.mouse.down()
  try {
    await expect(review).toBeEnabled()
    await expect(page.getByText('0 km/h', { exact: true })).toBeHidden()
    await reverse.dispatchEvent('pointercancel', { pointerId: 1, pointerType: 'mouse' })
    await expect(page.getByText('0 km/h', { exact: true })).toBeVisible()
    await expect(review).toBeEnabled()
  } finally {
    await page.mouse.up()
  }
})

test('a guest can return to their own note after exploring saved examples and reloading', async ({ page }) => {
  let readerRequests = 0
  await page.route('**/api/reading', async (route) => {
    readerRequests++
    await route.abort()
  })
  await page.goto('/plan')
  const note = '  Quiet lane okay lah.\nI hesitate near the blue shop when the horn sounds.  '
  const field = page.getByRole('textbox')
  await expect(field).toHaveAccessibleName('Example Note')
  await field.fill(note)
  await expect(field).toHaveAccessibleName('Your Words')

  await page.getByRole('button', { name: 'I lose my turn marker' }).click()
  const reading = page.getByRole('region', { name: 'Note reading' })
  await expect(reading).toContainText('Example Note')
  await expect(reading).toContainText('Without a turn-in marker')
  await reading.getByRole('button', { name: 'Edit example' }).click()
  await page.getByRole('button', { name: 'People walk behind me' }).click()
  await expect(reading).toContainText('people walk behind the car while I reverse')

  await page.reload()
  await expect(reading).toContainText('Example Note')
  await expect(reading.locator('blockquote')).toContainText('people walk behind the car while I reverse')
  await reading.getByRole('button', { name: 'Return to my note' }).click()
  await expect(field).toHaveAccessibleName('Your Words')
  await expect(field).toHaveValue(note)
  expect(readerRequests).toBe(0)
})

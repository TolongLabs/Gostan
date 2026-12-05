import { expect, test } from '@playwright/test'
test('a guest can change the saved drill, drive to its cue and reset', async ({ page }) => {
  await page.goto('/practice')
  await page.getByRole('button', { name: 'Setup', exact: true }).click()
  await page.getByRole('combobox', { name: 'Saved example' }).click()
  await page.getByRole('option', { name: 'Waiting cars are fine. I lose my turn-in marker.' }).click()
  await page.getByRole('button', { name: 'Drive this setup' }).click()
  await expect(page.getByText('Automatic turn cue')).toBeVisible()
  await expect(page.getByRole('status')).toContainText('Reverse the gold car')
  await expect(page.getByRole('button', { name: 'Reverse', exact: true, includeHidden: true })).toBeEnabled()
  await expect(
    page.getByText('Plan view', { exact: true }).or(page.getByText('Street view', { exact: true }))
  ).toBeVisible()
  await page.keyboard.down('ArrowDown')
  try {
    await expect(page.getByRole('status')).toHaveText('Turn in now.')
  } finally {
    await page.keyboard.up('ArrowDown')
  }
  await page.getByRole('button', { name: 'Reset attempt' }).click()
  await expect(page.getByRole('status')).toContainText('Reverse the gold car')
})

test('S reverses the car from the keyboard and triggers the turn cue', async ({ page }) => {
  await page.goto('/practice')
  await page.getByRole('button', { name: 'Setup', exact: true }).click()
  await page.getByRole('combobox', { name: 'Saved example' }).click()
  await page.getByRole('option', { name: 'Waiting cars are fine. I lose my turn-in marker.' }).click()
  await page.getByRole('button', { name: 'Drive this setup' }).click()
  await expect(
    page.getByText('Plan view', { exact: true }).or(page.getByText('Street view', { exact: true }))
  ).toBeVisible()
  await expect(page.getByRole('status')).toContainText('Reverse the gold car')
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
  await page.getByRole('button', { name: 'Build my drill' }).click()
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
  await page.getByRole('button', { name: 'Build my drill' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Choose a saved example', { timeout: 8000 })
  await expect(field).toHaveValue(note)
  await page.getByRole('button', { name: 'I lose my turn marker' }).click()
  await expect(page.getByRole('region', { name: 'Note reading' })).toContainText('Saved example')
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

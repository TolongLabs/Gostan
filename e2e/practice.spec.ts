import { expect, test } from '@playwright/test'
test('a guest can change the saved drill, drive to its cue and reset', async ({ page }) => {
  await page.goto('/practice')
  const choice = page.getByRole('combobox', { name: 'Saved example' })
  await choice.selectOption('marker')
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
  await page.getByRole('combobox', { name: 'Saved example' }).selectOption('marker')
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

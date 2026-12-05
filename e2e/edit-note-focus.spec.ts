import { expect, test } from '@playwright/test'
import { savedDrill } from '../src/lib/street/compose'

test.use({ launchOptions: { args: ['--disable-webgl'] }, reducedMotion: 'reduce' })

test('editing a saved example or returning to a personal note restores typing focus', async ({ page }) => {
  await page.goto('/plan')
  const field = page.getByRole('textbox')
  const note = 'Quiet lane okay lah.\nI hesitate when the horn sounds.  '
  const pickExample = page.getByRole('button', { name: 'I lose my turn marker' })
  const returnToNote = page.getByRole('button', { name: 'Return to my note' })
  await expect(field).toBeEnabled()
  await expect(field).not.toBeFocused()
  await field.fill(note)
  await pickExample.click()
  await returnToNote.click()
  await expect(field).toHaveValue(note)
  await expect(field).toBeFocused()
  await page.keyboard.type('Again')
  await expect(field).toHaveValue(note + 'Again')

  await pickExample.click()
  await page.getByRole('button', { name: 'Edit example' }).click()
  const example = 'A car waiting behind me is fine. Without a turn-in marker I start turning too late.'
  await expect(field).toHaveValue(example)
  await expect(field).toBeFocused()
  await page.keyboard.type(' Help.')
  await expect(field).toHaveValue(example + ' Help.')

  await returnToNote.click()
  await expect(field).toHaveValue(note + 'Again')
  await expect(field).toBeFocused()
  await page.keyboard.type(' please.')
  await expect(field).toHaveValue(note + 'Again please.')
})

test('editing a composed drill restores typing focus to the original note', async ({ page }) => {
  await page.route('**/api/compose', (route) =>
    route.fulfill({
      json: { source: 'Saved example', composition: savedDrill.composition }
    })
  )
  await page.goto('/plan')
  const field = page.getByRole('textbox')
  const note = savedDrill.note
  await field.fill(note)
  await page.getByRole('button', { name: /^Build .*drill/i }).click()
  await page.getByRole('region', { name: 'Your drill' }).getByRole('button', { name: 'Edit note' }).click()
  await expect(field).toHaveValue(note)
  await expect(field).toBeFocused()
  await page.keyboard.type(' More practice.')
  await expect(field).toHaveValue(note + ' More practice.')
})

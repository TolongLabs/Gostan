import { expect, test } from '@playwright/test'
import { compositions } from '../src/lib/street/compose'

test.use({ launchOptions: { args: ['--disable-webgl'] }, reducedMotion: 'reduce' })

test('a reviewed custom drill appears in History and retries the same stage from Analytics', async ({ page }) => {
  const fixture = compositions[0]
  const note = 'A note for this tab. ' + fixture.note
  const composition = { ...fixture.composition, course: 'reverse-bay', vehicle: 'sedan' }
  await page.route('**/api/compose', (route) => route.fulfill({ json: { source: 'Saved example', composition } }))
  await page.route('**/api/review', (route) => route.fulfill({ status: 503, json: { error: 'Offline' } }))
  await page.goto('/plan')
  await page.getByRole('textbox').fill(note)
  await page.getByRole('button', { name: 'Build my drill' }).click()
  await page.getByRole('region', { name: 'Your drill' }).getByRole('button', { name: 'Start my drill' }).click()
  const street = page.getByRole('region', { name: /Reverse Bay Parking\. Drive the Compact Sedan/ })
  const conditions = page.getByText('1 person crossing behind · Waiting car · 3 lengths · Automatic turn cue', {
    exact: true
  })
  await expect(conditions).toBeVisible()
  await street.focus()
  await page.keyboard.down('s')
  // The deck button; a kerb-touch prompt can show a second 'End and review'.
  const review = page.getByRole('button', { name: 'End and review' }).last()
  try {
    await expect(review).toBeEnabled()
  } finally {
    await page.keyboard.up('s')
    await page.keyboard.press('Space')
  }
  await review.click()
  await page
    .getByRole('region', { name: 'Attempt debrief' })
    .getByRole('link', { name: /View Session History/ })
    .click()
  const entry = page.getByRole('listitem').filter({ hasText: 'Compact Sedan' })
  await expect(entry).toContainText('Reverse Bay Parking')
  await expect(entry).toContainText(/custom/i)
  await page.reload()
  await expect(entry).toBeVisible()
  const saved = await page.evaluate(() => JSON.stringify(localStorage))
  for (const privateText of [note, fixture.composition.people!.quote, fixture.composition.stages[0].title]) {
    expect(saved).not.toContain(privateText)
  }

  await page.goto('/journal/analytics')
  await page.getByRole('link', { name: 'Retry this exercise' }).click()
  await expect(street).toBeVisible()
  await expect(page.getByText('Practice Step 1 of 3')).toBeVisible()
  await expect(conditions).toBeVisible()
  await page.reload()
  await expect(conditions).toBeVisible()
})

import { expect, test, type Page } from '@playwright/test'

test.use({ launchOptions: { args: ['--disable-webgl'] }, reducedMotion: 'reduce' })

async function cleanPark(page: Page, checkHorn = false) {
  // Drive through the normal keyboard events on the browser's controlled frame clock.
  await page.keyboard.down('s')
  // Speed builds up over about 0.45 s, so reverse straight a little longer before the turn.
  await page.clock.runFor(496)
  if (checkHorn) await expect(page.getByRole('status')).toContainText('Horn')
  await page.keyboard.down('a')
  await page.clock.runFor(1600)
  await page.keyboard.up('a')
  await page.keyboard.down('d')
  await page.clock.runFor(1800)
  await page.keyboard.up('d')
  await page.clock.runFor(720)
  await page.keyboard.up('s')
}

test('ending after a kerb touch opens the personal replay and a clean retry unlocks the next step', async ({
  page
}) => {
  test.setTimeout(60000)
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.goto('/practice')
  await expect(page.getByText('Plan view', { exact: true })).toBeVisible()
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  await page.keyboard.down('s')
  await page.keyboard.down('a')
  await page.clock.runFor(3800)
  await page.keyboard.up('a')
  await page.keyboard.up('s')
  await page.clock.runFor(48)
  // A kerb touch no longer ends the attempt; the learner ends it here.
  await page.getByRole('button', { name: 'End and review' }).first().click()
  const debrief = page.getByRole('region', { name: 'Attempt debrief' })
  const viewport = page.getByRole('region', { name: /Drive the .* with WASD or the arrow keys/ })
  await expect(debrief).toContainText('1 kerb touch')
  await expect(debrief).toContainText('Attempt ended before parking')
  await expect(debrief).toContainText('without contact to unlock step 2')
  await debrief.getByRole('button', { name: 'Retry this step' }).click()
  await expect(viewport).toBeFocused()
  for (const step of [1, 2, 3]) {
    if (step === 3) await page.clock.runFor(12000)
    await cleanPark(page, step === 3)
    await expect(debrief).toContainText('Parked in the bay')
    await expect(debrief).toContainText('0 kerb touches')
    await expect(debrief).toContainText(step < 3 ? `You can now start step ${step + 1}` : 'Final Step Complete')
    if (step === 1) {
      await debrief.getByText('Compare this attempt', { exact: true }).click()
      const previous = debrief.getByText('Previous attempt', { exact: true }).locator('..')
      const current = debrief.getByText('This attempt', { exact: true }).locator('..')
      await expect(previous.getByText('1 touch', { exact: true })).toBeVisible()
      await expect(current.getByText('0 touches', { exact: true })).toBeVisible()
    }
    if (step < 3) {
      await debrief.getByRole('button', { name: 'Advance to step ' + (step + 1) }).click()
      await expect(viewport).toBeFocused()
    }
  }
  await expect(debrief.getByRole('button', { name: /Advance/ })).toHaveCount(0)
})

test('back to street restores driving focus after watching an example', async ({ page }) => {
  await page.goto('/practice')
  await expect(page.getByText('Plan view', { exact: true })).toBeVisible()
  const viewport = page.getByRole('region', { name: /Drive the .* with WASD or the arrow keys/ })
  const debrief = page.getByRole('region', { name: 'Attempt debrief' })
  await page.getByRole('button', { name: 'Watch an example correction' }).click()
  await expect(debrief.getByRole('heading', { name: 'How to park without contact' })).toBeVisible()
  await expect(debrief).toContainText('Parked in the bay.')
  await expect(debrief).toContainText('0 kerb touches')
  await expect(debrief.getByLabel('Overhead replay of a clean park')).toBeVisible()
  await expect(debrief.getByRole('button', { name: /Advance/ })).toHaveCount(0)
  await expect(viewport).toBeHidden()
  await debrief.getByRole('button', { name: 'Back to street' }).click()
  await expect(debrief).toBeHidden()
  await expect(viewport).toBeFocused()
})

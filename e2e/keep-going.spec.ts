import { expect, test } from '@playwright/test'

test.use({ launchOptions: { args: ['--disable-webgl'] }, reducedMotion: 'reduce' })

test('a kerb touch keeps the attempt going until the learner chooses End and review', async ({ page }) => {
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
  await page.clock.runFor(480)

  const debrief = page.getByRole('region', { name: 'Attempt debrief' })
  const prompt = page.getByRole('group', { name: 'After a kerb touch' })
  await expect(page.getByText('Kerb touches · 1')).toBeVisible()
  await expect(page.getByText('Kerb touched · pull clear and keep going, or End and review.')).toBeAttached()
  await expect(debrief).toBeHidden()
  await expect(prompt.getByRole('button', { name: 'End and review' })).toBeVisible()
  await expect(prompt.getByRole('button', { name: 'Restart' })).toBeVisible()

  // The car still drives: pull forward, clear of the kerb.
  await page.keyboard.down('w')
  await page.clock.runFor(800)
  await expect(page.locator('b').filter({ hasText: /^D$/ })).toBeVisible()
  await page.keyboard.up('w')
  await page.keyboard.press(' ')
  await page.clock.runFor(48)
  await expect(debrief).toBeHidden()

  await prompt.getByRole('button', { name: 'End and review' }).click()
  await expect(debrief).toBeVisible()
  await expect(debrief).toContainText('1 kerb touch')
  await expect(debrief).toContainText('Attempt ended before parking')
})

import { expect, test } from '@playwright/test'

for (const theme of ['light', 'dark'] as const) {
  test(`the Current Practice card keeps readable text over the photo in the ${theme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.addInitScript((scheme) => localStorage.setItem('theme', scheme), theme)
    await page.goto('/journal', { waitUntil: 'domcontentloaded' })
    const card = page.getByRole('link', { name: /Current Practice/ })
    await expect(card.getByRole('heading', { name: 'Your First Practice' })).toBeVisible()
    for (const label of [card.getByText('Current Practice', { exact: true }), card.locator('h2'), card.locator('p')]) {
      await expect(label).toHaveCSS('color', 'rgb(245, 242, 230)')
    }
    await expect(card.locator('small')).toHaveCSS('color', 'rgb(237, 233, 200)')
  })
}

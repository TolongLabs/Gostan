import { expect, test } from '@playwright/test'

test('a visitor signs in as a guest and reaches the plan', async ({ page }) => {
  await page.goto('/sign-up')
  await expect(page).toHaveURL(/\/sign-in$/)
  await page.getByRole('link', { name: 'Sign in as Guest' }).click()
  await expect(page).toHaveURL(/\/plan$/)
})

test('anonymous visitors are sent to sign-in', async ({ page }) => {
  await page.goto('/dashboard')
  await expect(page).toHaveURL(/\/sign-in$/)
})

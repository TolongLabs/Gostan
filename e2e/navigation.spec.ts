import { expect, test } from '@playwright/test'

for (const viewport of [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 800 }
]) {
  test(`a new visitor starts parking practice and navigates the workspace on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await page.goto('/')
    const start = page.getByRole('link', { name: 'Start parking practice', exact: true })
    await expect(start).toBeVisible()
    await expect(start).toBeInViewport()
    await start.click()
    await expect(page).toHaveURL(/\/plan$/)

    async function workspaceNavigation() {
      if (viewport.width <= 760) {
        await page.getByRole('button', { name: 'Open workspace navigation' }).click()
        return page
          .getByRole('dialog', { name: 'Workspace navigation' })
          .getByRole('navigation', { name: 'Workspace', exact: true })
      }
      return page.getByRole('navigation', { name: 'Workspace', exact: true })
    }

    let navigation = await workspaceNavigation()
    await expect(navigation.getByRole('link', { name: 'Practice Plan', exact: true })).toHaveAttribute(
      'aria-current',
      'page'
    )
    await navigation.getByRole('link', { name: 'History', exact: true }).click()
    await expect(page).toHaveURL(/\/journal\/history$/)

    navigation = await workspaceNavigation()
    await expect(navigation.getByRole('link', { name: 'History', exact: true })).toHaveAttribute('aria-current', 'page')
    await navigation.getByRole('link', { name: 'Practice Plan', exact: true }).click()
    await expect(page).toHaveURL(/\/plan$/)

    navigation = await workspaceNavigation()
    await expect(navigation.getByRole('link', { name: 'Practice Plan', exact: true })).toHaveAttribute(
      'aria-current',
      'page'
    )
    if (viewport.width <= 760) {
      await page.getByRole('button', { name: 'Close workspace navigation' }).click()
    }
  })
}

test('resizing an open mobile drawer focuses the desktop current link without losing the plan', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/plan')
  const note = 'I lose my turn marker when a car is waiting.'
  const field = page.getByRole('textbox')
  const trigger = page.getByRole('button', { name: 'Open workspace navigation' })
  const drawer = page.locator('dialog.ll-drawer')
  const currentLink = page.locator('.ll-rail').getByRole('link', { name: 'Practice Plan', exact: true })

  await field.fill(note)
  await trigger.click()
  await expect(drawer).toBeVisible()
  await page.setViewportSize({ width: 1024, height: 844 })
  await expect(drawer).toHaveJSProperty('open', false)
  await expect(currentLink).toBeVisible()
  await expect(currentLink).toHaveAttribute('aria-current', 'page')
  await expect(currentLink).toBeFocused()
  await expect(field).toHaveValue(note)

  await page.setViewportSize({ width: 390, height: 844 })
  await trigger.click()
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveJSProperty('open', false)
  await expect(trigger).toBeFocused()

  await trigger.click()
  await drawer.getByRole('button', { name: 'Close workspace navigation' }).click()
  await expect(drawer).toHaveJSProperty('open', false)
  await expect(trigger).toBeFocused()

  await field.focus()
  await page.setViewportSize({ width: 1024, height: 844 })
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
  await expect(field).toBeFocused()
  await expect(field).toHaveValue(note)
})

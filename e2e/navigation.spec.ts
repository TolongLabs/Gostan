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
  const drawer = page.getByRole('dialog', { name: 'Workspace navigation' })
  const currentLink = page.locator('.ll-rail').getByRole('link', { name: 'Practice Plan', exact: true })

  await expect(page.getByRole('heading', { name: 'Create Practice Plan' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'What Makes Parking Hard?' })).toBeVisible()
  await field.fill(note)
  await trigger.click()
  await expect(drawer).toBeVisible()
  await page.setViewportSize({ width: 768, height: 844 })
  await expect(drawer).not.toBeVisible()
  await expect(currentLink).toBeVisible()
  await expect(currentLink).toHaveAttribute('aria-current', 'page')
  await expect(currentLink).toBeFocused()
  await expect(field).toHaveValue(note)

  await page.setViewportSize({ width: 390, height: 844 })
  await trigger.click()
  await page.keyboard.press('Escape')
  await expect(drawer).not.toBeVisible()
  await expect(trigger).toBeFocused()

  await trigger.click()
  await drawer.getByRole('button', { name: 'Close workspace navigation' }).click()
  await expect(drawer).not.toBeVisible()
  await expect(trigger).toBeFocused()

  await field.focus()
  await page.setViewportSize({ width: 1024, height: 844 })
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
  await expect(field).toBeFocused()
  await expect(field).toHaveValue(note)
})

test('the phone masthead owns the settings title and the drawer restores focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/settings')
  const masthead = page.locator('.ll-mobilebar')
  const title = page.getByRole('heading', { name: 'Simulator Settings', exact: true, level: 1 })
  const trigger = page.getByRole('button', { name: 'Open workspace navigation' })
  const drawer = page.getByRole('dialog', { name: 'Workspace navigation' })

  await expect(masthead).toHaveCSS('height', '56px')
  await expect(title).toHaveCount(1)
  await expect(masthead.getByRole('heading', { name: 'Simulator Settings' })).toBeVisible()
  await trigger.click()
  await expect(drawer).toBeVisible()
  await expect(drawer).toHaveCSS('width', '280px')
  await page.keyboard.press('Escape')
  await expect(drawer).not.toBeVisible()
  await expect(trigger).toBeFocused()
})

test.describe('workspace rail preference', () => {
  test.use({ hasTouch: true })

  for (const width of [768, 1024, 1440]) {
    test(`the brand toggles the rail by touch and keyboard at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/journal')
      const rail = page.locator('.ll-rail')
      const collapse = rail.getByRole('button', { name: 'Collapse navigation' })
      const expand = rail.getByRole('button', { name: 'Expand navigation' })

      await expect(rail).toHaveCSS('width', '248px')
      await collapse.tap()
      await expect(rail).toHaveCSS('width', '80px')
      await expect(rail.getByRole('link', { name: 'Gostan Home' })).toBeVisible()
      await rail.getByRole('link', { name: 'History', exact: true }).tap()
      await expect(page).toHaveURL(/\/journal\/history$/)
      await expect(rail).toHaveCSS('width', '80px')

      await expand.focus()
      await expand.press('Enter')
      await expect(rail).toHaveCSS('width', '248px')
      await rail.getByRole('link', { name: 'Overview', exact: true }).click()
      await expect(page).toHaveURL(/\/journal$/)
      await expect(rail).toHaveCSS('width', '248px')
    })
  }
})

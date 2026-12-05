import { expect, test } from '@playwright/test'
test.use({
  launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  reducedMotion: 'reduce'
})

const twoWorries = 'I panic when people walk behind my car while I reverse, and when a car waits close behind me.'

test('a note naming two worries builds one drill with both, next to the exact words', async ({ page }) => {
  await page.goto('/plan')
  await page.getByRole('textbox').fill(twoWorries)
  await page.getByRole('button', { name: 'Build a drill from my words' }).click()
  const drill = page.getByRole('region', { name: 'Your drill' })
  const people = drill.getByRole('row', { name: /People walking behind the car/ })
  const car = drill.getByRole('row', { name: /A car waiting behind you/ })
  await expect(people).toContainText('2 people at the hardest step')
  await expect(people).toContainText('“people walk behind my car while I reverse”')
  await expect(car).toContainText('1 car length away at the hardest step')
  await expect(car).toContainText('“a car waits close behind me”')
  await expect(drill).toContainText('Saved example')
  await expect(drill).toContainText('Its driver sounds the horn.')
  await page.screenshot({ path: 'test-results/compose-drill.png', fullPage: true })
  await drill.getByRole('button', { name: 'Start my drill' }).click()
  await expect(page.getByRole('heading', { name: 'Easy Start' })).toBeVisible()
  await expect(page.getByText('1 person crossing behind · Waiting car · 3 lengths · Automatic turn cue')).toBeVisible()
})

test('a learner drives a ready-made drill while theirs is composed, then sees it', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/compose', async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/plan')
  await page.getByRole('textbox').fill(twoWorries)
  await page.getByRole('button', { name: 'Build a drill from my words' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Building your drill' })).toContainText(
    'Saved drill · not built from your note'
  )
  await page.getByRole('button', { name: 'Drive a saved drill while you wait' }).click()
  await expect(page.getByText('Saved drill · “A car waiting behind me” · “without the turn cue”')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Building your drill' })).toBeVisible()
  release()
  await page.getByRole('button', { name: 'See my drill' }).click()
  await expect(page.getByRole('region', { name: 'Your drill' })).toContainText(
    '“people walk behind my car while I reverse”'
  )
})

test('a failed AI call offers a saved drill that says it is saved', async ({ page }) => {
  await page.goto('/plan')
  await page.getByRole('textbox').fill('Bila van tunggu belakang I rush the turn.')
  await page.getByRole('button', { name: 'Build a drill from my words' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('offline')
  const saved = page.getByRole('region', { name: 'Saved drill' })
  await expect(saved).toContainText('Saved drill · not built from your note')
  await saved.getByRole('button', { name: 'Drive the saved drill' }).click()
  await expect(page.getByText('Saved drill · “A car waiting behind me”')).toBeVisible()
})

test('a stalled AI call stops waiting and offers the saved drill', async ({ page }) => {
  await page.route('**/api/compose', () => {})
  await page.goto('/plan')
  await page.getByRole('textbox').fill(twoWorries)
  await page.getByRole('button', { name: 'Build a drill from my words' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('could not build your drill in time', {
    timeout: 15_000
  })
  await expect(page.getByRole('region', { name: 'Saved drill' })).toBeVisible()
})

test('a worry the drills cannot show is refused in plain words', async ({ page }) => {
  await page.goto('/plan')
  await page.getByRole('textbox').fill('I struggle with basement pillars at night.')
  await page.getByRole('button', { name: 'Build a drill from my words' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    'We could not build this drill. “basement pillars at night” is not something these drills can show yet. Drills can add a car waiting behind you, take away the turn cue, or have people walk behind the car.'
  )
})

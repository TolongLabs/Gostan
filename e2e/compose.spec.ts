import { expect, test } from '@playwright/test'
test.use({
  launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  reducedMotion: 'reduce'
})

const twoWorries = 'I panic when people walk behind my car while I reverse, and when a car waits close behind me.'

test('a note naming two worries builds one drill with both, next to the exact words', async ({ page }) => {
  await page.goto('/plan')
  await page.getByRole('textbox').fill(twoWorries)
  await page.getByRole('button', { name: 'Build my drill' }).click()
  const drill = page.getByRole('region', { name: 'Your drill' })
  const people = drill.getByRole('row', { name: /People walking behind the car/ })
  const car = drill.getByRole('row', { name: /A car waiting behind you/ })
  await expect(people).toContainText('Up to 3 people')
  await expect(people).toContainText('“people walk behind my car while I reverse”')
  await expect(car).toContainText('As close as 1 car length')
  await expect(car).toContainText('“a car waits close behind me”')
  await expect(drill).toContainText('Saved example')
  const stages = drill.getByRole('list', { name: 'Drill stages' }).getByRole('listitem')
  await expect(stages).toHaveCount(3)
  await expect(stages.nth(0)).toContainText('One Person, Car Far Back')
  await expect(stages.nth(1)).toContainText('2 people crossing together · Waiting car · 2 lengths · Automatic turn cue')
  await expect(stages.nth(2)).toContainText('Three People, Car Close')
  await expect(stages.nth(2)).toContainText('3 people crossing together · Waiting car · 1 length')
  await page.screenshot({ path: 'test-results/compose-drill.png', fullPage: true })
  await drill.getByRole('button', { name: 'Start my drill' }).click()
  await expect(page.getByRole('heading', { name: 'One Person, Car Far Back' })).toBeVisible()
  await expect(page.getByText('1 person crossing behind · Waiting car · 3 lengths · Automatic turn cue')).toBeVisible()
})

test('stages that do not get harder are refused in one sentence and fixed rising stages play', async ({ page }) => {
  const reply = await (await page.request.post('/api/compose', { data: { note: twoWorries } })).json()
  const [one, two, three] = reply.composition.stages
  await page.route('**/api/compose', (route) =>
    route.fulfill({
      json: { composition: { ...reply.composition, stages: [one, three, two] }, source: 'Composed by AI' }
    })
  )
  await page.goto('/plan')
  await page.getByRole('textbox').fill(twoWorries)
  await page.getByRole('button', { name: 'Build my drill' }).click()
  const drill = page.getByRole('region', { name: 'Your drill' })
  await expect(drill.getByRole('note')).toHaveText(
    "The AI's stages did not get harder each time, so these stages follow fixed rules built from your words instead."
  )
  const stages = drill.getByRole('list', { name: 'Drill stages' }).getByRole('listitem')
  await expect(stages.nth(0)).toContainText('Easy Start')
  await expect(stages.nth(2)).toContainText('Your Full Drill')
  await expect(stages.nth(2)).toContainText('3 people crossing together · Waiting car · 1 length')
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
  await page.getByRole('button', { name: 'Build my drill' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Building your drill' })).toContainText(
    'Saved drill · not built from your note'
  )
  await page.getByRole('button', { name: 'Drive a saved drill while you wait' }).click()
  await page.getByRole('button', { name: 'Setup', exact: true }).click()
  await expect(page.getByText('Saved drill · “A car waiting behind me” · “without the turn cue”')).toBeVisible()
  await page.keyboard.press('Escape')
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
  await page.getByRole('button', { name: 'Build my drill' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('offline')
  const saved = page.getByRole('region', { name: 'Saved drill' })
  await expect(saved).toContainText('Saved drill · not built from your note')
  await saved.getByRole('button', { name: 'Drive the saved drill' }).click()
  await page.getByRole('button', { name: 'Setup', exact: true }).click()
  await expect(page.getByText('Saved drill · “A car waiting behind me”')).toBeVisible()
})

test('a stalled AI call stops waiting and offers the saved drill', async ({ page }) => {
  await page.route('**/api/compose', () => {})
  await page.goto('/plan')
  await page.getByRole('textbox').fill(twoWorries)
  await page.getByRole('button', { name: 'Build my drill' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('could not build your drill in time', {
    timeout: 20_000
  })
  await expect(page.getByRole('region', { name: 'Saved drill' })).toBeVisible()
})

test('a worry the drills cannot show is refused in plain words', async ({ page }) => {
  await page.goto('/plan')
  await page.getByRole('textbox').fill('I struggle with basement pillars at night.')
  await page.getByRole('button', { name: 'Build my drill' }).click()
  // The note reader runs next as the fallback; offline it adds one line after the refusal.
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'We could not build this drill. “basement pillars at night” is not something these drills can show yet. Drills can add a car waiting behind you, take away the turn cue, or have people walk behind the car.'
  )
  await expect(page.getByRole('region', { name: 'Saved drill' })).toBeVisible()
})

test('one button falls back to the note reader when no drill can be built', async ({ page }) => {
  await page.goto('/plan')
  await expect(page.getByRole('button', { name: 'Read my note' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Build my drill' }).click()
  const reading = page.getByRole('region', { name: 'Note reading' })
  await expect(reading).toContainText('the car behind creeps closer')
  await expect(reading).toContainText('Saved example')
})

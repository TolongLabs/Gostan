import { expect, test } from '@playwright/test'

test.use({ launchOptions: { args: ['--disable-webgl'] }, reducedMotion: 'reduce' })

test('browser Back and Forward connect a guest plan with the selected exercise', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Start parking practice' }).first().click()
  await page.getByRole('button', { name: 'I lose my turn marker' }).click()
  const course = page.getByRole('radio', { name: 'Reverse Bay Parking' })
  const car = page.getByLabel('Practice Vehicle')
  await course.check()
  await car.selectOption('sedan')
  const note = await page.locator('blockquote').innerText()
  await page.getByRole('button', { name: 'Start practice' }).click()
  const street = page.getByLabel(/Drive the Compact Sedan/)
  await expect(street).toBeVisible()
  await page.goBack()
  await expect(page.locator('blockquote')).toHaveText(note)
  await expect(course).toBeChecked()
  await expect(car).toHaveValue('sedan')
  await page.goForward()
  await expect(street).toBeVisible()
  await page.reload()
  await expect(street).toBeVisible()
  await page.getByRole('button', { name: 'Setup', exact: true }).click()
  await page.getByRole('button', { name: 'Return to my practice plan' }).click()
  await expect(page.locator('blockquote')).toHaveText(note)
  await expect(page).toHaveURL(/\/plan$/)
})

test('a composed drive returns to its reviewed drill without another request', async ({ page }) => {
  let requests = 0
  await page.route('**/api/compose', (route) => {
    requests++
    return route.fulfill({
      json: {
        source: 'Saved example',
        composition: {
          course: 'reverse-bay',
          vehicle: 'sedan',
          waitingCar: { quote: 'cars behind me' },
          turnCue: null,
          people: { quote: 'people crossing' },
          unsupported: null,
          stages: [
            {
              title: 'Easy Start',
              text: 'One person crosses while a car waits far back.',
              people: [{ startSeconds: 0.5, speed: 1.3 }],
              waitingCarLengths: 3,
              cue: 'auto'
            },
            {
              title: 'A Little Harder',
              text: 'Two people cross and the car comes closer.',
              people: [
                { startSeconds: 0.5, speed: 1.3 },
                { startSeconds: 1.5, speed: 1.2 }
              ],
              waitingCarLengths: 2,
              cue: 'auto'
            },
            {
              title: 'Your Full Drill',
              text: 'Three people cross with a car close behind.',
              people: [
                { startSeconds: 0.5, speed: 1.2 },
                { startSeconds: 1.1, speed: 1.05 },
                { startSeconds: 1.7, speed: 0.9 }
              ],
              waitingCarLengths: 1,
              cue: 'auto'
            }
          ]
        }
      }
    })
  })
  await page.goto('/plan')
  await page.getByRole('textbox').fill('I worry about people crossing and cars behind me.')
  await page.getByRole('button', { name: 'Build my drill' }).click()
  const drill = page.getByRole('region', { name: 'Your drill' })
  await drill.getByRole('button', { name: 'Start my drill' }).click()
  const street = page.getByRole('heading', { name: 'Easy Start' })
  await expect(street).toBeVisible()
  expect(page.url()).not.toContain('crossing')
  await page.goBack()
  await expect(drill).toContainText('cars behind me')
  await page.goForward()
  await expect(street).toBeVisible()
  await page.reload()
  await expect(street).toBeVisible()
  await page.getByRole('button', { name: 'Setup', exact: true }).click()
  await page.getByRole('button', { name: 'Return to my practice plan' }).click()
  await expect(drill).toContainText('people crossing')
  expect(requests).toBe(1)
})

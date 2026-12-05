import { expect, test } from '@playwright/test'

// Like training-range.spec.ts: the plan view drives the same simulation without a GPU.
test.use({ launchOptions: { args: ['--disable-webgl'] } })

// Forward on right lock, brake, reverse on left lock, brake, forward on right lock, brake.
// Timings found by simulating the keyboard ramp; each move has a couple of frames of slack.
test('the three-point turn station turns the MPV around between the kerbs', async ({ page }) => {
  test.setTimeout(90000)
  await page.clock.install({ time: new Date('2026-12-05T01:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-05T01:03:00Z'))
  await page.goto('/practice?course=range-three-point&vehicle=mpv')
  await expect(page.getByText('Plan view', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Three-Point Turn' })).toBeVisible()
  const controls = page.getByRole('region', { name: 'Practice controls' })
  await expect(controls).toContainText('JPJ-style training range')
  const move = async (drive: string, steer: string, ms: number) => {
    await page.keyboard.down(drive)
    await page.keyboard.down(steer)
    await page.clock.runFor(ms)
    await page.keyboard.up(drive)
    await page.keyboard.down(' ')
    await page.clock.runFor(496)
    await page.keyboard.up(' ')
    await page.keyboard.up(steer)
  }
  await move('w', 'd', 3040)
  await move('s', 'a', 1600)
  await page.keyboard.down('w')
  await page.keyboard.down('d')
  await page.clock.runFor(3840)
  await page.keyboard.up('d')
  await page.keyboard.up('w')
  await page.keyboard.down(' ')
  await page.clock.runFor(704)
  await page.keyboard.up(' ')
  const review = page.getByRole('region', { name: 'Attempt debrief' })
  await expect(review).toContainText('Turned around in three moves.')
  await expect(review).toContainText('Three-Point Turn · Family MPV')
  await expect(review).toContainText('0 kerb touches')
})

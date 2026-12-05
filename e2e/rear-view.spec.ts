import { expect, test } from '@playwright/test'

test.use({
  launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  reducedMotion: 'reduce'
})

test('the practice step leaves the Follow rear view clear as the window resizes', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/practice')
  const mirror = page.getByText('Rear view', { exact: true })
  const step = page.getByRole('heading', { level: 1 }).locator('..')
  const tools = page.getByRole('button', { name: 'Simulator settings' }).locator('../..')
  const street = page.getByRole('region', { name: /Drive the/ }).locator('canvas')
  await expect(mirror).toBeHidden()
  await page.getByRole('button', { name: 'View: Training', exact: true }).click()
  await expect(mirror).toBeVisible()

  for (const [width, height] of [
    [675, 477],
    [844, 390],
    [390, 844],
    [1366, 768],
    [1024, 768],
    [1931, 845]
  ]) {
    await page.setViewportSize({ width, height })
    const card = (await step.boundingBox())!
    const inset = (await mirror.boundingBox())!
    const horizontalGap = Math.max(card.x - inset.x - inset.width, inset.x - card.x - card.width)
    const verticalGap = Math.max(card.y - inset.y - inset.height, inset.y - card.y - card.height)
    expect.soft(Math.max(horizontalGap, verticalGap), `${width} × ${height} clearance`).toBeGreaterThanOrEqual(2)
    const toolbar = (await tools.boundingBox())!
    expect
      .soft(inset.y - toolbar.y - toolbar.height, `${width} × ${height} toolbar clearance`)
      .toBeGreaterThanOrEqual(2)

    // The frame is HTML, but the camera image is drawn into a WebGL scissor rectangle.
    await expect
      .poll(() =>
        street.evaluate((canvas: HTMLCanvasElement, frame) => {
          const gl = canvas.getContext('webgl2')!
          const [x, y, w, h] = gl.getParameter(gl.SCISSOR_BOX) as Int32Array
          const bounds = canvas.getBoundingClientRect()
          const scaleX = bounds.width / gl.drawingBufferWidth
          const scaleY = bounds.height / gl.drawingBufferHeight
          return Math.max(
            Math.abs(bounds.left + x * scaleX - frame.x),
            Math.abs(bounds.bottom - (y + h) * scaleY - frame.y),
            Math.abs(w * scaleX - frame.width),
            Math.abs(h * scaleY - frame.height)
          )
        }, inset)
      )
      .toBeLessThan(3)
  }

  await page.getByRole('button', { name: 'View: Follow', exact: true }).click()
  await expect(page.getByRole('button', { name: "View: Driver's Seat", exact: true })).toBeVisible()
  await expect(mirror).toBeHidden()
})

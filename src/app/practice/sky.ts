import * as T from 'three'

// A small local sky supplies both the horizon and the reflections in car glass.
export function districtSky(night: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const sky = ctx.createLinearGradient(0, 0, 0, 256)
  const stops = night
    ? ['#253d62', '#526b88', '#a38c86', '#514e52', '#303b40']
    : ['#7597b5', '#b7cbd5', '#f4dec3', '#aaac9d', '#77836f']
  for (const [i, position] of [0, 0.32, 0.5, 0.62, 1].entries()) sky.addColorStop(position, stops[i])
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 512, 256)
  const glow = ctx.createRadialGradient(369, 106, 1, 369, 106, 67)
  glow.addColorStop(0, night ? 'rgba(255,201,159,.32)' : 'rgba(255,240,204,.9)')
  glow.addColorStop(1, 'rgba(255,224,179,0)')
  ctx.fillStyle = glow
  ctx.fillRect(290, 39, 158, 135)
  // Long, low contrast ribbons stay behind the roofs.
  for (let i = 0; i < 13; i++) {
    const x = (37 + i * 97) % 512,
      y = 76 + ((i * 17) % 32)
    const cloud = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    cloud.addColorStop(0, night ? 'rgba(201,185,193,.10)' : 'rgba(255,247,232,.24)')
    cloud.addColorStop(1, 'rgba(255,249,239,0)')
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(21 + (i % 5) * 6, 1.4 + (i % 3))
    ctx.fillStyle = cloud
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  const texture = new T.CanvasTexture(canvas)
  texture.mapping = T.EquirectangularReflectionMapping
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

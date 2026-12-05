import * as T from 'three'

// CC0 photo textures from Poly Haven, stored in public/gostan/street (see CREDITS.md there).
// Served from the app itself, so the street works offline. Each image loads once per page and
// every tiling of it shares one Source, so the GPU holds one copy.
type Photo = {
  source: T.TextureSource<HTMLImageElement | null>
  ready: boolean
  loaded: Promise<void>
  users: Set<T.Texture>
}
const photos = new Map<string, Photo>()

// Resolves once every photo requested so far has arrived (or failed), so the view can repaint.
export function surfacesReady() {
  return Promise.all([...photos.values()].map((photo) => photo.loaded)).then(() => undefined)
}

function tiled(name: string, colour: boolean, repeatX: number, repeatY: number, anisotropy: number) {
  let photo = photos.get(name)
  if (!photo) {
    const source = new T.TextureSource<HTMLImageElement | null>(null),
      users = new Set<T.Texture>()
    const entry: Photo = {
      source,
      ready: false,
      users,
      loaded: new Promise((done) =>
        new T.ImageLoader().load(
          `/gostan/street/${name}.webp`,
          (image) => {
            source.data = image
            entry.ready = true
            for (const texture of users) texture.needsUpdate = true
            users.clear()
            done()
          },
          undefined,
          () => done()
        )
      )
    }
    photos.set(name, entry)
    photo = entry
  }
  const texture = new T.Texture<HTMLImageElement | null>()
  texture.source = photo.source
  texture.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.set(repeatX, repeatY)
  texture.anisotropy = anisotropy
  if (photo.ready) texture.needsUpdate = true
  else photo.users.add(texture)
  return texture
}

// A paved surface `width` by `depth` metres, with one texture tile every `tile` metres.
export function surface(
  kind: 'asphalt' | 'pavement',
  width: number,
  depth: number,
  tile: number,
  anisotropy: number,
  tint: T.ColorRepresentation = 0xffffff,
  gain = 1,
  turn = 0
) {
  // A quarter turn runs the photo's cracks along the street. three rotates before it scales,
  // so the repeats swap with the turn.
  const across = Math.abs(Math.sin(turn)) > 0.5
  const repeatX = (across ? depth : width) / tile,
    repeatY = (across ? width : depth) / tile
  const map = tiled(`${kind}-color`, true, repeatX, repeatY, anisotropy),
    normalMap = tiled(`${kind}-normal`, false, repeatX, repeatY, anisotropy)
  map.rotation = normalMap.rotation = turn
  const material = new T.MeshStandardMaterial({
    color: tint,
    map,
    normalMap,
    normalScale: new T.Vector2(0.8, 0.8),
    roughness: kind === 'asphalt' ? 0.93 : 0.86
  })
  // The photos are albedo-dark; gain lifts them to the street's painted brightness.
  material.color.multiplyScalar(gain)
  return material
}

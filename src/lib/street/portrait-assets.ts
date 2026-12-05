import 'server-only'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

// A public build with only the four stills never requests the licensed runtime.
export function hasLivePortrait() {
  return existsSync(join(process.cwd(), 'public', 'gostan', 'live', 'ready.json'))
}

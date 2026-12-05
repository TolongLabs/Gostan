/**
 * Pure helpers behind `bun hack`. No I/O here, so every rule is unit-tested in lib.test.ts.
 */

export type Event = {
  name: string
  /** ISO time hacking starts, with offset. */
  start: string
  /** ISO time of code freeze, with offset. */
  freeze: string
  brief: string
}

export type HackConfig = { event: Event; vercel?: { project?: string } }

/** "3h 05m left", "freeze passed 12m ago", or "starts in 1d 2h". */
export function freezeCountdown(event: Event, now: Date): string {
  const start = Date.parse(event.start)
  const freeze = Date.parse(event.freeze)
  if (Number.isNaN(freeze)) return 'times not set: fill event.start and event.freeze in hackathon.json'
  if (now.getTime() < start) return `starts in ${duration(start - now.getTime())}`
  const left = freeze - now.getTime()
  if (left < 0) return `code freeze passed ${duration(-left)} ago`
  return `${duration(left)} to code freeze`
}

export function duration(ms: number): string {
  const minutes = Math.floor(ms / 60_000)
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const mins = minutes % 60
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m`
  return `${mins}m`
}

/** Paths `bun hack new` leaves behind: build history of the template itself, local state, caches. */
const NEVER_COPY = [/^docs\/superpowers\//, /^\.fanout\//, /^\.data\//, /^node_modules\//, /^graphify-out\//]

export function shouldCopy(path: string): boolean {
  return !NEVER_COPY.some((re) => re.test(path))
}

/** npm package names: lowercase, url-safe, at most 214 characters. */
export function packageName(dir: string): string {
  const base = dir.split(/[\\/]/).filter(Boolean).pop() ?? 'hackathon-app'
  const name = base
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[._-]+|[-]+$/g, '')
  return (name || 'hackathon-app').slice(0, 214)
}

/** Parse KEY=value lines the way dotenv does (quotes, inline comments). Values never leave this function's caller. */
export function parseEnv(text: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq < 1) continue
    const key = line
      .slice(0, eq)
      .replace(/^export\s+/, '')
      .trim()
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue
    let value = line.slice(eq + 1).trim()
    const quote = value.length > 1 && (value[0] === '"' || value[0] === "'") ? value[0] : ''
    if (quote) {
      const close = value.indexOf(quote, 1)
      value = close === -1 ? value.slice(1) : value.slice(1, close)
    } else {
      value = value.split(/\s+#/)[0].trim()
    }
    out.set(key, value)
  }
  return out
}

/** Keys only meaningful on a laptop. `env push` skips them; the deploy sets its own URLs. */
const LOCAL_ONLY = new Set(['PGLITE_DATA_DIR', 'NODE_ENV'])

/** Any scheme (http, postgres, redis...) pointing at this machine. */
const LOCAL_URL = /^[a-z][a-z0-9+.-]*:\/\/([^/@]+@)?(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])([:/]|$)/i

/** What `bun hack env push` sends: non-empty values, minus local-only keys and localhost URLs. */
export function deployableEnv(env: Map<string, string>): Map<string, string> {
  const out = new Map<string, string>()
  for (const [key, value] of env) {
    if (!value || LOCAL_ONLY.has(key)) continue
    if (LOCAL_URL.test(value)) continue
    out.set(key, value)
  }
  return out
}

/** "1.10.2" >= "1.4" compared numerically; tolerates a leading "v". */
export function versionAtLeast(actual: string, minimum: string): boolean {
  const a = actual.replace(/^v/, '').split('.').map(Number)
  const m = minimum.split('.').map(Number)
  for (let i = 0; i < m.length; i++) {
    const x = a[i] ?? 0
    if (Number.isNaN(x)) return false
    if (x !== m[i]) return x > m[i]
  }
  return true
}

/** Default commit message for `bun hack ship` with no message: still a valid conventional header. */
export function wipMessage(now: Date): string {
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  return `chore: checkpoint ${hh}:${mm}`
}

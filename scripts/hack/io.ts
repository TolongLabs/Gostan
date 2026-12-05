/** Shared process and console helpers for the `bun hack` commands. */
import { spawnSync, type SpawnSyncOptions } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { parseEnv } from './lib'

/** Repository root: scripts/hack.ts lives one level below it. */
export const ROOT = resolve(dirname(process.argv[1] ?? '.'), '..')

/** Set once by scripts/hack.ts from --dry-run. */
export const state = { dryRun: false }

export const green = (s: string) => `\x1b[32m${s}\x1b[0m`
export const red = (s: string) => `\x1b[31m${s}\x1b[0m`
export const yellow = (s: string) => `\x1b[33m${s}\x1b[0m`
export const dim = (s: string) => `\x1b[2m${s}\x1b[0m`

export function run(cmd: string, argv: string[], options: SpawnSyncOptions = {}) {
  return spawnSync(cmd, argv, { stdio: 'inherit', cwd: ROOT, ...options })
}

/** stdout of a command, trimmed; '' when it fails or is missing. */
export function out(cmd: string, argv: string[], cwd = ROOT): string {
  const r = spawnSync(cmd, argv, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  return r.status === 0 ? r.stdout.trim() : ''
}

/** Run a command; exit on failure. Prints instead of running under --dry-run. */
export function must(cmd: string, argv: string[], options: SpawnSyncOptions = {}) {
  if (state.dryRun) return console.log(dim(`$ ${cmd} ${argv.join(' ')}`))
  const r = run(cmd, argv, options)
  if (r.status !== 0) fail(`${cmd} ${argv.join(' ')} exited ${r.status}`)
}

export function fail(message: string, code = 1): never {
  console.error(red(`✗ ${message}`))
  process.exit(code)
}

export function readEnv(file: string) {
  const path = join(ROOT, file)
  return existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : new Map<string, string>()
}

export function hasBin(bin: string): boolean {
  return out(process.platform === 'win32' ? 'where' : 'which', [bin]) !== ''
}

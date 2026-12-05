import { spawnSync, execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const source = fileURLToPath(new URL('..', import.meta.url))
let fixture: string
let repo: string

function git(...args: string[]) {
  return execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function hack(...args: string[]) {
  const result = spawnSync('bun', ['scripts/hack.ts', ...args], { cwd: repo, encoding: 'utf8' })
  return { status: result.status, output: result.stdout + result.stderr }
}

beforeEach(() => {
  fixture = mkdtempSync(join(tmpdir(), 'hack-github-ops-'))
  repo = join(fixture, 'repo')
  cpSync(source, join(repo, 'scripts'), { recursive: true })
  cpSync(fileURLToPath(new URL('../../hackathon.json', import.meta.url)), join(repo, 'hackathon.json'))
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 'test@example.invalid')
  git('config', 'user.name', 'Test')
  git('config', 'core.hooksPath', '/dev/null')
  git('add', '.')
  git('commit', '-q', '-m', 'initial')
  git('init', '-q', '--bare', join(fixture, 'origin.git'))
  git('remote', 'add', 'origin', join(fixture, 'origin.git'))
  git('push', '-q', '-u', 'origin', 'main')
})

afterEach(() => {
  rmSync(fixture, { recursive: true, force: true })
})

describe('ship', () => {
  it('refuses main before formatting or pushing', () => {
    const result = hack('ship', '--dry-run')
    expect(result.status).not.toBe(0)
    expect(result.output).toMatch(/feature branch/i)
    expect(result.output).not.toMatch(/bun run format/)
  })

  it('refuses detached HEAD', () => {
    git('checkout', '--detach')
    expect(hack('ship', '--dry-run').status).not.toBe(0)
  })

  it('pushes only the current feature branch, even if its upstream is main', () => {
    git('checkout', '-b', 'feat/42-demo', '--track', 'origin/main')
    const result = hack('ship', '--dry-run')
    expect(result.status).toBe(0)
    expect(result.output).toContain('git push -u origin HEAD:refs/heads/feat/42-demo')
    expect(result.output).not.toContain('git pull')
  })
})

describe('freeze', () => {
  it('refuses to freeze an unmerged commit', () => {
    git('commit', '--allow-empty', '-m', 'unmerged')
    expect(hack('freeze').status).not.toBe(0)
    expect(git('ls-remote', '--tags', 'origin')).toBe('')
  })

  it('refuses to freeze from a feature branch', () => {
    git('checkout', '-b', 'feat/42-demo')
    expect(hack('freeze').status).not.toBe(0)
    expect(git('ls-remote', '--tags', 'origin')).toBe('')
  })

  it('refuses dirty main', () => {
    writeFileSync(join(repo, 'uncommitted.txt'), 'draft')
    expect(hack('freeze').status).not.toBe(0)
    expect(git('ls-remote', '--tags', 'origin')).toBe('')
  })

  it('fetches an existing matching remote tag instead of creating a new one', () => {
    git('tag', '-a', 'code-freeze', '-m', 'Original freeze')
    git('push', 'origin', 'refs/tags/code-freeze')
    const tag = git('rev-parse', 'code-freeze')
    git('tag', '-d', 'code-freeze')
    expect(hack('freeze').status).toBe(0)
    expect(git('rev-parse', 'code-freeze')).toBe(tag)
  })

  it('tags merged main and never moves an existing tag', () => {
    const first = git('rev-parse', 'HEAD')
    expect(hack('freeze').status).toBe(0)
    expect(git('rev-parse', 'code-freeze^{}')).toBe(first)
    expect(hack('freeze').status).toBe(0)
    git('commit', '--allow-empty', '-m', 'later')
    git('push', 'origin', 'main')
    expect(hack('freeze').status).not.toBe(0)
    expect(git('rev-parse', 'code-freeze^{}')).toBe(first)
    expect(git('ls-remote', '--tags', 'origin')).toContain(first)
  })
})

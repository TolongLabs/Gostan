import { describe, expect, it } from 'vitest'
import {
  deployableEnv,
  duration,
  freezeCountdown,
  versionAtLeast,
  packageName,
  parseEnv,
  shouldCopy,
  wipMessage
} from './lib'

const event = { name: 'Test', start: '2026-12-05T10:00:00+08:00', freeze: '2026-12-05T17:00:00+08:00', brief: 'b.md' }

describe('freezeCountdown', () => {
  it('counts down during the event', () => {
    expect(freezeCountdown(event, new Date('2026-12-05T13:55:00+08:00'))).toBe('3h 05m to code freeze')
  })
  it('says how long until the start before the event', () => {
    expect(freezeCountdown(event, new Date('2026-12-04T08:00:00+08:00'))).toBe('starts in 1d 2h')
  })
  it('reports a passed freeze', () => {
    expect(freezeCountdown(event, new Date('2026-12-05T17:12:00+08:00'))).toBe('code freeze passed 12m ago')
  })
  it('survives a malformed freeze time', () => {
    expect(freezeCountdown({ ...event, freeze: 'soon' }, new Date())).toMatch(/times not set/)
  })
})

describe('duration', () => {
  it('formats minutes only under an hour', () => expect(duration(59 * 60_000)).toBe('59m'))
})

describe('shouldCopy', () => {
  it('drops template build history and local state', () => {
    expect(shouldCopy('docs/superpowers/plans/x.md')).toBe(false)
    expect(shouldCopy('.data/pglite/x')).toBe(false)
    expect(shouldCopy('docs/BRIEF.md')).toBe(true)
    expect(shouldCopy('docs/sources/README.md')).toBe(true)
    expect(shouldCopy('src/app/page.tsx')).toBe(true)
  })
})

describe('packageName', () => {
  it('derives a valid npm name from a directory', () => {
    expect(packageName('../My Cool App!')).toBe('my-cool-app')
    expect(packageName('/tmp/x/')).toBe('x')
    expect(packageName('...')).toBe('hackathon-app')
  })
})

describe('parseEnv', () => {
  it('handles quotes, comments, export and blanks', () => {
    const env = parseEnv('# c\nA=1\nexport B="two words"\nC=three # note\nD=\nbad line\n')
    expect(Object.fromEntries(env)).toEqual({ A: '1', B: 'two words', C: 'three', D: '' })
  })
})

describe('deployableEnv', () => {
  it('keeps real values and drops blanks, local-only keys and localhost URLs', () => {
    const env = deployableEnv(
      new Map([
        ['OPENAI_API_KEY', 'sk-1'],
        ['DATABASE_URL', ''],
        ['PGLITE_DATA_DIR', './.data'],
        ['BETTER_AUTH_URL', 'http://localhost:3000'],
        ['REDIS_URL', 'redis://:pw@127.0.0.1:6379'],
        ['PG_LOCAL', 'postgres://postgres:postgres@localhost:5432/app'],
        ['NEXT_PUBLIC_APP_URL', 'https://demo.vercel.app']
      ])
    )
    expect([...env.keys()]).toEqual(['OPENAI_API_KEY', 'NEXT_PUBLIC_APP_URL'])
  })
})

describe('versionAtLeast', () => {
  it('compares numerically, not as strings', () => {
    expect(versionAtLeast('1.10.0', '1.4')).toBe(true)
    expect(versionAtLeast('1.4.2', '1.4')).toBe(true)
    expect(versionAtLeast('1.3.9', '1.4')).toBe(false)
    expect(versionAtLeast('v24.1.0', '22')).toBe(true)
    expect(versionAtLeast('', '22')).toBe(false)
  })
})

describe('wipMessage', () => {
  it('is a conventional commit header', () => {
    expect(wipMessage(new Date(2026, 11, 5, 9, 7))).toBe('chore: checkpoint 09:07')
  })
})

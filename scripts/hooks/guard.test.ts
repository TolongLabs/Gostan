import { describe, expect, it } from 'vitest'
import { check, segments } from './guard'

describe('segments', () => {
  it('keeps quoted text as one token and splits on separators', () => {
    expect(segments(`git commit -m "fix: a; b" && git push\nls`)).toEqual([
      ['git', 'commit', '-m', 'fix: a; b'],
      ['git', 'push'],
      ['ls']
    ])
  })
})

describe('guard', () => {
  it.each([
    'git push --force',
    'rtk git push -f origin main',
    'git push origin +main',
    'git push --force-with-lease',
    'git -C ../app push --force',
    'git reset --hard HEAD~1',
    'git clean -fd',
    'git checkout -- .',
    'git checkout HEAD -- .',
    'git checkout -f main',
    'git restore .',
    'git restore --worktree .',
    'git commit --no-verify -m x',
    'git commit -n -m wip',
    'git commit -nm wip',
    'git add .env',
    'git add ./.env',
    'git add ".env"',
    'git add .env.production.local',
    'rm -rf ~',
    'rm -rf .git',
    'rm -r -f .git',
    'rm --recursive ./.git',
    'rm -rf build .git',
    'cat .env',
    'rtk read .env',
    'grep OPENAI .env.local',
    'printenv',
    'env',
    'rtk env',
    'git status\ncat .env'
  ])('blocks %s', (cmd) => expect(check(cmd)).not.toBeNull())

  it.each([
    'git push',
    'git push -u origin feat/x',
    'git reset --soft HEAD~1',
    'git add .env.example',
    'git add -A',
    'git checkout -b feat/x',
    'git restore src/app/page.tsx',
    'git commit -m "feat: add .env doctor check"',
    'git commit -m "fix: push notifications +badge"',
    'git commit -m "docs: mention --no-verify"',
    'git log --grep="reset --hard"',
    'echo "add .env key" && git status',
    'cat .env.example',
    'env FOO=1 bun run dev',
    'rm -rf node_modules .next',
    'bun hack ship "feat: add upload"',
    'gh pr create --fill'
  ])('allows %s', (cmd) => expect(check(cmd)).toBeNull())
})

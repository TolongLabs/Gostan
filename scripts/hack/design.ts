/**
 * `bun hack design`: the TolongDesign catalogue (https://github.com/TolongLabs/TolongDesign) from inside the repo.
 * `install` fetches and verifies the release CLI once; `save` pins a context pack under docs/sources/design/;
 * anything else is passed to the `tolongdesign` CLI unchanged (search, show, context, skill, doctor, mcp).
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { dim, fail, green, must, out, ROOT, state } from './io'

const REPO = 'TolongLabs/TolongDesign'
const SAVE_DIR = join(ROOT, 'docs', 'sources', 'design')

/** Installed TolongDesign version, '' when absent. Another program named `tolongdesign` also counts as absent. */
export function designVersion(): string {
  return out('tolongdesign', ['--version']).match(/^tolongdesign (\S+)/)?.[1] ?? ''
}

/** "my brief: Landing!" -> "my-brief-landing" */
export function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'context'
  )
}

/** Verify every file listed in SHA256SUMS ("<hash>  <name>" lines). Returns the names that failed. */
export function badChecksums(dir: string, sums: string): string[] {
  return sums
    .split('\n')
    .map((l) => l.trim().match(/^([0-9a-f]{64})\s+\*?(.+)$/))
    .filter((m): m is RegExpMatchArray => Boolean(m))
    .filter(
      ([, hash, name]) =>
        createHash('sha256')
          .update(readFileSync(join(dir, name)))
          .digest('hex') !== hash
    )
    .map(([, , name]) => name)
}

function install(args: string[]) {
  const tagIndex = args.indexOf('--tag')
  const tag =
    tagIndex >= 0
      ? args[tagIndex + 1]
      : out('gh', ['release', 'view', '--repo', REPO, '--json', 'tagName', '-q', '.tagName'])
  if (!tag) fail('could not read the latest release. Check `gh auth status` and the network.')
  const installed = designVersion()
  if (installed && `v${installed}` === tag) return console.log(green(`✓ tolongdesign ${installed} already installed`))
  if (!installed && out(process.platform === 'win32' ? 'where' : 'which', ['tolongdesign']))
    fail('another program called `tolongdesign` is on PATH. Remove it first; this will not overwrite it.')

  const dir = mkdtempSync(join(tmpdir(), 'tolongdesign-'))
  try {
    must('gh', [
      'release',
      'download',
      tag,
      '--repo',
      REPO,
      '--pattern',
      'tolong-design-*.tgz',
      '--pattern',
      'SHA256SUMS',
      '--dir',
      dir
    ])
    if (state.dryRun) return
    const bad = badChecksums(dir, readFileSync(join(dir, 'SHA256SUMS'), 'utf8'))
    if (bad.length) fail(`checksum mismatch: ${bad.join(', ')}. Nothing was installed.`)
    const tgz = readdirSync(dir).find((f) => f.endsWith('.tgz'))
    if (!tgz) fail('the release has no .tgz package')
    must('bun', ['add', '--global', join(dir, tgz)])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  const version = designVersion()
  if (!version) fail('installed, but `tolongdesign` is not on PATH. Add the folder from `bun pm bin --global` to PATH.')
  console.log(green(`✓ tolongdesign ${version} installed (checksum verified)`))
  console.log(dim('  Try: bun hack design search "hero animation" --paywall free --format card'))
}

function save(args: string[]) {
  const take = (flag: string) => {
    const i = args.indexOf(flag)
    if (i < 0) return undefined
    const value = args[i + 1]
    args.splice(i, 2)
    return value
  }
  const brief = take('--brief')
  const name = take('--name')
  const ids = args.filter((a) => !a.startsWith('--'))
  if (!ids.length || !brief)
    fail('usage: bun hack design save <id>... --brief "what we are making" [--name file-name]', 2)
  const r = spawnSync('tolongdesign', ['context', ...ids, '--brief', brief], { cwd: ROOT, encoding: 'utf8' })
  if (r.status !== 0) fail(`tolongdesign context failed: ${(r.stderr || '').trim().slice(0, 300)}`)
  mkdirSync(SAVE_DIR, { recursive: true })
  const file = join(SAVE_DIR, `${slug(name ?? (ids.length === 1 ? ids[0].split('/').pop()! : brief))}.md`)
  const header = `<!-- Saved by \`bun hack design save ${ids.join(' ')}\` on ${new Date().toLocaleDateString('en-CA')}. Regenerate rather than edit. -->\n\n`
  writeFileSync(file, header + r.stdout)
  console.log(green(`✓ saved ${relative(ROOT, file)}`))
  console.log(dim('  Record the decision in docs/DESIGN.md and link this file.'))
}

export function cmdDesign(args: string[]) {
  const [sub] = args
  if (sub === 'install') return install(args.slice(1))
  if (!designVersion())
    fail('TolongDesign is not installed. Run `bun hack design install` (needs `gh auth login`, about 1 MB).')
  if (sub === 'save') return save(args.slice(1))
  const r = spawnSync('tolongdesign', args.length ? args : ['--help'], { cwd: ROOT, stdio: 'inherit' })
  process.exit(r.status ?? 1)
}

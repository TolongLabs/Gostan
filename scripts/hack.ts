/**
 * `bun hack <command>`: hackathon ops in one place. `bun hack help` lists the commands;
 * `bun hack help <command>` prints usage and examples. Pure logic lives in scripts/hack/lib.ts and
 * scripts/hack/catalog.ts (unit-tested); this file and its siblings only do I/O.
 */
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import {
  excludedSkills,
  FONTS,
  ICON_SETS,
  inExcludedSkill,
  parseFontsModule,
  renderFontsModule,
  validateFonts,
  type FontSelection
} from './hack/catalog'
import { cmdDesign, designVersion } from './hack/design'
import { dim, fail, green, hasBin, must, out, readEnv, red, ROOT, run, state, yellow } from './hack/io'
import {
  deployableEnv,
  freezeCountdown,
  type HackConfig,
  packageName,
  shouldCopy,
  versionAtLeast,
  wipMessage
} from './hack/lib'
import { chooseOptionalSkills, cmdSkills } from './hack/skills'

const [command = 'help', ...rest] = process.argv.slice(2)
const { values: opts, positionals } = parseArgs({
  args: rest,
  allowPositionals: true,
  strict: false,
  options: {
    repo: { type: 'string' },
    public: { type: 'boolean' },
    'no-github': { type: 'boolean' },
    'no-install': { type: 'boolean' },
    with: { type: 'string' },
    fast: { type: 'boolean' },
    brief: { type: 'boolean' },
    'dry-run': { type: 'boolean' },
    heading: { type: 'string' },
    mono: { type: 'string' },
    help: { type: 'boolean', short: 'h' }
  }
})
state.dryRun = Boolean(opts['dry-run'])

function config(): HackConfig {
  return JSON.parse(readFileSync(join(ROOT, 'hackathon.json'), 'utf8')) as HackConfig
}
/** A key set in .env or exported in the shell. */
function keySet(key: string, local = readEnv('.env')): boolean {
  return Boolean(local.get(key) || process.env[key])
}
function aiProvider(local = readEnv('.env')): string {
  const forced = local.get('AI_PROVIDER') || process.env.AI_PROVIDER
  if (forced) return forced
  if (keySet('OPENAI_API_KEY', local)) return 'openai'
  if (keySet('GOOGLE_GENERATIVE_AI_API_KEY', local)) return 'google'
  return 'fake'
}
function ensureVercelLink() {
  if (!state.dryRun && !existsSync(join(ROOT, '.vercel'))) must('vercel', ['link', '--yes'])
}

type Command = { usage: string; summary: string; details?: string[]; examples: string[]; run: () => unknown }

const COMMANDS: Record<string, Command> = {
  new: {
    usage: 'new <dir> --with all|none|<ids> [--repo owner/name] [--public] [--no-github] [--no-install]',
    summary: 'copy this template into a fresh repo with new git history, install, set up, push to GitHub',
    details: [
      'Copies tracked files only. Leaves out docs/superpowers and local state.',
      '--with picks the optional large skills (see `bun hack skills`). Without it, an agent is stopped and told',
      'to ask the user; a person at a terminal is asked directly. Never choose for the user.',
      'Private GitHub repo by default; --repo sets owner/name, --no-github skips it.'
    ],
    examples: [
      'bun hack new ../team-app --repo my-org/team-app            # asks about optional skills',
      'bun hack new ../team-app --with archify --repo my-org/team-app   # after the user chose archify',
      'bun hack new ../scratch --with <user answer> --no-github'
    ],
    run: cmdNew
  },
  doctor: {
    usage: 'doctor',
    summary: 'check tools, logins, .env, keys and browsers; prints the fix for each failure',
    details: ['Lines marked ! are optional and do not count as failures.'],
    examples: ['bun hack doctor'],
    run: cmdDoctor
  },
  status: {
    usage: 'status [--brief]',
    summary: 'time to code freeze, branch, uncommitted files, AI provider',
    details: ['Times come from hackathon.json. The session-start hook runs `status --brief`.'],
    examples: ['bun hack status'],
    run: cmdStatus
  },
  models: {
    usage: 'models',
    summary: 'list the OpenAI model ids your OPENAI_API_KEY can use',
    examples: ['bun hack models'],
    run: cmdModels
  },
  ship: {
    usage: 'ship ["conventional message"] [--fast]',
    summary: 'format, check, commit and push the current feature branch',
    details: [
      'Refuses main and detached HEAD. Use a separate branch/worktree for each issue.',
      '--fast runs lint only for an intermediate checkpoint. A PR needs full checks before merge.',
      'No message = "chore: checkpoint HH:MM". Open/update a linked draft PR separately.'
    ],
    examples: ['bun hack ship "feat: add upload flow"', 'bun hack ship --fast'],
    run: cmdShip
  },
  'env:push': {
    usage: 'env:push [--dry-run]',
    summary: 'copy deployable .env values to Vercel production',
    details: ['Skips blank values, local-only keys and localhost URLs. Links the Vercel project first if needed.'],
    examples: ['bun hack env:push --dry-run', 'bun hack env:push'],
    run: cmdEnvPush
  },
  deploy: {
    usage: 'deploy [--dry-run]',
    summary: 'deploy to Vercel production and print the URL',
    examples: ['bun hack deploy'],
    run: cmdDeploy
  },
  freeze: {
    usage: 'freeze',
    summary: 'verify clean merged main, create an immutable code-freeze tag',
    details: ['Never pushes main or moves a published tag. Only run at the authorized freeze.'],
    examples: ['bun hack freeze'],
    run: cmdFreeze
  },
  font: {
    usage: 'font list | <sans> [--heading <font>] [--mono <font>] [--dry-run]',
    summary: 'switch fonts: 35 free Google Fonts in body, heading and mono roles',
    details: ['Rewrites src/app/fonts.ts. Never edit that file by hand.'],
    examples: [
      'bun hack font list',
      'bun hack font inter',
      'bun hack font dm-sans --heading fraunces --mono jetbrains-mono'
    ],
    run: cmdFont
  },
  icons: {
    usage: 'icons list | <set>',
    summary: 'install one of 10 free icon sets; points shadcn at it when supported',
    examples: ['bun hack icons list', 'bun hack icons phosphor', 'bun hack icons simple-icons'],
    run: cmdIcons
  },
  skills: {
    usage: 'skills [list] | add <id>',
    summary: 'show the optional large skills (size, installed or not) and add one',
    examples: ['bun hack skills', 'bun hack skills add archify'],
    run: () => cmdSkills(rest.filter((a) => !a.startsWith('--')))
  },
  design: {
    usage: 'design install [--tag vX.Y.Z] | save <id>... --brief "..." [--name n] | <tolongdesign args>',
    summary: 'search 447 curated design resources (TolongDesign) and pin the chosen ones in docs/sources/design/',
    details: [
      '`install` downloads the latest release with gh, verifies its SHA-256, installs the `tolongdesign` CLI.',
      'Other subcommands pass straight to it: search, show, context, skill list|show, doctor, mcp.',
      '`save` writes a context pack (full docs, source URLs, hashes) to docs/sources/design/<name>.md.'
    ],
    examples: [
      'bun hack design install',
      'bun hack design search "hero animation" --paywall free --limit 5 --format card',
      'bun hack design show motion/gsap',
      'bun hack design save motion/gsap icons/tabler-icons --brief "Pitch landing page" --name landing',
      'bun hack design skill show pick-design-stack'
    ],
    run: () => cmdDesign(rest)
  },
  help: {
    usage: 'help [command]',
    summary: 'this list, or usage, notes and examples for one command',
    examples: ['bun hack help', 'bun hack help new'],
    run: () => cmdHelp(positionals[0])
  }
}

function cmdHelp(name?: string) {
  if (name && COMMANDS[name]) {
    const c = COMMANDS[name]
    console.log(`bun hack ${c.usage}\n\n${c.summary}`)
    if (c.details) console.log(`\n${c.details.join('\n')}`)
    console.log(`\nExamples:\n${c.examples.map((e) => `  ${e}`).join('\n')}`)
    return
  }
  console.log('bun hack <command>   (bun hack help <command> for usage and examples)\n')
  for (const [n, c] of Object.entries(COMMANDS)) console.log(`  ${n.padEnd(9)} ${c.summary}`)
}

/** Copy the template's tracked files into <dir> with fresh git history, then optionally create the GitHub repo. */
async function cmdNew() {
  const target = positionals[0]
  if (!target) fail(`usage: bun hack ${COMMANDS.new.usage}`, 2)
  const dest = resolve(process.cwd(), target)
  if (existsSync(dest) && readdirSync(dest).length > 0) fail(`${dest} exists and is not empty`)

  // Tracked files only: untracked scratch files in the template never leak into a team's repo.
  const tracked = out('git', ['ls-files', '-c']).split('\n').filter(Boolean)
  if (tracked.length === 0) fail('run this from a git clone of the template (git ls-files found nothing)')
  const included = await chooseOptionalSkills(opts.with, target)
  const excluded = excludedSkills(included)
  const files = tracked.filter(shouldCopy).filter((f) => !inExcludedSkill(f, excluded))
  const untracked = out('git', ['ls-files', '-o', '--exclude-standard']).split('\n').filter(Boolean)
  if (untracked.length)
    console.log(dim(`! not copied (untracked in the template): ${untracked.slice(0, 5).join(', ')}`))

  let copied = 0
  for (const file of files) {
    const from = join(ROOT, file)
    if (!existsSync(from)) continue // deleted but not yet committed
    mkdirSync(dirname(join(dest, file)), { recursive: true })
    cpSync(from, join(dest, file), { verbatimSymlinks: true })
    copied++
  }
  const pkgPath = join(dest, 'package.json')
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  pkg.name = packageName(dest)
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)
  const lockPath = join(dest, 'skills-lock.json')
  if (excluded.length && existsSync(lockPath)) {
    const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as { skills: Record<string, unknown> }
    for (const s of excluded) delete lock.skills[s]
    writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`)
  }
  console.log(green(`✓ copied ${copied} files to ${dest}`))
  console.log(
    dim(`  optional skills: ${included.length ? included.join(', ') : 'none'} (add later: bun hack skills add <id>)`)
  )

  // Bun loaded the template's .env into this process. Strip it so setup configures the new repo, not this one.
  const cleanEnv = { ...process.env }
  for (const key of readEnv('.env.example').keys()) delete cleanEnv[key]
  const at = { cwd: dest, env: cleanEnv }
  must('git', ['init', '-q', '-b', 'main'], at)
  if (!opts['no-install']) {
    must('bun', ['install'], at)
    must('bun', ['run', 'setup'], at)
  }
  must('git', ['add', '-A'], at)
  // HUSKY=0: the first commit is the untouched template; lint-staged over every file would only cost time.
  must('git', ['commit', '-q', '-m', 'chore: start from hackathon template'], {
    ...at,
    env: { ...cleanEnv, HUSKY: '0' }
  })

  if (!opts['no-github']) {
    const repo = typeof opts.repo === 'string' ? opts.repo : pkg.name
    const visibility = opts.public ? '--public' : '--private'
    must('gh', ['repo', 'create', repo, visibility, '--source', '.', '--remote', 'origin', '--push'], at)
  }
  console.log(`\n${green('Ready.')} Next:\n  cd ${target}\n  bun hack doctor\n  bun run dev`)
}

function playwrightCache(): string {
  if (process.env.PLAYWRIGHT_BROWSERS_PATH) return process.env.PLAYWRIGHT_BROWSERS_PATH
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Caches', 'ms-playwright')
  if (process.platform === 'win32')
    return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'ms-playwright')
  return join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'ms-playwright')
}

function cmdDoctor() {
  type Check = { label: string; ok: boolean; fix: string; optional?: boolean }
  const checks: Check[] = []
  const add = (label: string, ok: boolean, fix: string, optional = false) => checks.push({ label, ok, fix, optional })
  const bunVersion = out('bun', ['--version'])
  add(`bun ${bunVersion}`, versionAtLeast(bunVersion, '1.4'), 'curl -fsSL https://bun.sh/install | bash')
  const node = out('node', ['--version'])
  add(`node ${node || 'missing'}`, versionAtLeast(node, '22'), 'install Node 22+ (nvm install 24)')
  add('gh logged in', run('gh', ['auth', 'status'], { stdio: 'ignore' }).status === 0, 'gh auth login')
  add('codex installed', hasBin('codex'), 'bun add -g @openai/codex && codex login')
  add('vercel installed', hasBin('vercel'), 'bun add -g vercel && vercel login')
  add('node_modules', existsSync(join(ROOT, 'node_modules')), 'bun install')

  const local = readEnv('.env')
  const example = readEnv('.env.example')
  const hasEnv = existsSync(join(ROOT, '.env'))
  add('.env exists', hasEnv, 'bun run setup')
  if (hasEnv) {
    add(
      'BETTER_AUTH_SECRET is 32+ characters',
      (local.get('BETTER_AUTH_SECRET')?.length ?? 0) >= 32,
      'set it in .env: openssl rand -base64 32'
    )
    const extra = [...example.keys()].filter((k) => !local.has(k))
    add(
      `.env has every .env.example key${extra.length ? ` (missing: ${extra.join(', ')})` : ''}`,
      extra.length === 0,
      'copy the missing lines from .env.example'
    )
  }
  const provider = aiProvider(local)
  add(`AI provider: ${provider}`, provider !== 'fake', 'add OPENAI_API_KEY to .env (until then a fake model answers)')

  // The browser build must match the installed Playwright revision, not just exist.
  const browsers = join(ROOT, 'node_modules', 'playwright-core', 'browsers.json')
  const revision = existsSync(browsers)
    ? (
        JSON.parse(readFileSync(browsers, 'utf8')) as { browsers: Array<{ name: string; revision: string }> }
      ).browsers.find((b) => b.name === 'chromium-headless-shell')?.revision
    : undefined
  add(
    `playwright chromium${revision ? ` r${revision}` : ''}`,
    Boolean(revision) && existsSync(join(playwrightCache(), `chromium_headless_shell-${revision}`)),
    'bunx playwright install chromium'
  )
  const design = designVersion()
  add(`TolongDesign catalogue${design ? ` ${design}` : ''}`, Boolean(design), 'bun hack design install', true)

  let failed = 0
  for (const c of checks) {
    const mark = c.ok ? green('✓') : c.optional ? yellow('!') : red('✗')
    console.log(c.ok ? `${mark} ${c.label}` : `${mark} ${c.label}  ${dim(`fix: ${c.fix}`)}`)
    if (!c.ok && !c.optional) failed++
  }
  console.log(failed ? `\n${failed} to fix.` : `\n${green('All good.')}`)
}

function cmdStatus() {
  const { event } = config()
  const branch = out('git', ['rev-parse', '--abbrev-ref', 'HEAD']) || '?'
  const dirty = out('git', ['status', '--porcelain']).split('\n').filter(Boolean).length
  const line = `${event.name} | ${freezeCountdown(event, new Date())} | branch=${branch} | uncommitted=${dirty} | ai=${aiProvider()}`
  console.log(line)
  if (opts.brief) {
    console.log(
      `Event rules and judging: ${event.brief}. Tools: bun hack help. Commit often: bun hack ship "feat: ..."`
    )
    return
  }
  console.log(out('git', ['log', '--oneline', '-5']))
}

async function cmdModels() {
  const key = readEnv('.env').get('OPENAI_API_KEY') || process.env.OPENAI_API_KEY
  if (!key) fail('OPENAI_API_KEY is not set in .env')
  const res = await fetch('https://api.openai.com/v1/models', { headers: { authorization: `Bearer ${key}` } })
  if (!res.ok) fail(`OpenAI answered ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const { data } = (await res.json()) as { data: Array<{ id: string }> }
  const ids = data.map((m) => m.id).sort()
  const chat = ids.filter((id) => /^(gpt|o\d|codex)/.test(id))
  console.log(chat.join('\n'))
  console.log(dim(`\n${chat.length} chat-capable of ${ids.length} total. Set one as AI_MODEL in .env.`))
}

function rebaseInProgress(): boolean {
  const gitDir = out('git', ['rev-parse', '--git-dir'])
  return Boolean(gitDir) && ['rebase-merge', 'rebase-apply'].some((d) => existsSync(resolve(ROOT, gitDir, d)))
}

function cmdShip() {
  const branch = out('git', ['symbolic-ref', '--short', 'HEAD'])
  if (!branch || branch === 'main' || branch === 'master')
    fail('ship requires a feature branch. Create or switch to an issue branch first.')
  if (rebaseInProgress()) fail('a rebase is in progress. Resolve it (git status), then `git rebase --continue`.')
  const message = positionals[0] ?? wipMessage(new Date())
  must('bun', ['run', 'format'])
  must('bun', ['run', opts.fast ? 'lint' : 'check'])
  must('git', ['add', '-A'])
  if (out('git', ['diff', '--cached', '--name-only']) === '') console.log(dim('nothing to commit'))
  else must('git', ['commit', '-q', '-m', message])
  if (out('git', ['remote']) === '') console.log(dim('no remote; committed locally'))
  else must('git', ['push', '-u', 'origin', `HEAD:refs/heads/${branch}`])
  console.log(green(`✓ checkpoint on ${branch}: ${out('git', ['log', '--oneline', '-1'])}`))
  console.log(dim('Open or update the linked draft pull request before merging.'))
}

function cmdEnvPush() {
  const env = deployableEnv(readEnv('.env'))
  if (!env.has('DATABASE_URL'))
    console.log(red('! DATABASE_URL is blank or local: production needs a hosted Postgres.'))
  ensureVercelLink()
  let failed = 0
  for (const [key, value] of env) {
    if (key === 'BETTER_AUTH_SECRET') continue // production gets its own secret, see the note below
    if (state.dryRun) {
      console.log(dim(`$ vercel env add ${key} production --force --yes --value=<from .env>`))
      continue
    }
    // Non-interactive `vercel env add` requires --value; the = form keeps a value that starts with '-' intact.
    const r = spawnSync('vercel', ['env', 'add', key, 'production', '--force', '--yes', `--value=${value}`], {
      cwd: ROOT,
      stdio: ['ignore', 'ignore', 'inherit']
    })
    console.log(r.status === 0 ? `${green('✓')} ${key}` : `${red('✗')} ${key}`)
    if (r.status !== 0) failed++
  }
  console.log(
    dim('Set BETTER_AUTH_SECRET, BETTER_AUTH_URL and NEXT_PUBLIC_APP_URL for production yourself (README Deploy).')
  )
  if (failed) fail(`${failed} variable(s) failed to push`)
}

function cmdDeploy() {
  ensureVercelLink()
  must('vercel', ['deploy', '--prod', '--yes'])
}

function cmdFreeze() {
  if (out('git', ['symbolic-ref', '--short', 'HEAD']) !== 'main') fail('freeze requires main.')
  if (out('git', ['status', '--porcelain']) !== '') fail('uncommitted changes. Merge the feature PRs first.')
  const head = out('git', ['rev-parse', 'HEAD'])
  const remoteHead = out('git', ['ls-remote', '--exit-code', 'origin', 'refs/heads/main']).split(/\s+/)[0]
  if (!head || remoteHead !== head) fail('main must match origin/main. Merge PRs and fast-forward main first.')
  const localTag = out('git', ['rev-parse', '--verify', 'refs/tags/code-freeze^{}'])
  if (localTag && localTag !== head) fail('code-freeze already exists at another commit. Do not move it.')
  const remoteTags = out('git', ['ls-remote', '--tags', 'origin', 'refs/tags/code-freeze', 'refs/tags/code-freeze^{}'])
  if (remoteTags) {
    const lines = remoteTags.split('\n')
    const peeled = lines.find((line) => line.endsWith('^{}')) ?? lines[0]
    if (peeled.split(/\s+/)[0] !== head) fail('origin already has code-freeze at another commit. Do not move it.')
    if (!localTag) must('git', ['fetch', 'origin', 'refs/tags/code-freeze:refs/tags/code-freeze'])
  } else {
    if (!localTag) must('git', ['tag', '-a', 'code-freeze', '-m', 'Code freeze'])
    must('git', ['push', 'origin', 'refs/tags/code-freeze'])
  }
  const { event } = config()
  console.log(
    `\n${green('Frozen at')} ${out('git', ['rev-parse', '--short', 'HEAD'])}. Submission checklist: ${event.brief}`
  )
}

const FONTS_FILE = join(ROOT, 'src', 'app', 'fonts.ts')

function currentFonts(): FontSelection {
  return parseFontsModule(existsSync(FONTS_FILE) ? readFileSync(FONTS_FILE, 'utf8') : '')
}

function cmdFont() {
  const current = currentFonts()
  if (!positionals[0] && !opts.heading && !opts.mono) fail(`usage: bun hack ${COMMANDS.font.usage}`, 2)
  if (positionals[0] === 'list') {
    for (const category of ['sans', 'serif', 'display', 'mono'] as const) {
      console.log(`\n${category}`)
      for (const f of FONTS.filter((x) => x.category === category)) {
        const used = Object.entries(current)
          .filter(([, id]) => id === f.id)
          .map(([role]) => role)
        console.log(`  ${f.id.padEnd(22)} ${f.label}${used.length ? green(`  <- ${used.join(', ')}`) : ''}`)
      }
    }
    console.log(
      dim('\nAll SIL Open Font License, self-hosted by next/font. Example: bun hack font inter --heading fraunces')
    )
    console.log(dim('More type resources: bun hack design search --section type --paywall free --format card'))
    return
  }
  const next: FontSelection = {
    sans: positionals[0] ?? current.sans,
    heading: typeof opts.heading === 'string' ? opts.heading : (positionals[0] ?? current.heading),
    mono: typeof opts.mono === 'string' ? opts.mono : current.mono
  }
  const problems = validateFonts(next)
  if (problems.length) fail(problems.join('\n  '))
  if (state.dryRun) return console.log(renderFontsModule(next))
  writeFileSync(FONTS_FILE, renderFontsModule(next))
  must('bunx', ['prettier', '--write', FONTS_FILE], { stdio: 'ignore' })
  console.log(green(`✓ fonts: sans=${next.sans} heading=${next.heading} mono=${next.mono}`))
  console.log(dim('  Wrote src/app/fonts.ts. The dev server picks it up; next build downloads the files once.'))
}

function cmdIcons() {
  const id = positionals[0]
  const componentsPath = join(ROOT, 'components.json')
  const components = JSON.parse(readFileSync(componentsPath, 'utf8')) as { iconLibrary?: string }
  if (!id || id === 'list') {
    for (const set of ICON_SETS) {
      const mark = set.shadcn && set.shadcn === components.iconLibrary ? green('  <- shadcn') : ''
      console.log(`  ${set.id.padEnd(13)} ${set.label} ${dim(`(${set.license})`)}${mark}`)
    }
    console.log(
      dim(
        '\nbun hack icons <set> installs it. Sets can be mixed; shadcn uses one: lucide, tabler, phosphor, hugeicons, remix.'
      )
    )
    console.log(dim('More icon sets: bun hack design search --section icons --paywall free --format card'))
    return
  }
  const set = ICON_SETS.find((s) => s.id === id)
  if (!set) fail(`unknown icon set "${id}". Run \`bun hack icons list\`.`, 2)
  must('bun', ['add', ...set.packages])
  if (set.shadcn && !state.dryRun) {
    components.iconLibrary = set.shadcn
    writeFileSync(componentsPath, `${JSON.stringify(components, null, 2)}\n`)
    console.log(dim(`  components.json iconLibrary = ${set.shadcn}: \`bun run ui:add\` now uses ${set.label}.`))
  }
  console.log(green(`✓ ${set.label} installed. License: ${set.license}`))
  console.log(`  ${set.example}`)
  if (set.note) console.log(dim(`  ${set.note}`))
}

const entry = COMMANDS[command]
if (!entry) {
  cmdHelp()
  process.exit(command === 'help' ? 0 : 2)
}
if (opts.help || (command === 'design' && rest.length === 0)) {
  cmdHelp(command)
  // design passes everything else to the tolongdesign CLI; show its flags too when it is installed.
  if (command === 'design' && designVersion()) {
    console.log(dim('\n--- tolongdesign --help ---'))
    run('tolongdesign', ['--help'])
  }
} else await entry.run()

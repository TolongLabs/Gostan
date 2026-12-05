/**
 * PreToolUse(Bash) guard for Claude Code and Codex (same payload shape, see .claude/settings.json and
 * .codex/hooks.json). Blocks the few commands that destroy a teammate's work or leak a secret.
 * Everything else passes: agents should not ask permission for normal work.
 *
 * Commands are split into segments and shell-tokenized, so text inside quotes (a commit message that
 * mentions `.env` or `--no-verify`) never trips a rule.
 *
 * Exit 2 + stderr blocks the call and tells the agent why. Any internal failure exits 0, so a broken
 * guard never wedges a session.
 */
import { readFileSync } from 'node:fs'

/** Split on unquoted `|`, `;`, `&` and newlines, then tokenize each segment like a POSIX shell (no expansion). */
export function segments(command: string): string[][] {
  const out: string[][] = []
  let tokens: string[] = []
  let current = ''
  let has = false
  let quote: '"' | "'" | null = null
  const endToken = () => {
    if (has) tokens.push(current)
    current = ''
    has = false
  }
  const endSegment = () => {
    endToken()
    if (tokens.length) out.push(tokens)
    tokens = []
  }
  for (let i = 0; i < command.length; i++) {
    const c = command[i]
    if (quote) {
      if (c === quote) quote = null
      else if (c === '\\' && quote === '"' && i + 1 < command.length) current += command[++i]
      else current += c
      continue
    }
    if (c === '"' || c === "'") {
      quote = c
      has = true
    } else if (c === '\\' && i + 1 < command.length) {
      current += command[++i]
      has = true
    } else if (c === '|' || c === ';' || c === '&' || c === '\n') endSegment()
    else if (c === ' ' || c === '\t') endToken()
    else {
      current += c
      has = true
    }
  }
  endSegment()
  return out
}

const WRAPPERS = new Set(['rtk', 'sudo', 'command', 'exec', 'time', 'nohup'])
const ENV_FILE = /^(\.\/)?\.env(\.[\w.-]+)?$/
const isEnvFile = (t: string) => ENV_FILE.test(t) && !/\.example$/.test(t)
const shortFlags = (t: string) => (/^-[a-zA-Z]+$/.test(t) ? t.slice(1) : '')

/** Drop wrappers such as `rtk` or `sudo` and leading VAR=value assignments. */
function unwrap(tokens: string[]): string[] {
  let i = 0
  while (i < tokens.length && (WRAPPERS.has(tokens[i]) || /^[A-Za-z_]\w*=/.test(tokens[i]))) i++
  return tokens.slice(i)
}

/** `git [-C dir] [-c k=v] [--flag] <sub> args...` -> [sub, args]. */
function gitCommand(tokens: string[]): [string, string[]] | null {
  if (!/(^|\/)git$/.test(tokens[0] ?? '')) return null
  let i = 1
  while (i < tokens.length && tokens[i].startsWith('-')) i += tokens[i] === '-C' || tokens[i] === '-c' ? 2 : 1
  return i < tokens.length ? [tokens[i], tokens.slice(i + 1)] : null
}

const SKIP_HOOKS = 'hooks are the quality gate. Fix what they report instead of skipping them.'

function checkGit(sub: string, args: string[]): string | null {
  const flag = (...names: string[]) => args.some((a) => names.includes(a.split('=')[0]))
  const short = (letter: string) => args.some((a) => shortFlags(a).includes(letter))
  if (sub === 'push') {
    if (
      flag('--force', '--force-with-lease', '--force-if-includes') ||
      short('f') ||
      args.some((a) => a.startsWith('+'))
    )
      return 'force-push rewrites history teammates already pulled. Push a new commit instead.'
    if (flag('--no-verify')) return SKIP_HOOKS
  }
  if (sub === 'commit' && (flag('--no-verify') || short('n'))) return SKIP_HOOKS
  if (sub === 'reset' && flag('--hard'))
    return 'a hard reset throws away uncommitted work. Commit or stash first (`git stash`), then retry.'
  if (sub === 'clean' && (flag('--force') || short('f')))
    return 'git clean -f deletes untracked files for good. Remove the specific files by name instead.'
  if ((sub === 'checkout' || sub === 'restore') && args.some((a) => a === '.' || a === './' || a === ':/'))
    return 'discarding every change in the tree loses work. Restore specific files by name.'
  if (sub === 'checkout' && (flag('--force') || short('f')))
    return 'checkout --force discards local changes. Commit or stash first.'
  if (sub === 'add' && args.some(isEnvFile))
    return '.env holds live keys. Put new variable names in .env.example instead.'
  return null
}

const READERS = new Set([
  'cat',
  'less',
  'more',
  'head',
  'tail',
  'bat',
  'nl',
  'strings',
  'grep',
  'rg',
  'awk',
  'sed',
  'xxd',
  'od',
  'read'
])
const DANGEROUS_RM = new Set(['/', '/*', '~', '~/', '$HOME', '${HOME}', '.git', './.git', '.git/'])

export function check(command: string): string | null {
  for (const raw of segments(command)) {
    const leadsWithRtk = raw[0] === 'rtk'
    const tokens = unwrap(raw)
    if (!tokens.length) continue
    const git = gitCommand(tokens)
    if (git) {
      const reason = checkGit(...git)
      if (reason) return reason
      continue
    }
    const [cmd, ...args] = tokens
    const recursive = args.some((a) => a === '--recursive' || /r/i.test(shortFlags(a)))
    if (cmd === 'rm' && recursive && args.some((a) => DANGEROUS_RM.has(a)))
      return 'refusing to delete the root, home, or .git directory.'
    if (READERS.has(cmd) && args.some(isEnvFile))
      return 'printing .env puts live keys into the transcript. Run `bun hack doctor` to see which keys are set.'
    if (cmd === 'printenv' || (cmd === 'env' && (args.length === 0 || leadsWithRtk)))
      return 'dumping the environment prints live keys. Run `bun hack doctor` to see which keys are set.'
  }
  return null
}

function commandOf(payload: unknown): string {
  const input = (payload as { tool_input?: { command?: unknown } })?.tool_input?.command
  if (typeof input === 'string') return input
  if (Array.isArray(input)) return input.map(String).join(' ')
  return ''
}

if (process.argv[1]?.endsWith('guard.ts')) {
  try {
    const payload = JSON.parse(readFileSync(0, 'utf8'))
    const reason = check(commandOf(payload))
    if (reason) {
      console.error(`BLOCKED: ${reason}`)
      process.exit(2)
    }
  } catch {
    // never block on our own failure
  }
  process.exit(0)
}

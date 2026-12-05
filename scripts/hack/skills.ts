/** `bun hack skills`: show and add the optional large skill bundles. Also the question `bun hack new` asks. */
import { existsSync, lstatSync, readdirSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { join } from 'node:path'
import { OPTIONAL_SKILLS, parseOptionalChoice, type SkillBundle } from './catalog'
import { dim, fail, green, must, ROOT, yellow } from './io'

/** Bytes on disk under a skill folder; symlinks are not followed. 0 when the skill is absent. */
export function skillBytes(skill: string, root = ROOT): number {
  const walk = (p: string): number => {
    const st = lstatSync(p, { throwIfNoEntry: false })
    if (!st) return 0
    if (st.isDirectory()) return readdirSync(p).reduce((n, f) => n + walk(join(p, f)), 0)
    return st.isFile() ? st.size : 0
  }
  return walk(join(root, '.agents', 'skills', skill))
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

export function bundleBytes(bundle: SkillBundle, root = ROOT): number {
  return bundle.skills.reduce((n, s) => n + skillBytes(s, root), 0)
}

function describe(bundle: SkillBundle, root = ROOT): string {
  const bytes = bundleBytes(bundle, root)
  return `  ${bundle.id.padEnd(22)} ${(bytes ? mb(bytes) : '-').padStart(8)}  ${bundle.summary}`
}

/**
 * Which optional bundles a new repo gets. `--with` decides; at a terminal the user answers; an agent
 * (no terminal) is stopped with the question it must relay. The choice belongs to the user, never the agent.
 */
export async function chooseOptionalSkills(withFlag: unknown, target: string): Promise<string[]> {
  if (typeof withFlag === 'string') {
    const parsed = parseOptionalChoice(withFlag)
    if ('error' in parsed) fail(parsed.error, 2)
    return parsed.ids
  }
  if (process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    const ids: string[] = []
    console.log('Optional large skills (they can be added later with `bun hack skills add <id>`):')
    for (const bundle of OPTIONAL_SKILLS) {
      console.log(describe(bundle))
      const answer = await rl.question(`  Include ${bundle.id}? [y/N] `)
      if (/^y(es)?$/i.test(answer.trim())) ids.push(bundle.id)
    }
    rl.close()
    return ids
  }
  console.error(yellow('ASK THE USER before continuing. Optional large skills for the new repo:'))
  for (const bundle of OPTIONAL_SKILLS) console.error(describe(bundle))
  console.error(`Then rerun with their answer:
  bun hack new ${target} --with all
  bun hack new ${target} --with none
  bun hack new ${target} --with ${OPTIONAL_SKILLS.map((b) => b.id).join(',')}
Either can be added later: bun hack skills add <id>`)
  process.exit(2)
}

export function cmdSkills(args: string[]) {
  const [sub = 'list', id] = args
  if (sub === 'list') {
    for (const bundle of OPTIONAL_SKILLS) {
      const installed = bundle.skills.every((s) => existsSync(join(ROOT, '.agents', 'skills', s, 'SKILL.md')))
      console.log(`${describe(bundle)}  ${installed ? green('installed') : dim('not installed')}`)
    }
    console.log(dim('\nAdd one: bun hack skills add <id>. Everything else in .agents/skills is always installed.'))
    return
  }
  if (sub !== 'add') fail('usage: bun hack skills [list] | add <id>', 2)
  const bundle = OPTIONAL_SKILLS.find((b) => b.id === id)
  if (!bundle) fail(`unknown optional skill "${id ?? ''}". Run \`bun hack skills list\`.`, 2)
  must('bunx', [
    'skills',
    'add',
    bundle.source,
    ...bundle.skills.flatMap((s) => ['--skill', s]),
    '-a',
    'claude-code',
    '-a',
    'codex',
    '-y'
  ])
  console.log(green(`✓ ${bundle.id} installed into .agents/skills (Claude Code symlinks in .claude/skills).`))
}

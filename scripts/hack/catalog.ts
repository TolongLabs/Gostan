/**
 * Free fonts and icon sets that `bun hack font` and `bun hack icons` can switch to.
 * Every font is on Google Fonts under the SIL Open Font License, self-hosted by next/font at build time.
 * `family` is the export name in next/font/google; `weights` is required only for static (non-variable) fonts.
 */

export type FontCategory = 'sans' | 'serif' | 'display' | 'mono'
export type Font = { id: string; family: string; label: string; category: FontCategory; weights?: string[] }

const font = (family: string, category: FontCategory, weights?: string[]): Font => ({
  id: family.toLowerCase().replace(/_/g, '-'),
  family,
  label: family.replace(/_/g, ' '),
  category,
  ...(weights ? { weights } : {})
})

export const FONTS: Font[] = [
  // Sans: body text and UI
  font('Geist', 'sans'),
  font('Inter', 'sans'),
  font('Manrope', 'sans'),
  font('Plus_Jakarta_Sans', 'sans'),
  font('DM_Sans', 'sans'),
  font('Outfit', 'sans'),
  font('Space_Grotesk', 'sans'),
  font('Sora', 'sans'),
  font('Figtree', 'sans'),
  font('Onest', 'sans'),
  font('Instrument_Sans', 'sans'),
  font('Bricolage_Grotesque', 'sans'),
  font('Lexend', 'sans'),
  font('Work_Sans', 'sans'),
  font('IBM_Plex_Sans', 'sans'),
  font('Public_Sans', 'sans'),
  font('Nunito_Sans', 'sans'),
  font('Archivo', 'sans'),
  font('Rubik', 'sans'),
  font('Poppins', 'sans', ['400', '500', '600', '700']),
  // Serif: editorial headings or body
  font('Fraunces', 'serif'),
  font('Instrument_Serif', 'serif', ['400']),
  font('Playfair_Display', 'serif'),
  font('Lora', 'serif'),
  font('Newsreader', 'serif'),
  font('Source_Serif_4', 'serif'),
  font('DM_Serif_Display', 'serif', ['400']),
  // Display: loud headings only
  font('Syne', 'display'),
  font('Unbounded', 'display'),
  // Mono: code, numbers, labels
  font('Geist_Mono', 'mono'),
  font('JetBrains_Mono', 'mono'),
  font('IBM_Plex_Mono', 'mono', ['400', '500', '600', '700']),
  font('Fira_Code', 'mono'),
  font('Space_Mono', 'mono', ['400', '700']),
  font('Roboto_Mono', 'mono')
]

export type IconSet = {
  id: string
  label: string
  packages: string[]
  license: string
  /** Value for `iconLibrary` in components.json when shadcn supports the set. */
  shadcn?: string
  example: string
  note?: string
}

export const ICON_SETS: IconSet[] = [
  {
    id: 'lucide',
    label: 'Lucide',
    packages: ['lucide-react'],
    license: 'ISC',
    shadcn: 'lucide',
    example: 'import { Sparkles } from \'lucide-react\'  ->  <Sparkles className="size-4" />'
  },
  {
    id: 'tabler',
    label: 'Tabler Icons',
    packages: ['@tabler/icons-react'],
    license: 'MIT',
    shadcn: 'tabler',
    example: 'import { IconSparkles } from \'@tabler/icons-react\'  ->  <IconSparkles className="size-4" />'
  },
  {
    id: 'phosphor',
    label: 'Phosphor',
    packages: ['@phosphor-icons/react'],
    license: 'MIT',
    shadcn: 'phosphor',
    example: 'import { SparkleIcon } from \'@phosphor-icons/react/dist/ssr\'  ->  <SparkleIcon className="size-4" />',
    note: 'Import from /dist/ssr in server components.'
  },
  {
    id: 'hugeicons',
    label: 'Hugeicons (free set)',
    packages: ['@hugeicons/react', '@hugeicons/core-free-icons'],
    license: 'MIT',
    shadcn: 'hugeicons',
    example:
      "import { HugeiconsIcon } from '@hugeicons/react'; import { SparklesIcon } from '@hugeicons/core-free-icons'  ->  <HugeiconsIcon icon={SparklesIcon} className=\"size-4\" />"
  },
  {
    id: 'remix',
    label: 'Remix Icon',
    packages: ['@remixicon/react'],
    license: 'Remix Icon License 1.0 (free to use in products; do not resell the icons)',
    shadcn: 'remixicon',
    example: 'import { RiSparklingLine } from \'@remixicon/react\'  ->  <RiSparklingLine className="size-4" />'
  },
  {
    id: 'radix',
    label: 'Radix Icons',
    packages: ['@radix-ui/react-icons'],
    license: 'MIT',
    example: 'import { StarIcon } from \'@radix-ui/react-icons\'  ->  <StarIcon className="size-4" />',
    note: '15x15 grid; a small set (about 300) that matches Radix primitives.'
  },
  {
    id: 'heroicons',
    label: 'Heroicons',
    packages: ['@heroicons/react'],
    license: 'MIT',
    example: 'import { BoltIcon } from \'@heroicons/react/24/outline\'  ->  <BoltIcon className="size-4" />'
  },
  {
    id: 'iconoir',
    label: 'Iconoir',
    packages: ['iconoir-react'],
    license: 'MIT',
    example: 'import { Sparks } from \'iconoir-react\'  ->  <Sparks className="size-4" />'
  },
  {
    id: 'simple-icons',
    label: 'Simple Icons (brand logos)',
    packages: ['@icons-pack/react-simple-icons'],
    license: "MIT package, CC0 icons; logos remain their owners' trademarks",
    example: "import { SiGithub } from '@icons-pack/react-simple-icons'  ->  <SiGithub size={16} />",
    note: 'Use for "Sign in with GitHub" buttons and partner logos, next to a main set.'
  },
  {
    id: 'react-icons',
    label: 'React Icons (many sets in one package)',
    packages: ['react-icons'],
    license: 'MIT package; each bundled set keeps its own license',
    example: 'import { FaGithub } from \'react-icons/fa6\'  ->  <FaGithub className="size-4" />',
    note: 'Bundles Font Awesome Free, Material, Bootstrap, Feather and more. Check the set license before shipping.'
  }
]

export type FontSelection = { sans: string; heading: string; mono: string }

export const DEFAULT_FONTS: FontSelection = { sans: 'geist', heading: 'geist', mono: 'geist-mono' }

export function findFont(id: string): Font | undefined {
  return FONTS.find((f) => f.id === id.toLowerCase().replace(/[\s_]+/g, '-'))
}

/** Problems with a selection, as messages; empty when it is valid. */
export function validateFonts(sel: FontSelection): string[] {
  const problems: string[] = []
  for (const role of ['sans', 'heading', 'mono'] as const) {
    const f = findFont(sel[role])
    if (!f) problems.push(`unknown font "${sel[role]}" for ${role}. Run \`bun hack font list\`.`)
    else if (role === 'mono' && f.category !== 'mono') problems.push(`${f.label} is not monospaced; pick a mono font.`)
    else if (role !== 'mono' && f.category === 'mono') problems.push(`${f.label} is monospaced; use it with --mono.`)
    else if (role === 'sans' && f.category === 'display')
      problems.push(`${f.label} is a display face; use it with --heading.`)
  }
  return problems
}

/**
 * Source of src/app/fonts.ts for a selection. One next/font call per distinct family; the html element maps
 * the three role variables (--font-app-sans, --font-app-heading, --font-app-mono) onto them.
 */
export function renderFontsModule(sel: FontSelection): string {
  const roles = { sans: findFont(sel.sans)!, heading: findFont(sel.heading)!, mono: findFont(sel.mono)! }
  const families = [...new Map(Object.values(roles).map((f) => [f.family, f])).values()]
  const varName = (f: Font) => `font${f.family.replace(/_/g, '')}`
  const cssVar = (f: Font) => `--font-${f.id}`
  const calls = families.map((f) => {
    const weight = f.weights ? `, weight: [${f.weights.map((w) => `'${w}'`).join(', ')}]` : ''
    return `const ${varName(f)} = ${f.family}({ variable: '${cssVar(f)}', subsets: ['latin'], display: 'swap'${weight} })`
  })
  return `// Generated by \`bun hack font\`. Edit with: bun hack font <sans> --heading <font> --mono <font>
// hack:fonts sans=${roles.sans.id} heading=${roles.heading.id} mono=${roles.mono.id}
import type { CSSProperties } from 'react'
import { ${families.map((f) => f.family).join(', ')} } from 'next/font/google'

${calls.join('\n')}

/** Put on <html className>: loads each family and defines its CSS variable. */
export const fontClassName = [${families.map((f) => `${varName(f)}.variable`).join(', ')}].join(' ')

/** Put on <html style>: maps the roles used in globals.css onto the loaded families. */
export const fontStyle = {
  '--font-app-sans': 'var(${cssVar(roles.sans)})',
  '--font-app-heading': 'var(${cssVar(roles.heading)})',
  '--font-app-mono': 'var(${cssVar(roles.mono)})'
} as CSSProperties
`
}

/** Read the selection back from a generated fonts.ts; defaults when the marker is missing. */
export function parseFontsModule(source: string): FontSelection {
  const line = source.match(/^\/\/ hack:fonts (.*)$/m)?.[1] ?? ''
  const pairs = Object.fromEntries(line.split(/\s+/).map((p) => p.split('=')))
  return {
    sans: pairs.sans ?? DEFAULT_FONTS.sans,
    heading: pairs.heading ?? DEFAULT_FONTS.heading,
    mono: pairs.mono ?? DEFAULT_FONTS.mono
  }
}

/**
 * Skills too large to copy into every new repo by default. `bun hack new` asks about each bundle;
 * `bun hack skills add <id>` installs one later. Any skill over OPTIONAL_SKILL_BYTES must be listed here
 * (catalog.test.ts enforces it).
 */
export type SkillBundle = { id: string; skills: string[]; source: string; summary: string }

export const OPTIONAL_SKILL_BYTES = 5 * 1024 * 1024

export const OPTIONAL_SKILLS: SkillBundle[] = [
  {
    id: 'design-taste-frontend',
    skills: ['design-taste-frontend'],
    source: 'leonxlnx/taste-skill',
    summary: 'landing-page art kit: stock photos, 3D renders, layouts, 900+ icons, a browser checker'
  },
  {
    id: 'archify',
    skills: ['archify', 'archify-review'],
    source: 'tt-a1i/archify',
    summary: 'architecture and flow diagrams, one-page explainers as standalone HTML'
  }
]

/** Parse `--with all | none | id,id` into bundle ids, or an error message. */
export function parseOptionalChoice(value: string): { ids: string[] } | { error: string } {
  const v = value.trim().toLowerCase()
  if (v === 'all') return { ids: OPTIONAL_SKILLS.map((b) => b.id) }
  if (v === 'none' || v === '') return { ids: [] }
  const ids = v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const unknown = ids.filter((id) => !OPTIONAL_SKILLS.some((b) => b.id === id))
  if (unknown.length) return { error: `unknown optional skill(s): ${unknown.join(', ')}` }
  return { ids }
}

/** Skill folder names left out when only `included` bundles are wanted. */
export function excludedSkills(included: string[]): string[] {
  return OPTIONAL_SKILLS.filter((b) => !included.includes(b.id)).flatMap((b) => b.skills)
}

/** True when a repo path belongs to one of the excluded skills (the folder or the Claude symlink). */
export function inExcludedSkill(path: string, excluded: string[]): boolean {
  return excluded.some((s) => path.startsWith(`.agents/skills/${s}/`) || path === `.claude/skills/${s}`)
}

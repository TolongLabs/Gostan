import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_FONTS,
  excludedSkills,
  inExcludedSkill,
  OPTIONAL_SKILL_BYTES,
  OPTIONAL_SKILLS,
  parseOptionalChoice,
  findFont,
  FONTS,
  ICON_SETS,
  parseFontsModule,
  renderFontsModule,
  validateFonts
} from './catalog'

describe('font catalog', () => {
  it('offers at least 20 free fonts with unique ids', () => {
    expect(FONTS.length).toBeGreaterThanOrEqual(20)
    expect(new Set(FONTS.map((f) => f.id)).size).toBe(FONTS.length)
  })

  it('finds fonts by id, label or family name', () => {
    expect(findFont('plus-jakarta-sans')?.family).toBe('Plus_Jakarta_Sans')
    expect(findFont('Plus Jakarta Sans')?.family).toBe('Plus_Jakarta_Sans')
    expect(findFont('JetBrains_Mono')?.category).toBe('mono')
  })

  it('rejects unknown fonts and fonts in the wrong role', () => {
    expect(validateFonts(DEFAULT_FONTS)).toEqual([])
    expect(validateFonts({ ...DEFAULT_FONTS, sans: 'comic-sans' })[0]).toMatch(/unknown font/)
    expect(validateFonts({ ...DEFAULT_FONTS, mono: 'inter' })[0]).toMatch(/not monospaced/)
    expect(validateFonts({ ...DEFAULT_FONTS, sans: 'fira-code' })[0]).toMatch(/monospaced/)
    expect(validateFonts({ ...DEFAULT_FONTS, sans: 'unbounded' })[0]).toMatch(/display face/)
    expect(validateFonts({ ...DEFAULT_FONTS, heading: 'unbounded' })).toEqual([])
  })
})

describe('renderFontsModule', () => {
  it('loads each family once and maps the three roles', () => {
    const src = renderFontsModule({ sans: 'inter', heading: 'inter', mono: 'space-mono' })
    expect(src.match(/= Inter\(/g)).toHaveLength(1)
    expect(src).toContain("weight: ['400', '700']")
    expect(src).toContain("'--font-app-heading': 'var(--font-inter)'")
    expect(src).toContain("'--font-app-mono': 'var(--font-space-mono)'")
  })

  it('round-trips the selection through the marker line', () => {
    const sel = { sans: 'dm-sans', heading: 'fraunces', mono: 'jetbrains-mono' }
    expect(parseFontsModule(renderFontsModule(sel))).toEqual(sel)
    expect(parseFontsModule('')).toEqual(DEFAULT_FONTS)
  })
})

describe('icon catalog', () => {
  it('lists free sets with packages, licenses and an example', () => {
    expect(ICON_SETS.length).toBeGreaterThanOrEqual(8)
    for (const set of ICON_SETS) {
      expect(set.packages.length).toBeGreaterThan(0)
      expect(set.license).not.toBe('')
      expect(set.example).toContain('  ->  ')
    }
  })

  it('maps every shadcn-supported set to a shadcn iconLibrary value', () => {
    const shadcn = ICON_SETS.flatMap((s) => (s.shadcn ? [s.shadcn] : []))
    expect(shadcn.sort()).toEqual(['hugeicons', 'lucide', 'phosphor', 'remixicon', 'tabler'])
  })
})

describe('optional skills', () => {
  it('parses --with values', () => {
    expect(parseOptionalChoice('all')).toEqual({ ids: ['design-taste-frontend', 'archify'] })
    expect(parseOptionalChoice('none')).toEqual({ ids: [] })
    expect(parseOptionalChoice('archify')).toEqual({ ids: ['archify'] })
    expect(parseOptionalChoice('archify,nope')).toEqual({ error: 'unknown optional skill(s): nope' })
  })

  it('excludes every skill of an unchosen bundle, folder and symlink', () => {
    const excluded = excludedSkills(['design-taste-frontend'])
    expect(excluded).toEqual(['archify', 'archify-review'])
    expect(inExcludedSkill('.agents/skills/archify/SKILL.md', excluded)).toBe(true)
    expect(inExcludedSkill('.claude/skills/archify-review', excluded)).toBe(true)
    expect(inExcludedSkill('.agents/skills/archify-other/SKILL.md', excluded)).toBe(false)
    expect(inExcludedSkill('.agents/skills/design-taste-frontend/SKILL.md', excluded)).toBe(false)
  })

  it('lists every installed skill larger than the limit as optional', () => {
    const dir = '.agents/skills'
    const size = (p: string): number =>
      statSync(p).isDirectory() ? readdirSync(p).reduce((n, f) => n + size(join(p, f)), 0) : statSync(p).size
    const optional = new Set(OPTIONAL_SKILLS.flatMap((b) => b.skills))
    const heavy = readdirSync(dir).filter((s) => size(join(dir, s)) > OPTIONAL_SKILL_BYTES)
    expect(heavy.filter((s) => !optional.has(s))).toEqual([])
  })
})

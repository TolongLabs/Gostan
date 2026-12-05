import { createHash } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { badChecksums, slug } from './design'

describe('slug', () => {
  it('makes a safe file name', () => {
    expect(slug('Pitch landing page!')).toBe('pitch-landing-page')
    expect(slug('motion/gsap')).toBe('motion-gsap')
    expect(slug('***')).toBe('context')
  })
})

describe('badChecksums', () => {
  it('passes matching files and names the ones that differ', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sums-'))
    writeFileSync(join(dir, 'a.tgz'), 'real bytes')
    writeFileSync(join(dir, 'b.tgz'), 'tampered')
    const hash = (s: string) => createHash('sha256').update(s).digest('hex')
    const sums = `${hash('real bytes')}  a.tgz\n${hash('original')}  b.tgz\n`
    expect(badChecksums(dir, sums)).toEqual(['b.tgz'])
  })
})

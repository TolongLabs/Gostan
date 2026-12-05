import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { clearJournal, saveAttempt } from '@/lib/gostan/device'
import { replay } from '@/lib/street/replay'
import type { Mix } from '@/lib/street/simulation'
import { parseCustomPractice } from '@/lib/street/journal-drill'
import { Journal } from './journal'

vi.mock('./shell', () => ({ Workspace: ({ children }: { children: React.ReactNode }) => children }))

const prefix = 'gostan.attempt.v1.'
const legacy = { trigger: 'marker', step: 1, touches: 0, parked: true, contact: false, turn: null }
function seed(id: string, ended: number, fields: Record<string, unknown> = {}) {
  localStorage.setItem(prefix + id, JSON.stringify({ id, ended, ...legacy, ...fields }))
}
beforeEach(clearJournal)

it('identifies a legacy session and ignores entries with a damaged setup', () => {
  seed('old', 1)
  seed('bad-course', 2, { course: 'constructor', vehicle: 'sedan' })
  seed('bad-car', 3, { course: 'parallel', vehicle: null })
  seed('missing-car', 4, { course: 'reverse-bay' })
  const view = render(<Journal screen="history" />)
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(screen.getByRole('listitem')).toHaveTextContent('Parallel Parking · Perodua Myvi 1.5 AV')
  view.rerender(<Journal screen="overview" />)
  expect(screen.getByRole('link', { name: /Current Practice/ })).toHaveAttribute(
    'href',
    '/practice?ladder=marker&step=3&course=parallel&vehicle=myvi'
  )
})

it('persists the chosen course and car and restores both on the next practice link', () => {
  const attempt = replay('marker', 1, true)
  saveAttempt('new', 'marker', 1, attempt, null, 'reverse-bay', 'sedan')
  expect(JSON.parse(localStorage.getItem(prefix + 'new')!)).toMatchObject({ course: 'reverse-bay', vehicle: 'sedan' })
  render(<Journal screen="overview" />)
  const current = screen.getByRole('link', { name: /Current Practice/ })
  expect(current).toHaveAttribute('href', '/practice?ladder=marker&step=2&course=reverse-bay&vehicle=sedan')
  expect(current).toHaveTextContent('Reverse Bay Parking · Compact Sedan')
  expect(screen.getByRole('link', { name: /Retry This Step/ })).toHaveAttribute('href', current.getAttribute('href'))
})

it('compares the closest earlier attempt with the same course, car, trigger and step', () => {
  const setup = { course: 'reverse-bay', vehicle: 'sedan' }
  seed('older-match', 0, { ...setup, touches: 2 })
  seed('match', 1, { ...setup, touches: 3 })
  seed('wrong-step', 2, { ...setup, touches: 4, step: 0 })
  seed('wrong-trigger', 3, { ...setup, touches: 5, trigger: 'traffic' })
  seed('wrong-course', 4, { ...setup, touches: 6, course: 'parallel' })
  seed('wrong-car', 5, { ...setup, touches: 7, vehicle: 'myvi' })
  seed('current', 6, setup)
  const view = render(<Journal screen="analytics" />)
  expect(screen.getByText(/kerb touches went from 3 to 0/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Retry this exercise/ })).toHaveAttribute(
    'href',
    '/practice?ladder=marker&step=2&course=reverse-bay&vehicle=sedan'
  )
  localStorage.removeItem(prefix + 'match')
  localStorage.removeItem(prefix + 'older-match')
  view.rerender(<Journal screen="analytics" />)
  expect(screen.getByRole('heading', { name: 'No Matching Retry Yet' })).toBeVisible()
})

it('keeps a personal session in memory when the browser denies storage', () => {
  const denied = () => {
    throw new DOMException('Storage is disabled', 'SecurityError')
  }
  const getter = vi.spyOn(window, 'localStorage', 'get').mockImplementation(denied)
  try {
    saveAttempt('private', 'traffic', 0, replay('traffic', 0), null)
    render(<Journal screen="history" />)
    expect(screen.getByRole('listitem')).toHaveTextContent('Parallel Parking · Perodua Myvi 1.5 AV')
  } finally {
    getter.mockRestore()
  }
})

it('offers a repeat after the final clean park', () => {
  seed('final', 1, { step: 2 })
  render(<Journal screen="overview" />)
  const repeat = screen.getByRole('link', { name: /Final Step Complete/ })
  expect(repeat).toHaveAttribute('href', '/practice?ladder=marker&step=3&course=parallel&vehicle=myvi')
  expect(repeat).toHaveTextContent('Repeat the final step')
})

const drill: Mix = {
  stages: [
    { lengths: 3, cue: 'auto', walkers: [] },
    { lengths: 2, cue: 'request', walkers: [{ startTick: 30, speed: 1.3 }] },
    { lengths: 1, cue: 'off', walkers: [{ startTick: 15, speed: 1.1 }] }
  ]
}

function restored(name: RegExp) {
  const href = screen.getByRole('link', { name }).getAttribute('href')!
  return parseCustomPractice(Object.fromEntries(new URL(href, 'http://localhost').searchParams))
}

it('records only anonymous custom conditions and outcomes, with generic labels and an eligible next step', () => {
  const rich = {
    ...drill,
    names: ['private title', 'private title', 'private title'],
    note: 'private note',
    stages: drill.stages.map((s) => ({ ...s, text: 'private quote', title: 'private title' }))
  }
  const attempt = {
    ...replay(rich, 0, false, 'reverse-bay', 'mpv'),
    complete: true,
    touches: 0,
    contact: ''
  }
  saveAttempt('custom', 'pedestrian', 0, attempt, 0.25, 'reverse-bay', 'mpv', rich)
  const saved = JSON.parse(localStorage.getItem(prefix + 'custom')!)
  expect(saved).toEqual({
    id: 'custom',
    ended: expect.any(Number),
    trigger: 'custom',
    primary: 'pedestrian',
    drill,
    course: 'reverse-bay',
    vehicle: 'mpv',
    step: 0,
    touches: 0,
    parked: true,
    contact: false,
    turn: 0.25
  })
  const view = render(<Journal screen="history" />)
  expect(screen.getByRole('listitem')).toHaveTextContent('Custom Step 1')
  expect(screen.getByRole('listitem')).toHaveTextContent('Clean park')
  expect(screen.getByRole('listitem')).toHaveTextContent('Reverse Bay Parking · Family MPV')
  view.rerender(<Journal screen="overview" />)
  expect(screen.getByRole('link', { name: /Current Practice/ })).toHaveTextContent('Custom Drill')
  expect(screen.getByRole('link', { name: /Next Step Unlocked/ })).toHaveTextContent('Custom Step 2')
  expect(restored(/Current Practice/)).toEqual({
    drill,
    primary: 'pedestrian',
    step: 1,
    course: 'reverse-bay',
    vehicle: 'mpv'
  })
  expect(restored(/Next Step Unlocked/)).toEqual(restored(/Current Practice/))
  view.rerender(<Journal screen="analytics" />)
  expect(restored(/Retry this exercise/)).toMatchObject({ drill, primary: 'pedestrian', step: 0 })
  expect(screen.getByRole('link', { name: /Retry this exercise/ }).getAttribute('href')).not.toMatch(/private|frames/)
})

it('keeps a custom retry on its current step and does not record an empty or invalid attempt', () => {
  const attempt = { ...replay(drill, 1, true), complete: false, contact: 'kerb', touches: 1 }
  saveAttempt('empty', 'marker', 1, { ...attempt, frames: [] }, null, 'parallel', 'myvi', drill)
  saveAttempt('invalid', 'marker', 1, attempt, null, 'parallel', 'myvi', { stages: [] })
  expect(localStorage.getItem(prefix + 'empty')).toBeNull()
  expect(localStorage.getItem(prefix + 'invalid')).toBeNull()
  saveAttempt('retry', 'marker', 1, attempt, null, 'parallel', 'myvi', drill)
  const view = render(<Journal screen="history" />)
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(screen.getByRole('listitem')).toHaveTextContent('Unfinished attempt')
  view.rerender(<Journal screen="overview" />)
  expect(restored(/Retry This Step/)).toMatchObject({ drill, step: 1 })
})

it('does not list corrupt custom records or default a missing custom setup to the legacy setup', () => {
  seed('legacy', 1)
  const custom = { trigger: 'custom', primary: 'marker', course: 'parallel', vehicle: 'myvi', drill }
  const corrupt = [
    { ...custom, drill: undefined },
    { ...custom, drill: null },
    { ...custom, drill: { stages: null } },
    { ...custom, drill: { stages: [null, ...drill.stages.slice(1)] } },
    { ...custom, drill: { stages: [...drill.stages, drill.stages[0]] } },
    { ...custom, primary: null },
    { ...custom, course: undefined, vehicle: undefined },
    { ...custom, trigger: 'marker' }
  ]
  corrupt.forEach((fields, i) => seed('bad-' + i, i + 2, fields))
  render(<Journal screen="history" />)
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(screen.getByRole('listitem')).toHaveTextContent('Ask for the Cue')
})

it('compares only matching custom stage sets, course, vehicle and step', () => {
  const custom = { trigger: 'custom', primary: 'marker', course: 'parallel', vehicle: 'myvi', drill }
  seed('match', 1, { ...custom, touches: 2, drill: { ...drill, names: ['ignored title'] } })
  seed('wrong-stage', 2, {
    ...custom,
    touches: 3,
    drill: { stages: [...drill.stages.slice(0, 2), { ...drill.stages[2], walkers: [{ startTick: 16, speed: 1.1 }] }] }
  })
  seed('wrong-step', 3, { ...custom, step: 0, touches: 4 })
  seed('wrong-car', 4, { ...custom, vehicle: 'mpv', touches: 5 })
  seed('wrong-course', 5, { ...custom, course: 'reverse-bay', touches: 6 })
  seed('ordinary', 6, { touches: 7 })
  seed('current', 7, custom)
  const view = render(<Journal screen="analytics" />)
  expect(screen.getByText(/kerb touches went from 2 to 0/)).toBeInTheDocument()
  localStorage.removeItem(prefix + 'match')
  view.rerender(<Journal screen="analytics" />)
  expect(screen.getByRole('heading', { name: 'No Matching Retry Yet' })).toBeVisible()
})

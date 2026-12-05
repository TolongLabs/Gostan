import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { clearJournal, saveAttempt } from '@/lib/gostan/device'
import { replay } from '@/lib/street/replay'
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

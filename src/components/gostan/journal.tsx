'use client'
import Link from 'next/link'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Workspace } from './shell'
import { Glyph } from './brand'
import { clean, clearJournal, ladderName, stepNames, useJournal, type SessionRecord } from '@/lib/gostan/device'
import { courses, vehicles } from '@/lib/street/courses'
import './journal.css'
type Screen = 'overview' | 'analytics' | 'history'
function Chart({ records, mini = false }: { records: SessionRecord[]; mini?: boolean }) {
  const sample = records.slice(0, 6).reverse(),
    max = Math.max(2, ...sample.map((s) => s.touches))
  if (!sample.length)
    return (
      <div className={'ll-chart-empty' + (mini ? ' mini' : '')}>
        <p>{mini ? 'Your first drive starts the chart.' : 'Your chart appears after your first personal attempt.'}</p>
      </div>
    )
  return (
    <div
      className={'ll-chart' + (mini ? ' mini' : '')}
      role="img"
      aria-label={'Kerb touches, oldest to newest: ' + sample.map((r) => r.touches).join(', ')}
    >
      {sample.map((r, i) => (
        <div key={r.id}>
          <div className="ll-chart-track">
            <div
              className="ll-chart-bar"
              style={{ height: r.touches ? Math.max(9, (r.touches / max) * 83) + '%' : '3px' }}
            >
              <span>{r.touches}</span>
            </div>
          </div>
          {!mini && <small>{String(i + 1).padStart(2, '0')}</small>}
        </div>
      ))}
    </div>
  )
}
const titles = { overview: 'Practice Overview', analytics: 'Practice Analytics', history: 'Session History' }
function CardLabel({ icon, children }: { icon: string; children: React.ReactNode }) {
  return (
    <span className="ll-card-label">
      <Glyph name={icon} size={17} />
      <span>{children}</span>
      <Glyph name="arrow-up-right" size={15} />
    </span>
  )
}
function shortDate(date: number) {
  return new Intl.DateTimeFormat('en-MY', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(date)
}
function setupName(record: SessionRecord) {
  return `${courses[record.course].name} · ${vehicles[record.vehicle].name}`
}
function practiceHref(record: SessionRecord, step = record.step) {
  return `/practice?ladder=${record.trigger}&step=${step + 1}&course=${record.course}&vehicle=${record.vehicle}`
}
function Overview({ records }: { records: SessionRecord[] }) {
  const latest = records[0],
    cleanCount = records.filter(clean).length,
    today = new Date(),
    startOfWindow = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 13),
    days = new Set(
      records.filter((r) => r.ended >= startOfWindow.getTime()).map((r) => new Date(r.ended).toDateString())
    ).size
  const level = latest ? Math.min(2, latest.step + Number(clean(latest))) : 0
  const nextDrill = latest ? practiceHref(latest, level) : '/plan'
  const finalStepComplete = latest && clean(latest) && latest.step === 2
  const unlocked = latest && level > latest.step
  return (
    <>
      <h1>Practice Overview</h1>
      <div className="ll-overview">
        <Link href={nextDrill} className="ll-card ll-practice-tile">
          <CardLabel icon="map-trifold">Current Practice</CardLabel>
          <h2>{latest ? ladderName(latest.trigger) : 'Your First Practice'}</h2>
          <small>{latest ? `Step ${level + 1} of 3 · ${setupName(latest)}` : 'George Town · Side parking'}</small>
          <p>{latest ? 'Continue with this course and car.' : 'Describe the parking moment you want to rehearse.'}</p>
        </Link>
        <Link href="/journal/analytics" className="ll-card ll-tinted">
          <CardLabel icon="chart-bar">Recent Attempts</CardLabel>
          <div className="ll-overview-total">
            <strong>{latest ? cleanCount + ' of ' + records.length : '—'}</strong>
            <span>Clean Runs</span>
          </div>
          <Chart records={records} mini />
          <p className="ll-caption">{latest ? 'Kerb touches across your latest attempts' : 'No sessions yet'}</p>
        </Link>
        <Link href="/practice#pair" className="ll-card">
          <CardLabel icon="device-mobile">Controller</CardLabel>
          <h2>Phone Steering</h2>
          <small>Pair a Phone</small>
          <p>Tilt to steer and hold to move.</p>
        </Link>
        <Link href={nextDrill} className="ll-card ll-subtle">
          <CardLabel icon="flag-checkered">
            {finalStepComplete
              ? 'Final Step Complete'
              : unlocked
                ? 'Next Step Unlocked'
                : latest
                  ? 'Retry This Step'
                  : 'Practice Plan'}
          </CardLabel>
          <h2>{latest ? stepNames[latest.trigger][level] : 'Choose Your Drill'}</h2>
          <p>
            {finalStepComplete
              ? 'You parked without contact on step 3. Repeat the final step whenever you like.'
              : unlocked
                ? `Start step ${level + 1} on the same course.`
                : latest
                  ? `Try step ${level + 1} again. Park in the bay without contact to complete it.`
                  : 'Start with your own words or a saved example.'}
          </p>
        </Link>
        <Link href="/journal/history" className="ll-card">
          <CardLabel icon="calendar-blank">Practice Activity</CardLabel>
          <h2>
            {days} {days === 1 ? 'Day' : 'Days'}
          </h2>
          <div className="ll-activity" aria-hidden="true">
            {Array.from({ length: 14 }, (_, i) => {
              const date = new Date()
              date.setDate(date.getDate() - 13 + i)
              return (
                <i
                  key={i}
                  className={
                    records.some((r) => new Date(r.ended).toDateString() === date.toDateString()) ? 'active' : ''
                  }
                />
              )
            })}
          </div>
          <small>Last 14 days</small>
        </Link>
      </div>
      <p className="ll-overview-foot">
        George Town <span>/</span> Last Light
      </p>
    </>
  )
}
function Analytics({ records }: { records: SessionRecord[] }) {
  const [latest, ...earlier] = records
  const prior = earlier.find(
    (r) =>
      r.trigger === latest.trigger &&
      r.step === latest.step &&
      r.course === latest.course &&
      r.vehicle === latest.vehicle
  )
  return (
    <>
      <h1>Practice Analytics</h1>
      <div className="ll-metrics">
        {[
          ['Recorded Attempts', records.length],
          ['Clean Runs', records.length ? records.filter(clean).length + ' of ' + records.length : '—'],
          ['Kerb Touches', records.length ? records.reduce((a, b) => a + b.touches, 0) : '—']
        ].map(([title, value], i) => (
          <div key={title} className={'ll-card ' + (i === 1 ? 'll-tinted' : 'll-subtle')}>
            <small>{title}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <section className="ll-card ll-ink ll-analysis-chart">
        <h2>Kerb Touches by Attempt</h2>
        <Chart records={records} />
      </section>
      <section className="ll-card ll-tinted ll-insight">
        <h2>
          {prior
            ? 'Your Latest Retry'
            : records.length > 1
              ? 'No Matching Retry Yet'
              : latest
                ? 'One Attempt Recorded'
                : 'No Sessions Yet'}
        </h2>
        <p>
          {prior
            ? 'On the same step, kerb touches went from ' +
              prior.touches +
              ' to ' +
              latest.touches +
              '. ' +
              (clean(latest)
                ? 'The latest attempt completed the park without contact.'
                : 'The latest attempt did not finish contact-free.')
            : 'Repeat the same step on the same course with the same car to compare your attempts.'}
        </p>
        <Link href={latest ? practiceHref(latest) : '/plan'}>
          {latest ? 'Retry this exercise' : 'Open practice plan'} ↗
        </Link>
      </section>
    </>
  )
}
function History({ records }: { records: SessionRecord[] }) {
  const [filter, setFilter] = useState('all')
  const emptyHeading = useRef<HTMLHeadingElement>(null)
  const list = records.filter((r) => filter === 'all' || (filter === 'clean' ? clean(r) : !clean(r)))
  return (
    <>
      <h1>Session History</h1>
      <div className="ll-history-tools">
        <span>
          {records.length} {records.length === 1 ? 'session' : 'sessions'}
        </span>
        <div className="ll-filter">
          <label htmlFor="history-filter">Show</label>
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger id="history-filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="ll-product ll-history-picker" position="popper">
              <SelectGroup>
                <SelectItem value="all">All runs</SelectItem>
                <SelectItem value="clean">Clean parks</SelectItem>
                <SelectItem value="retry">Practice retries</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>
      {list.length ? (
        <ol className="ll-session-list">
          {list.map((r) => (
            <li key={r.id}>
              <time dateTime={new Date(r.ended).toISOString()}>{shortDate(r.ended)}</time>
              <div>
                <b>{stepNames[r.trigger][r.step]}</b>
                <small>{setupName(r)}</small>
                <small>{clean(r) ? 'Clean park' : r.parked ? 'Parked with contact' : 'Unfinished attempt'}</small>
              </div>
              <span>
                {r.touches} kerb {r.touches === 1 ? 'touch' : 'touches'}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <section className="ll-card ll-history-empty">
          <Glyph name="clock-counter-clockwise" size={32} />
          <h2 ref={records.length ? undefined : emptyHeading} tabIndex={-1}>
            {records.length ? 'No Matching Runs' : 'No Sessions Yet'}
          </h2>
          <p>
            {records.length
              ? 'Choose another filter to see your attempts.'
              : 'Your personal attempts will appear here after you drive and review a run.'}
          </p>
          <Link className="ll-action" href="/plan">
            Open practice plan
          </Link>
        </section>
      )}
      <Dialog>
        <div className="ll-history-foot">
          <p>Each entry records the street condition and kerb touches on this device.</p>
          {records.length > 0 && (
            <DialogTrigger asChild>
              <Button variant="ghost" className="ll-text-button">
                Clear history
              </Button>
            </DialogTrigger>
          )}
        </div>
        <DialogContent
          className="ll-product ll-history-dialog"
          showCloseButton={false}
          onCloseAutoFocus={(event) => {
            if (emptyHeading.current) {
              event.preventDefault()
              emptyHeading.current.focus()
            }
          }}
        >
          <DialogTitle>Clear This Device’s History?</DialogTitle>
          <DialogDescription>This removes your recorded attempts from this browser.</DialogDescription>
          <div className="ll-history-dialog-actions">
            <DialogClose asChild>
              <Button variant="secondary" className="ll-soft">
                Keep history
              </Button>
            </DialogClose>
            <DialogClose asChild>
              <Button className="ll-action" onClick={clearJournal}>
                Clear attempts
              </Button>
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
export function Journal({ screen }: { screen: Screen }) {
  const records = useJournal()
  return (
    <Workspace title={titles[screen]}>
      <div className="ll-journal">
        {screen === 'overview' ? (
          <Overview records={records} />
        ) : screen === 'analytics' ? (
          <Analytics records={records} />
        ) : (
          <History records={records} />
        )}
      </div>
    </Workspace>
  )
}

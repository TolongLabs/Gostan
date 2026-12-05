'use client'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { PracticeSetupPicker, defaultSetup, type PracticeSetup } from '@/components/gostan/practice-setup'
import { isCourseId, isVehicleId } from '@/lib/street/courses'
import { Practice } from '../practice/practice'
import { Workspace } from '@/components/gostan/shell'
import { Glyph } from '@/components/gostan/brand'
import { examples, validatedReading, type Reading } from '@/lib/street/reading'
import type { Trigger } from '@/lib/street/simulation'
import { ladderName, stepNames } from '@/lib/gostan/device'
import { checkComposition, mix, primary, quotes } from '@/lib/street/compose'
import { DrillReview, SavedDrillOffer, readyDrill, type Composed } from './drill-review'
import { restoredDrill, returnToPlan, startDrive, useActiveDrive } from './plan-navigation'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import styles from './plan.module.css'

const unfinished = 'The AI could not build your drill in time. Drive the saved drill below or try again.'
type Draft = {
  note: string
  reading: Reading | null
  source: string
  supplied: boolean
  personalNote: string | null
}
const empty: Draft = { note: examples.traffic.note, reading: null, source: '', supplied: true, personalNote: null }
const draftKey = 'gostan.plan.v1'
const subscribe = () => () => {}
function restoreSetup(): PracticeSetup {
  try {
    const saved = JSON.parse(sessionStorage.getItem('gostan.plan.setup.v1') ?? 'null')
    if (isCourseId(saved?.course) && isVehicleId(saved?.vehicle))
      return { course: saved.course, vehicle: saved.vehicle }
  } catch {
    /* Storage is optional. */
  }
  return defaultSetup
}
function restore(): Draft {
  try {
    const data = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null')
    if (typeof data?.note !== 'string' || data.note.length > 1200) return empty
    const source = typeof data.source === 'string' ? data.source : ''
    let reading: Reading | null = null
    try {
      if (data.reading) reading = validatedReading(data.note, data.reading)
    } catch {
      /* Keep the note even if its stored reading is invalid. */
    }
    return {
      note: data.note,
      source: reading ? source : '',
      reading,
      supplied:
        typeof data.supplied === 'boolean'
          ? data.supplied
          : Object.values(examples).some((example) => example.note === data.note) && source !== 'Live reading',
      personalNote: typeof data.personalNote === 'string' && data.personalNote.length <= 1200 ? data.personalNote : null
    }
  } catch {
    return empty
  }
}
export function Plan({ livePortrait }: { livePortrait: boolean }) {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
  return <PlanEditor key={String(hydrated)} livePortrait={livePortrait} remember={hydrated} />
}
function PlanEditor({ livePortrait, remember }: { livePortrait: boolean; remember: boolean }) {
  const [draft, setDraft] = useState(() => (remember ? restore() : empty))
  const [setup, setSetup] = useState(() => (remember ? restoreSetup() : defaultSetup))
  function chooseSetup(next: PracticeSetup) {
    setSetup(next)
    try {
      sessionStorage.setItem('gostan.plan.setup.v1', JSON.stringify(next))
    } catch {
      /* Keep this tab usable. */
    }
  }
  const { note, reading, source, supplied, personalNote } = draft
  const noteField = useRef<HTMLTextAreaElement>(null)
  const [focusRequest, setFocusRequest] = useState(0)
  function requestNoteFocus() {
    setFocusRequest((count) => count + 1)
  }
  useLayoutEffect(() => {
    const field = noteField.current
    if (!focusRequest || !field) return
    field.focus()
    field.setSelectionRange(field.value.length, field.value.length)
  }, [focusRequest])
  const [correct, setCorrect] = useState(false),
    [changed, setChanged] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const start = useActiveDrive()
  const request = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      const controller = request.current
      request.current = null
      controller?.abort()
    },
    []
  )
  // The drill composer runs beside the note reader; driving a ready-made drill never cancels it.
  const [composed, setComposed] = useState<Composed | null>(() =>
      remember ? restoredDrill('gostanReviewedDrill') : null
    ),
    [composing, setComposing] = useState(false),
    [refusal, setRefusal] = useState(''),
    [composeError, setComposeError] = useState(''),
    [waited, setWaited] = useState(false)
  const composer = useRef<AbortController | null>(null)
  useEffect(() => () => composer.current?.abort(), [])
  function resetCompose() {
    composer.current?.abort()
    composer.current = null
    setComposing(false)
    setComposed(null)
    setRefusal('')
    setComposeError('')
    setWaited(false)
  }
  // One button builds a drill from any note. If the composer refuses, times out or is offline,
  // the note reader's one-worry plan follows, then the labelled saved drill.
  async function compose() {
    cancel()
    const asked = note.trim()
    const controller = new AbortController()
    composer.current = controller
    setComposing(true)
    const timer = setTimeout(() => controller.abort(), 15000)
    let failed = false
    try {
      const res = await fetch('/api/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: asked }),
        signal: controller.signal
      })
      const result = await res.json()
      if (composer.current !== controller) return
      failed = true
      if (res.status === 422 && typeof result.refusal === 'string') return setRefusal(result.refusal)
      if (!res.ok) throw Error(result.error || unfinished)
      // Code checks every value again before play.
      const checked = checkComposition(asked, result.composition)
      if (!checked.ok) return setRefusal(checked.refusal)
      failed = false
      setComposed({ note: asked, composition: result.composition, drill: checked.drill, source: result.source })
      chooseSetup({ course: checked.drill.course, vehicle: checked.drill.vehicle })
    } catch (e) {
      if (composer.current === controller) {
        failed = true
        setComposeError(e instanceof Error && e.name === 'Error' ? e.message : unfinished)
      }
    } finally {
      clearTimeout(timer)
      if (composer.current === controller) {
        setComposing(false)
        if (failed) void read(true)
      }
    }
  }
  function drive(next: Composed, whileWaiting = false) {
    if (next === readyDrill) chooseSetup({ course: next.drill.course, vehicle: next.drill.vehicle })
    setWaited(whileWaiting)
    startDrive('custom', next, composed)
  }
  useEffect(() => {
    if (remember)
      try {
        sessionStorage.setItem(draftKey, JSON.stringify(draft))
      } catch {
        /* Private browsing still supports the current plan. */
      }
  }, [draft, remember])
  function cancel() {
    request.current?.abort()
    request.current = null
    setBusy(false)
    setError('')
    setCorrect(false)
    setChanged('')
    resetCompose()
  }
  function edit() {
    cancel()
    setDraft({ ...draft, reading: null, source: '' })
    requestNoteFocus()
  }
  function returnToNote() {
    if (personalNote === null) return
    cancel()
    setDraft({ note: personalNote, reading: null, source: '', supplied: false, personalNote: null })
    requestNoteFocus()
  }
  function saved(trigger: Trigger) {
    cancel()
    setDraft({
      ...examples[trigger],
      source: 'Saved example',
      supplied: true,
      personalNote: personalNote ?? (supplied ? null : note)
    })
  }
  /** The note reader. As the composer's fallback it keeps the composer's message on screen. */
  async function read(fallback = false) {
    if (fallback) {
      request.current?.abort()
      setError('')
    } else cancel()
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    const timer = setTimeout(() => controller.abort(), 5000)
    try {
      const res = await fetch('/api/reading', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note }),
        signal: controller.signal
      })
      const result = await res.json()
      if (request.current !== controller) return
      if (!res.ok) throw Error(result.error)
      setDraft({ ...draft, reading: validatedReading(note, result.reading), source: result.source })
    } catch (e) {
      if (request.current === controller)
        setError(e instanceof Error && e.name === 'Error' ? e.message : 'Reader offline. Choose a saved example below.')
    } finally {
      clearTimeout(timer)
      if (request.current === controller) {
        request.current = null
        setBusy(false)
      }
    }
  }
  // One object per drive, so a toast re-render never restarts the replay.
  const driving = useMemo(() => (start === 'custom' ? restoredDrill('gostanDrill') : null), [start])
  const ladder = useMemo(() => (driving ? mix(driving.drill) : undefined), [driving])
  if (driving)
    return (
      <>
        {waited && (
          <p className={'ll-product ' + styles.toast} role="status">
            {composing
              ? 'Building your drill from your words…'
              : composed
                ? 'Your drill is ready.'
                : busy
                  ? 'Reading your note…'
                  : reading
                    ? 'Your plan is ready.'
                    : refusal
                      ? 'Your note could not become a drill.'
                      : 'The AI did not finish your drill.'}{' '}
            {!composing && !busy && (
              <button className="ll-action" onClick={returnToPlan}>
                {composed ? 'See my drill' : reading ? 'See my plan' : 'See why'}
              </button>
            )}
          </p>
        )}
        <Practice
          key={driving.note}
          livePortrait={livePortrait}
          initialTrigger={primary(driving.drill)}
          drill={ladder}
          initialCourse={setup.course}
          initialVehicle={setup.vehicle}
          onSetupChange={chooseSetup}
          reading={{ source: driving.source, cause: quotes(driving.drill).join('” · “') }}
          onPlan={returnToPlan}
        />
      </>
    )
  if (start && start !== 'custom')
    return (
      <Practice
        livePortrait={livePortrait}
        initialTrigger={start}
        initialCourse={setup.course}
        initialVehicle={setup.vehicle}
        onSetupChange={chooseSetup}
        reading={reading ? { source, cause: reading.cause } : undefined}
        onPlan={returnToPlan}
      />
    )
  const supported = reading && reading.trigger !== 'unsupported' ? reading.trigger : null
  return (
    <Workspace title={composed ? 'Your Practice Drill' : reading ? 'Your Practice Plan' : 'Create Practice Plan'}>
      {composed ? (
        <DrillReview
          composed={composed}
          exampleNote={supplied}
          setup={setup}
          onSetup={chooseSetup}
          onEdit={edit}
          onStart={() => drive(composed)}
        />
      ) : !reading ? (
        <div className={styles.create}>
          <h1>What Makes Parking Hard?</h1>
          <p className={styles.intro}>
            {remember
              ? 'Describe the moment you hesitate. Mention what you already feel comfortable doing.'
              : 'Preparing your practice plan…'}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!busy && !composing && note.trim()) void compose()
            }}
          >
            <div className={'ll-card ll-subtle ' + styles.note}>
              <Label htmlFor="parking-note">
                <small>{supplied ? 'Example Note' : 'Your Words'}</small>
              </Label>
              <Textarea
                ref={noteField}
                id="parking-note"
                className={styles.words}
                disabled={!remember}
                maxLength={1200}
                rows={3}
                value={note}
                onChange={(e) => {
                  cancel()
                  setDraft({ ...draft, note: e.target.value, reading: null, source: '', supplied: false })
                }}
              />
            </div>
            <p className={'ll-card ll-tinted ' + styles.preview}>
              {note.trim() === examples.traffic.note
                ? 'The bay stays the same. On the final step, the waiting driver sounds the horn.'
                : note.trim() === examples.marker.note
                  ? 'The bay stays the same. Practise first with a turn cue, then find the marker yourself.'
                  : note.trim() === examples.pedestrian.note
                    ? 'The bay stays the same. Wait for one person, then two, to cross behind the car before you reverse.'
                    : 'Your drill will quote the moment you want to practise. If a drill cannot be built, you get a plan from your note that you can correct before you drive.'}
            </p>
            <div className={styles.buttons}>
              <Button
                type="submit"
                size="lg"
                className={styles.submit}
                aria-busy={busy || composing}
                disabled={!remember || busy || composing || !note.trim()}
              >
                {composing ? 'Building your drill…' : busy ? 'Reading your note…' : 'Build my drill'}
              </Button>
            </div>
          </form>
          {personalNote !== null && (
            <button className="ll-text-button" onClick={returnToNote}>
              Return to my note
            </button>
          )}
          {composing && (
            <div className={'ll-card ' + styles.offer} role="status">
              <p>Building your drill from your words. This can take a few seconds.</p>
              <small>Saved drill · not built from your note</small>
              <button className="ll-action" onClick={() => drive(readyDrill, true)}>
                Drive a saved drill while you wait
              </button>
            </div>
          )}
          {(refusal || composeError || error) && !composing && !busy && (
            <>
              <p role="alert" className={styles.error}>
                {[refusal ? 'We could not build this drill. ' + refusal : composeError, error]
                  .filter(Boolean)
                  .join(' ')}
              </p>
              {(refusal || composeError) && <SavedDrillOffer onDrive={() => drive(readyDrill)} />}
            </>
          )}
          <div className={styles.examples}>
            <small>Or try a saved example</small>
            <div>
              <button className="ll-soft" disabled={!remember} onClick={() => saved('traffic')}>
                A car creeps closer <Glyph name="arrow-right" size={16} />
              </button>
              <button className="ll-soft" disabled={!remember} onClick={() => saved('marker')}>
                I lose my turn marker <Glyph name="arrow-right" size={16} />
              </button>
              <button className="ll-soft" disabled={!remember} onClick={() => saved('pedestrian')}>
                People walk behind me <Glyph name="arrow-right" size={16} />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <section aria-label="Note reading" className={styles.review}>
          <h1>Your Practice Plan</h1>
          <div className={'ll-card ll-subtle ' + styles.quote}>
            <div>
              <small>{supplied ? 'Example Note' : 'Your Starting Note'}</small>
              <button className="ll-text-button" onClick={edit}>
                {supplied ? 'Edit example' : 'Edit note'}
              </button>
            </div>
            <blockquote className={styles.words}>“{note}”</blockquote>
            {personalNote !== null && (
              <button className="ll-text-button" onClick={returnToNote}>
                Return to my note
              </button>
            )}
          </div>
          {supported ? (
            <>
              <div className={styles.reading}>
                <small>{source}</small>
                <dl>
                  <dt>Fine</dt>
                  <dd className={styles.words}>{reading.fine ? '“' + reading.fine + '”' : 'Not specified'}</dd>
                  <dt>Trigger</dt>
                  <dd className={styles.words}>“{reading.cause}”</dd>
                  <dt>Practice</dt>
                  <dd>
                    {ladderName(supported)}
                    {source === 'Driver-corrected reading' && ' · your choice'}
                  </dd>
                </dl>
                {changed && (
                  <p role="status" className={styles.changed}>
                    {changed}
                  </p>
                )}
                <button className="ll-text-button" aria-expanded={correct} onClick={() => setCorrect(!correct)}>
                  Correct the reading
                </button>
                {correct && (
                  <fieldset>
                    <legend>What should change in practice?</legend>
                    <p className={styles.hint}>
                      This changes the three steps below. Your words stay as you wrote them.
                    </p>
                    {(['traffic', 'marker', 'pedestrian'] as const).map((t) => (
                      <button
                        key={t}
                        className="ll-soft"
                        onClick={() => {
                          setDraft({
                            ...draft,
                            reading: { ...reading, trigger: t },
                            source: 'Driver-corrected reading'
                          })
                          setCorrect(false)
                          setChanged('Steps updated: ' + ladderName(t) + '. This is your choice, not the quote.')
                        }}
                      >
                        {t === 'traffic'
                          ? 'Distance of the waiting car'
                          : t === 'pedestrian'
                            ? 'People crossing behind the car'
                            : 'Help with the turn-in marker'}
                      </button>
                    ))}
                    <button
                      className="ll-soft"
                      disabled={!reading.fine}
                      onClick={() => {
                        setDraft({
                          ...draft,
                          reading: { ...reading, cause: reading.fine, fine: reading.cause },
                          source: 'Driver-corrected reading'
                        })
                        setChanged('Fine and Trigger swapped. The steps below stay the same.')
                      }}
                    >
                      Swap Fine and Trigger
                    </button>
                  </fieldset>
                )}
              </div>
              <h2>{ladderName(supported)}</h2>
              <p className={styles.hint}>
                Pick one parking course below, then drive these three steps on it. Each step is a harder version of the
                same park. Park without touching anything to unlock the next step.
              </p>
              <ol className={styles.steps}>
                {stepNames[supported].map((name, i) => (
                  <li className={'ll-card ' + (i === 0 ? 'll-tinted' : '')} key={name}>
                    <small>Step 0{i + 1}</small>
                    <h3>{name}</h3>
                    <p>
                      {
                        (supported === 'traffic'
                          ? [
                              'The waiting car stays three lengths back.',
                              'Repeat in the same bay with two lengths behind.',
                              'One car length behind. The waiting driver sounds the horn.'
                            ]
                          : supported === 'pedestrian'
                            ? [
                                'One person crosses behind the car. Wait, then reverse.',
                                'Two people cross, one after the other.',
                                'Three people cross close together.'
                              ]
                            : [
                                'GostanAI calls out the turn-in point.',
                                'Request the cue when you need it.',
                                'Find the same turn without a cue.'
                              ])[i]
                      }
                    </p>
                  </li>
                ))}
              </ol>
              <PracticeSetupPicker setup={setup} onChange={chooseSetup} />
              <button className="ll-action" onClick={() => startDrive(supported)}>
                Start practice
              </button>
            </>
          ) : (
            <section className="ll-card">
              <h2>Choose a flat parking drill</h2>
              <p className={styles.words}>“{reading.cause}” is outside the current drill.</p>
              <button className="ll-soft" onClick={edit}>
                Change my note
              </button>
            </section>
          )}
        </section>
      )}
    </Workspace>
  )
}

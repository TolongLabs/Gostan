'use client'
import { PracticeSetupPicker, type PracticeSetup } from '@/components/gostan/practice-setup'
import { blocks, checkComposition, drillStepNames, mix, savedDrill, stepText, type Drill } from '@/lib/street/compose'
import { condition } from '@/lib/street/simulation'
import styles from './plan.module.css'

export type Composed = { note: string; drill: Drill; source: string }
const saved = checkComposition(savedDrill.note, savedDrill.composition)
if (!saved.ok) throw Error(saved.refusal)
/** The ready-made drill offered while composing and after a slow or failed AI call. */
export const readyDrill: Composed = { note: savedDrill.note, drill: saved.drill, source: 'Saved drill' }

const captions: Record<string, string> = {
  'Composed by AI': 'AI composed this drill from tested building blocks, using your words.',
  'Saved example': 'This drill was prepared ahead of time for this exact note, from the same tested blocks.',
  'Saved drill': 'Built from an example note, not from your words.'
}

export function DrillReview({
  composed,
  exampleNote,
  setup,
  onSetup,
  onEdit,
  onStart
}: {
  composed: Composed
  exampleNote: boolean
  setup: PracticeSetup
  onSetup: (next: PracticeSetup) => void
  onEdit: () => void
  onStart: () => void
}) {
  const { note, drill, source } = composed
  return (
    <section aria-label="Your drill" className={styles.review}>
      <h1>Your Practice Drill</h1>
      <div className={'ll-card ll-subtle ' + styles.quote}>
        <div>
          <small>{exampleNote ? 'Example Note' : 'Your Starting Note'}</small>
          <button className="ll-text-button" onClick={onEdit}>
            {exampleNote ? 'Edit example' : 'Edit note'}
          </button>
        </div>
        <blockquote>“{note}”</blockquote>
      </div>
      <p className={styles.source}>
        <small>{source}</small> {captions[source] ?? ''}
      </p>
      <div className={styles.blocks}>
        <table>
          <caption>What your drill adds, and the words it came from</caption>
          <thead>
            <tr>
              <th scope="col">What happens</th>
              <th scope="col">How many or how close</th>
              <th scope="col">Your words</th>
            </tr>
          </thead>
          <tbody>
            {blocks(drill).map((b) => (
              <tr key={b.name}>
                <td>{b.name}</td>
                <td>{b.amount}</td>
                <td>“{b.quote}”</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {drill.unsupported && (
        <p className={styles.source}>Left out: “{drill.unsupported.quote}”. These drills cannot show that yet.</p>
      )}
      <h2>Three Steps, Easy to Hard</h2>
      <ol className={styles.steps}>
        {drillStepNames.map((name, i) => (
          <li className={'ll-card ' + (i === 0 ? 'll-tinted' : '')} key={name}>
            <small>Step 0{i + 1}</small>
            <h3>{name}</h3>
            <p>{stepText(condition(mix(drill), i))}</p>
          </li>
        ))}
      </ol>
      <PracticeSetupPicker setup={setup} onChange={onSetup} />
      <button className="ll-action" onClick={onStart}>
        Start my drill
      </button>
    </section>
  )
}

export function SavedDrillOffer({ onDrive }: { onDrive: () => void }) {
  return (
    <section aria-label="Saved drill" className={'ll-card ' + styles.offer}>
      <small>Saved drill · not built from your note</small>
      <p>
        A ready-made drill from this example note: “{readyDrill.note}” It adds a car waiting behind you and takes away
        the turn cue.
      </p>
      <button className="ll-action" onClick={onDrive}>
        Drive the saved drill
      </button>
    </section>
  )
}

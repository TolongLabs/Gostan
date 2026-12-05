'use client'
import { useId, useRef, useState } from 'react'
import { courses, vehicles, isVehicleId, type CourseId, type VehicleId } from '@/lib/street/courses'
import { Glyph } from './brand'

export type PracticeSetup = { course: CourseId; vehicle: VehicleId }
export const defaultSetup: PracticeSetup = { course: 'parallel', vehicle: 'myvi' }
const locations: Record<CourseId, string> = {
  parallel: 'Shophouse street',
  'reverse-bay': 'Market court',
  'training-range': 'Driving school circuit',
  'range-three-point': 'JPJ-style training range',
  'range-hill': 'JPJ-style training range'
}

export function PracticeSetupPicker({
  setup,
  onChange,
  onDrive
}: {
  setup: PracticeSetup
  onDrive?: () => void
  onChange: (next: PracticeSetup) => void
}) {
  const group = useId()
  const [draft, setDraft] = useState<PracticeSetup | null>(null)
  const selection = draft ?? setup
  const changed = selection.course !== setup.course || selection.vehicle !== setup.vehicle
  const drive = useRef<HTMLButtonElement>(null)
  function choose(next: PracticeSetup) {
    if (onDrive) setDraft(next)
    else onChange(next)
  }
  return (
    <section className="ll-course-picker" id="practice-setup" aria-label="Practice setup">
      <fieldset>
        <legend>Parking Course</legend>
        <div className="ll-course-options">
          {(['parallel', 'reverse-bay', 'training-range', 'range-three-point'] as const).map((id) => (
            <label key={id} className="ll-course-option">
              <input
                type="radio"
                name={group}
                checked={selection.course === id}
                aria-label={courses[id].name}
                onChange={() => choose({ ...selection, course: id })}
              />
              <span aria-hidden="true" className={'ll-course-still ll-course-' + id} />
              <span className="ll-course-title">
                <strong>{courses[id].name}</strong>
                <small>{locations[id]}</small>
              </span>
              <span className="ll-course-check" aria-hidden="true">
                <Glyph name="check" size={15} />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="ll-setup-footer">
        <label className="ll-vehicle-choice">
          <span>Practice Vehicle</span>
          <select
            value={selection.vehicle}
            onChange={(e) => {
              if (isVehicleId(e.target.value)) choose({ ...selection, vehicle: e.target.value })
            }}
          >
            {Object.entries(vehicles).map(([id, model]) => (
              <option key={id} value={id}>
                {model.name}
              </option>
            ))}
          </select>
        </label>
        {onDrive && (
          <div className="flex flex-wrap items-center gap-3">
            {changed && (
              <p id={`${group}-effect`} className="basis-full text-sm">
                Changing setup starts step 1 and ends your current attempt.
              </p>
            )}
            <button
              ref={drive}
              className="ll-action"
              aria-describedby={changed ? `${group}-effect` : undefined}
              onClick={() => {
                if (changed) onChange(selection)
                setDraft(null)
                onDrive()
              }}
            >
              Drive this setup
            </button>
            {changed && (
              <button
                className="ll-soft"
                onClick={() => {
                  setDraft(null)
                  drive.current?.focus()
                }}
              >
                Keep current setup
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

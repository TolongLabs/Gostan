'use client'
import { useId } from 'react'
import { courses, vehicles, isVehicleId, type CourseId, type VehicleId } from '@/lib/street/courses'
import { Glyph } from './brand'

export type PracticeSetup = { course: CourseId; vehicle: VehicleId }
export const defaultSetup: PracticeSetup = { course: 'parallel', vehicle: 'myvi' }
const locations: Record<CourseId, string> = { parallel: 'Shophouse street', 'reverse-bay': 'Market court' }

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
  return (
    <section className="ll-course-picker" id="practice-setup" aria-label="Practice setup">
      <fieldset>
        <legend>Parking Course</legend>
        <div className="ll-course-options">
          {(['parallel', 'reverse-bay'] as const).map((id) => (
            <label key={id} className="ll-course-option">
              <input
                type="radio"
                name={group}
                checked={setup.course === id}
                aria-label={courses[id].name}
                onChange={() => onChange({ ...setup, course: id })}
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
            value={setup.vehicle}
            onChange={(e) => {
              if (isVehicleId(e.target.value)) onChange({ ...setup, vehicle: e.target.value })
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
          <button className="ll-action" onClick={onDrive}>
            Drive this setup
          </button>
        )}
      </div>
    </section>
  )
}

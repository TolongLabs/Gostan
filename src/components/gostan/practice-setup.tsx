'use client'
import { useId, useRef, useState } from 'react'
import { courses, vehicles, isCourseId, isVehicleId, type CourseId, type VehicleId } from '@/lib/street/courses'
import { Button } from '@/components/ui/button'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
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
  const [draft, setDraft] = useState<PracticeSetup | null>(null)
  const selection = draft ?? setup
  const changed = selection.course !== setup.course || selection.vehicle !== setup.vehicle
  const drive = useRef<HTMLButtonElement>(null)
  function choose(next: PracticeSetup) {
    if (onDrive) setDraft(next)
    else onChange(next)
  }
  return (
    <section
      className="ll-course-picker"
      id="practice-setup"
      aria-label="Practice setup"
      onKeyDown={(event) => event.stopPropagation()}
    >
      <fieldset>
        <legend id={`${group}-course`}>Parking Course</legend>
        <RadioGroup
          className="ll-course-options"
          aria-labelledby={`${group}-course`}
          value={selection.course}
          onValueChange={(id) => {
            if (isCourseId(id)) choose({ ...selection, course: id })
          }}
        >
          {(['parallel', 'reverse-bay'] as const).map((id) => (
            <RadioGroupItem
              key={id}
              variant="card"
              className="ll-course-option"
              value={id}
              aria-label={courses[id].name}
            >
              <span aria-hidden="true" className={'ll-course-still ll-course-' + id} />
              <span className="ll-course-title">
                <strong>{courses[id].name}</strong>
                <small>{locations[id]}</small>
              </span>
              <span className="ll-course-check" aria-hidden="true">
                <Glyph name="check" size={15} />
              </span>
            </RadioGroupItem>
          ))}
        </RadioGroup>
      </fieldset>
      <div className="ll-setup-footer">
        <div className="ll-vehicle-choice">
          <label htmlFor={`${group}-vehicle`}>Practice Vehicle</label>
          <Select
            value={selection.vehicle}
            onValueChange={(id) => {
              if (isVehicleId(id)) choose({ ...selection, vehicle: id })
            }}
          >
            <SelectTrigger id={`${group}-vehicle`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectGroup>
                {Object.entries(vehicles).map(([id, model]) => (
                  <SelectItem key={id} value={id}>
                    {model.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        {onDrive && (
          <div className="flex flex-wrap items-center gap-3">
            {changed && (
              <p id={`${group}-effect`} className="basis-full text-sm">
                Changing setup starts step 1 and ends your current attempt.
              </p>
            )}
            <Button
              ref={drive}
              type="button"
              aria-describedby={changed ? `${group}-effect` : undefined}
              onClick={() => {
                if (changed) onChange(selection)
                setDraft(null)
                onDrive()
              }}
            >
              Drive this setup
            </Button>
            {changed && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setDraft(null)
                  drive.current?.focus()
                }}
              >
                Keep current setup
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

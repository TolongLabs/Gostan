'use client'
import { useCallback, useEffect, useId, useState, type ReactNode } from 'react'
import { Select as SelectPrimitive } from 'radix-ui'
import { Glyph } from '@/components/gostan/brand'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { usePreferences, setPreferences, type Preferences } from '@/lib/gostan/device'
import { speak, stopSpeech } from '@/lib/gostan/speech'
import '@/components/gostan/journal.css'

function SettingsPickerContent({ children, modal }: { children: ReactNode; modal: HTMLDialogElement | null }) {
  if (!modal) {
    return (
      <SelectContent position="popper">
        <SelectGroup>{children}</SelectGroup>
      </SelectContent>
    )
  }
  // Keep the menu inside the simulator's native modal; a body portal is outside its top layer.
  return (
    <SelectPrimitive.Portal container={modal}>
      <SelectPrimitive.Content
        data-slot="select-content"
        className="ll-settings-picker"
        position="popper"
        sideOffset={4}
      >
        <SelectPrimitive.Viewport className="p-1">
          <SelectGroup>{children}</SelectGroup>
        </SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  )
}

export function SimulatorSettings() {
  const prefs = usePreferences()
  const id = useId()
  const [modal, setModal] = useState<HTMLDialogElement | null>(null)
  const settingsRef = useCallback((node: HTMLDivElement | null) => {
    if (node) setModal(node.closest('dialog'))
  }, [])
  useEffect(() => stopSpeech, [])
  useEffect(() => {
    if (!prefs.voice) stopSpeech()
  }, [prefs.voice])
  return (
    <div className="ll-settings" ref={settingsRef}>
      <section className="ll-card">
        <h2>GostanAI Voice</h2>
        <label className="ll-setting-row ll-switch-row" htmlFor={`${id}-voice`}>
          <span>
            <b id={`${id}-voice-label`}>Coach speech</b>
            <span className="ll-setting-description" id={`${id}-voice-description`}>
              Hear short driving cues from Hana. Captions stay on.
            </span>
          </span>
          <Switch
            id={`${id}-voice`}
            aria-labelledby={`${id}-voice-label`}
            aria-describedby={`${id}-voice-description`}
            checked={prefs.voice}
            onCheckedChange={(voice) => {
              if (!voice) stopSpeech()
              setPreferences({ voice })
            }}
          />
        </label>
        <div className="ll-setting-row">
          <label htmlFor={`${id}-language`}>Spoken cue language</label>
          <Select
            value={prefs.language}
            onValueChange={(language) => {
              stopSpeech()
              setPreferences({ language: language as Preferences['language'] })
            }}
          >
            <SelectTrigger id={`${id}-language`}>
              <SelectValue />
            </SelectTrigger>
            <SettingsPickerContent modal={modal}>
              <SelectItem value="en">English</SelectItem>
              <SelectItem value="ms">Bahasa Melayu</SelectItem>
            </SettingsPickerContent>
          </Select>
        </div>
        <Button variant="outline" type="button" disabled={!prefs.voice} onClick={() => speak('turn')}>
          <Glyph name="play" size={16} />
          Preview coach voice
        </Button>
      </section>
      <section className="ll-card">
        <h2>Driving Experience</h2>
        <label className="ll-setting-row ll-switch-row" htmlFor={`${id}-effects`}>
          <span>
            <b id={`${id}-effects-label`}>Driving sounds</b>
            <span className="ll-setting-description" id={`${id}-effects-description`}>
              Engine, horn and contact sounds.
            </span>
          </span>
          <Switch
            id={`${id}-effects`}
            aria-labelledby={`${id}-effects-label`}
            aria-describedby={`${id}-effects-description`}
            checked={prefs.effects}
            onCheckedChange={(effects) => setPreferences({ effects })}
          />
        </label>
        <div className="ll-setting-row">
          <label htmlFor={`${id}-camera`}>Starting camera</label>
          <Select
            value={prefs.camera}
            onValueChange={(camera) => setPreferences({ camera: camera as Preferences['camera'] })}
          >
            <SelectTrigger id={`${id}-camera`}>
              <SelectValue />
            </SelectTrigger>
            <SettingsPickerContent modal={modal}>
              <SelectItem value="Training">Training</SelectItem>
              <SelectItem value="Follow">Follow</SelectItem>
            </SettingsPickerContent>
          </Select>
        </div>
      </section>
      <p className="ll-desc">These preferences apply to this browser.</p>
    </div>
  )
}

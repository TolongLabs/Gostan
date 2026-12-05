'use client'
import { useEffect, useSyncExternalStore } from 'react'
import { Glyph } from '@/components/gostan/brand'
import { usePreferences, setPreferences, type Preferences } from '@/lib/gostan/device'
import { speak, stopSpeech } from '@/lib/gostan/speech'
import '@/components/gostan/journal.css'
function Switch({ name, value, toggle }: { name: string; value: boolean; toggle: () => void }) {
  return (
    <button className="ll-switch" type="button" role="switch" aria-label={name} aria-checked={value} onClick={toggle} />
  )
}
const subscribeToHydration = () => () => {}

export function SimulatorSettings() {
  const ready = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false
  )
  const prefs = usePreferences()
  useEffect(() => stopSpeech, [])
  useEffect(() => {
    if (!prefs.voice) stopSpeech()
  }, [prefs.voice])
  return (
    <fieldset disabled={!ready} aria-label="Simulator preferences" className="ll-settings m-0 min-w-0 border-0 p-0">
      <section className="ll-card">
        <h2>GostanAI Voice</h2>
        <div className="ll-setting-row">
          <div>
            <b>Coach speech</b>
            <p>Hear short driving cues from Hana. Captions stay on.</p>
          </div>
          <Switch
            name="Coach speech"
            value={prefs.voice}
            toggle={() => {
              if (prefs.voice) stopSpeech()
              setPreferences({ voice: !prefs.voice })
            }}
          />
        </div>
        <label className="ll-setting-row">
          <span>Spoken cue language</span>
          <select
            value={prefs.language}
            onChange={(e) => {
              stopSpeech()
              setPreferences({ language: e.target.value as Preferences['language'] })
            }}
          >
            <option value="en">English</option>
            <option value="ms">Bahasa Melayu</option>
          </select>
        </label>
        <button className="ll-soft" disabled={!prefs.voice} onClick={() => speak('turn')}>
          <Glyph name="play" size={16} />
          Preview coach voice
        </button>
      </section>
      <section className="ll-card">
        <h2>Driving Experience</h2>
        <div className="ll-setting-row">
          <div>
            <b>Driving sounds</b>
            <p>Engine, horn and contact sounds.</p>
          </div>
          <Switch
            name="Driving sounds"
            value={prefs.effects}
            toggle={() => setPreferences({ effects: !prefs.effects })}
          />
        </div>
        <label className="ll-setting-row">
          <span>Starting camera</span>
          <select
            value={prefs.camera}
            onChange={(e) => setPreferences({ camera: e.target.value as Preferences['camera'] })}
          >
            <option>Driver&apos;s Seat</option>
            <option>Training</option>
            <option>Follow</option>
          </select>
        </label>
      </section>
      <p className="ll-desc" role="status">
        {ready ? 'These preferences apply to this browser.' : 'Loading your preferences…'}
      </p>
    </fieldset>
  )
}

'use client'
import { useSyncExternalStore } from 'react'
import { isCourseId, isVehicleId, type CourseId, type VehicleId } from '@/lib/street/courses'
import type { Mix, Trigger } from '@/lib/street/simulation'
import { isTrigger, journalDrill, type JournalDrill } from '@/lib/street/journal-drill'
import type { Attempt } from '@/lib/street/replay'

export type Preferences = {
  voice: boolean
  effects: boolean
  language: 'en' | 'ms'
  camera: 'Training' | 'Follow' | "Driver's Seat"
}
// A first visit starts in the driver's seat; Training and Follow stay one View press away.
const defaults: Preferences = { voice: true, effects: true, language: 'en', camera: "Driver's Seat" }
const cameras: Preferences['camera'][] = ['Training', 'Follow', "Driver's Seat"]
const settingsKey = 'gostan.settings.v1'
const prefix = 'gostan.attempt.v1.'
const event = 'gostan:device-change'
export type SessionRecord = {
  id: string
  ended: number
  step: number
  course: CourseId
  vehicle: VehicleId
  touches: number
  parked: boolean
  contact: boolean
  turn: number | null
} & ({ trigger: Trigger } | { trigger: 'custom'; primary: Trigger; drill: JournalDrill })
const memory = new Map<string, string>()
const erased = new Set<string>()

function read(key: string) {
  if (erased.has(key)) return null
  if (memory.has(key)) return memory.get(key)!
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, value: string) {
  erased.delete(key)
  try {
    localStorage.setItem(key, value)
    memory.delete(key)
  } catch {
    memory.set(key, value)
  }
  window.dispatchEvent(new Event(event))
}
function parse(raw: string | null) {
  try {
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
function subscribe(listener: () => void) {
  window.addEventListener(event, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(event, listener)
    window.removeEventListener('storage', listener)
  }
}
let settingsRaw: string | null = null,
  settings = defaults
export function getPreferences(): Preferences {
  const raw = read(settingsKey)
  if (raw !== settingsRaw) {
    settingsRaw = raw
    const p = parse(raw)
    settings = {
      voice: typeof p?.voice === 'boolean' ? p.voice : defaults.voice,
      effects: typeof p?.effects === 'boolean' ? p.effects : defaults.effects,
      language: p?.language === 'ms' ? 'ms' : 'en',
      camera: cameras.includes(p?.camera) ? p.camera : defaults.camera
    }
  }
  return settings
}
export function setPreferences(patch: Partial<Preferences>) {
  write(settingsKey, JSON.stringify({ ...getPreferences(), ...patch }))
}
export function usePreferences() {
  return useSyncExternalStore(subscribe, getPreferences, () => defaults)
}

function recordKeys() {
  const keys = new Set(memory.keys())
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key) keys.add(key)
    }
  } catch {
    /* Device storage is optional. */
  }
  return [...keys].filter((k) => k.startsWith(prefix) && !erased.has(k))
}
let lastSignature = '',
  cached: SessionRecord[] = []
const empty: SessionRecord[] = []
function snapshot() {
  const data = recordKeys()
    .sort()
    .map((k) => read(k))
  const signature = JSON.stringify(data)
  if (signature === lastSignature) return cached
  lastSignature = signature
  cached = data
    .map(parse)
    .map(readRecord)
    .filter((s): s is SessionRecord => s !== null)
    .sort((a, b) => b.ended - a.ended || b.id.localeCompare(a.id))
  return cached
}
function readRecord(s: ReturnType<typeof parse>): SessionRecord | null {
  if (s && isTrigger(s.trigger) && s.course === undefined && s.vehicle === undefined)
    s = { ...s, course: 'parallel', vehicle: 'myvi' }
  if (
    !s ||
    typeof s.id !== 'string' ||
    !Number.isSafeInteger(s.ended) ||
    s.ended < 0 ||
    s.ended > 8_640_000_000_000_000 ||
    !isCourseId(s.course) ||
    !isVehicleId(s.vehicle) ||
    !Number.isInteger(s.step) ||
    s.step < 0 ||
    s.step >= 3 ||
    !Number.isInteger(s.touches) ||
    s.touches < 0 ||
    typeof s.parked !== 'boolean' ||
    typeof s.contact !== 'boolean' ||
    (s.turn !== null && !Number.isFinite(s.turn))
  )
    return null
  const { id, ended, step, course, vehicle, touches, parked, contact, turn } = s
  const outcome = { id, ended, step, course, vehicle, touches, parked, contact, turn }
  if (s.trigger === 'custom') {
    const drill = journalDrill(s.drill)
    return drill && isTrigger(s.primary) ? { ...outcome, trigger: 'custom', primary: s.primary, drill } : null
  }
  return isTrigger(s.trigger) && s.drill === undefined && s.primary === undefined
    ? { ...outcome, trigger: s.trigger }
    : null
}
export function useJournal() {
  return useSyncExternalStore(subscribe, snapshot, () => empty)
}
export function saveAttempt(
  id: string,
  trigger: Trigger,
  step: number,
  attempt: Attempt,
  turn: number | null,
  course: CourseId = 'parallel',
  vehicle: VehicleId = 'myvi',
  drill?: Mix
) {
  if (attempt.frames.length < 2) return
  const custom = journalDrill(drill)
  if (drill !== undefined && !custom) return
  const key = prefix + id
  const previous = readRecord(parse(read(key)))
  const entry: SessionRecord = {
    id,
    ended: previous?.ended ?? Date.now(),
    ...(custom ? ({ trigger: 'custom', primary: trigger, drill: custom } as const) : { trigger }),
    step,
    course,
    vehicle,
    touches: attempt.touches,
    parked: attempt.complete,
    contact: Boolean(attempt.contact),
    turn
  }
  write(key, JSON.stringify(entry))
}
export function clearJournal() {
  for (const key of recordKeys()) {
    memory.delete(key)
    try {
      localStorage.removeItem(key)
      erased.delete(key)
    } catch {
      erased.add(key)
    }
  }
  window.dispatchEvent(new Event(event))
}
export const clean = (s: SessionRecord) => s.parked && !s.contact && s.touches === 0
export const ladderName = (t: Trigger) =>
  t === 'traffic' ? 'The Car Behind You' : t === 'pedestrian' ? 'People Behind You' : 'Finding Your Turn'
export const stepNames = {
  traffic: ['Three Car Lengths', 'Two Car Lengths', 'One Short Honk'],
  marker: ['Guided Turn', 'Ask for the Cue', 'Find Your Own Marker'],
  pedestrian: ['One Person Crossing', 'Two People Crossing', 'Three People Together']
} as const

'use client'
import { useSyncExternalStore } from 'react'
import type { Trigger } from '@/lib/street/simulation'
import { checkComposition } from '@/lib/street/compose'
import type { Composed } from './drill-review'

const driveChange = 'gostan:plan-drive'

function subscribeDrive(update: () => void) {
  window.addEventListener('popstate', update)
  window.addEventListener(driveChange, update)
  return () => {
    window.removeEventListener('popstate', update)
    window.removeEventListener(driveChange, update)
  }
}

function activeDrive(): Trigger | 'custom' | null {
  const drill = new URLSearchParams(window.location.search).get('drive')
  return drill === 'traffic' || drill === 'pedestrian' || drill === 'marker' || drill === 'custom' ? drill : null
}

export function useActiveDrive() {
  return useSyncExternalStore(subscribeDrive, activeDrive, () => null)
}

export function restoredDrill(key: 'gostanDrill' | 'gostanReviewedDrill'): Composed | null {
  const entry = window.history.state?.[key]
  if (typeof entry?.note !== 'string' || entry.note.length > 1200 || typeof entry.source !== 'string') return null
  // Check the stored answer again, exactly as when it first arrived.
  const checked = checkComposition(entry.note, entry.composition)
  return checked.ok
    ? { note: entry.note, composition: entry.composition, drill: checked.drill, source: entry.source }
    : null
}

export function startDrive(trigger: Trigger | 'custom', drill?: Composed, reviewed?: Composed | null) {
  const url = new URL(window.location.href)
  url.hash = ''
  url.searchParams.set('drive', trigger)
  // Keep the quoted note on this tab's history entries and out of the URL.
  if (reviewed) window.history.replaceState({ gostanReviewedDrill: reviewed }, '', window.location.href)
  window.history.pushState({ gostanPlanDrive: true, gostanDrill: drill, gostanReviewedDrill: reviewed }, '', url)
  window.dispatchEvent(new Event(driveChange))
}

export function returnToPlan() {
  if (window.history.state?.gostanPlanDrive && !window.location.hash) {
    window.history.back()
    return
  }
  const url = new URL(window.location.href)
  url.hash = ''
  url.searchParams.delete('drive')
  window.history.replaceState(null, '', url)
  window.dispatchEvent(new Event(driveChange))
}

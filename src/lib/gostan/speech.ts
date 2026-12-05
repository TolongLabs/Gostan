'use client'
import { getPreferences } from './device'
export type CoachCue = 'turn' | 'kerb' | 'clear'
export const transcript = {
  turn: { en: 'Reverse slowly. Turn left now.', ms: 'Undur perlahan. Pusing kiri sekarang.' },
  kerb: { en: 'Kerb touched. Check your rear wheel.', ms: 'Tayar terkena bebendul. Periksa tayar belakang.' },
  clear: { en: 'Nicely parked. Take a look at your replay.', ms: 'Cantik parkir tadi. Jom tengok semula.' }
}
let speaking: HTMLAudioElement | null = null
/** True while a spoken coach cue is still playing. */
export function isSpeaking() {
  return speaking !== null
}
export function stopSpeech() {
  if (speaking) {
    speaking.pause()
    speaking = null
  }
}
export function speak(cue: CoachCue) {
  stopSpeech()
  const pref = getPreferences()
  if (!pref.voice) return
  const clip = new Audio('/gostan/speech/' + cue + '-' + pref.language + '.mp3')
  speaking = clip
  clip.onended = () => {
    if (speaking === clip) speaking = null
  }
  void clip.play().catch(() => {
    if (speaking === clip) speaking = null
  })
}

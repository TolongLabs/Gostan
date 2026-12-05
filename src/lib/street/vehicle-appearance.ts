import type { VehicleId } from './courses'

export const finishes = {
  myvi: { name: 'Myvi', cue: 'gold car', paint: 0xe6ac41, map: '#edb34e' },
  sedan: { name: 'Sedan', cue: 'blue sedan', paint: 0x528ba7, map: '#78b7cb' },
  mpv: { name: 'MPV', cue: 'burgundy MPV', paint: 0x93465a, map: '#d68899' }
} satisfies Record<VehicleId, { name: string; cue: string; paint: number; map: string }>

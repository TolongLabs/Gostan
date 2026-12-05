type HapticSettings = { enabled: boolean; paused: boolean; reducedMotion: boolean }
type SteeringHaptics = { centreSide: number; lockSide: number }

export const initialSteeringHaptics = (): SteeringHaptics => ({ centreSide: 0, lockSide: 0 })

function allowed({ enabled, paused, reducedMotion }: HapticSettings) {
  return enabled && !paused && !reducedMotion
}

export function leverHaptic(previous: number, next: number, settings: HapticSettings) {
  return allowed(settings) && previous !== next ? 15 : null
}

export function steeringHaptic(previous: SteeringHaptics, steer: number, settings: HapticSettings) {
  const side = Math.sign(steer),
    magnitude = Math.abs(steer)
  const crossedCentre = previous.centreSide !== 0 && side !== previous.centreSide
  // Re-arm centre only after moving away; keep lock latched through jitter near ±1.
  const centreSide = magnitude >= 0.05 ? side : crossedCentre ? 0 : previous.centreSide
  const lockSide = magnitude === 1 ? side : magnitude > 0.9 && side === previous.lockSide ? side : 0
  const reachedLock = lockSide !== 0 && lockSide !== previous.lockSide
  return {
    state: { centreSide, lockSide },
    pattern: !allowed(settings) ? null : reachedLock ? 30 : crossedCentre ? 10 : null
  }
}

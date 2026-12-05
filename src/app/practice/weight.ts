// Visual weight transfer for the player's car body. Rendering only: nothing here feeds the
// simulation, scoring or replays. Positive pitch lowers the nose (braking while moving forward,
// or pulling away in reverse); negative pitch lowers the tail.
const stiffness = 190, // about 2.2 Hz body bounce
  damping = 9.5, // settles in well under a second
  // Speed now builds and brakes over fractions of a second, so each frame's change is small:
  // this kick dips about 1.3 degrees braking at 4 m/s² from full speed.
  kick = 0.8, // pitch rate (rad/s) per m/s of speed change
  limit = 0.045 // about 2.6 degrees

export type Weight = { pitch: number; rate: number; speed: number }
export const level = (): Weight => ({ pitch: 0, rate: 0, speed: 0 })

/** Advance the body by `dt` seconds given the car's signed forward speed (m/s). */
export function settle(w: Weight, speed: number, dt: number): Weight {
  const step = Math.min(Math.max(dt, 0), 0.1)
  // A speed change is a jolt: losing forward speed (or gaining reverse speed) dips the nose.
  let rate = w.rate - kick * (speed - w.speed)
  let pitch = w.pitch
  // Semi-implicit Euler in small slices stays stable at any frame rate.
  for (let t = step; t > 1e-6; t -= 1 / 240) {
    const h = Math.min(t, 1 / 240)
    rate += (-stiffness * pitch - damping * rate) * h
    pitch = Math.max(-limit, Math.min(limit, pitch + rate * h))
  }
  if (Math.abs(pitch) < 1e-4 && Math.abs(rate) < 2e-3) return { pitch: 0, rate: 0, speed }
  return { pitch, rate, speed }
}

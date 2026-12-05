const radians = Math.PI / 180
const fullLock = 20

/** Tracks clockwise roll about the screen normal, relative to the first usable sample. */
export class TiltSteering {
  private lastRoll: number | null = null
  private degrees = 0

  update(beta: number | null, gamma: number | null) {
    if (beta === null || gamma === null || !Number.isFinite(beta) || !Number.isFinite(gamma)) return null

    // Project world up into the device screen plane (Z-X-Y Euler convention).
    // Alpha is irrelevant. A screen orientation change only rotates the axes by
    // a constant offset; measuring relative roll in device axes avoids an OS
    // rotation causing a jump, and clockwise is positive in either landscape.
    const x = -Math.cos(beta * radians) * Math.sin(gamma * radians)
    const y = Math.sin(beta * radians)
    // Near horizontal, the projection is too short for a reliable roll angle.
    if (Math.hypot(x, y) < 0.15) return null
    const roll = Math.atan2(-x, y) / radians
    if (this.lastRoll !== null) {
      // Unwrap successive samples, not the total offset: full lock must survive
      // passing 90° and crossing the ±180° branch cut until the phone returns.
      const delta = ((roll - this.lastRoll + 540) % 360) - 180
      this.degrees += delta
      if (Math.abs(this.degrees) < 1e-9) this.degrees = 0
    }
    this.lastRoll = roll
    return { degrees: this.degrees, steer: Math.max(-1, Math.min(1, this.degrees / fullLock)) }
  }

  recentre() {
    // If no valid sample has arrived yet, the first one will still calibrate.
    this.degrees = 0
  }
}

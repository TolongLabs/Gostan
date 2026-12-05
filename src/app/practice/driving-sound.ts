// All sounds are synthesised locally. The browser opens audio on a user gesture.
export function drivingSound() {
  let ctx: AudioContext | undefined,
    motor: OscillatorNode | undefined,
    gain: GainNode | undefined,
    enabled = false,
    moving = false
  return {
    async enable() {
      if (!ctx) {
        ctx = new AudioContext()
        motor = ctx.createOscillator()
        gain = ctx.createGain()
        motor.type = 'triangle'
        motor.frequency.value = 55
        gain.gain.value = 0
        motor.connect(gain)
        gain.connect(ctx.destination)
        motor.start()
      }
      enabled = true
      await ctx.resume()
      if (enabled && gain) gain.gain.setTargetAtTime(moving ? 0.045 : 0, ctx.currentTime, 0.035)
    },
    mute() {
      enabled = false
      moving = false
      if (gain && ctx) gain.gain.setTargetAtTime(0, ctx.currentTime, 0.025)
      void ctx?.suspend().catch(() => {})
    },
    travel(next: boolean) {
      if (moving === next) return
      moving = next
      if (gain && ctx) gain.gain.setTargetAtTime(enabled && moving ? 0.045 : 0, ctx.currentTime, 0.035)
    },
    hit(kind: string) {
      if (!enabled || !ctx) return
      const source = ctx.createOscillator(),
        amp = ctx.createGain(),
        t = ctx.currentTime
      source.type = kind === 'kerb' ? 'sawtooth' : kind === 'horn' ? 'square' : 'triangle'
      source.frequency.setValueAtTime(kind === 'horn' ? 310 : kind === 'kerb' ? 120 : 75, t)
      source.frequency.exponentialRampToValueAtTime(kind === 'horn' ? 294 : 36, t + 0.14)
      amp.gain.setValueAtTime(0.0001, t)
      amp.gain.exponentialRampToValueAtTime(0.07, t + 0.008)
      amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
      source.connect(amp)
      amp.connect(ctx.destination)
      source.start(t)
      source.stop(t + 0.17)
      source.onended = () => {
        source.disconnect()
        amp.disconnect()
      }
    },
    dispose() {
      enabled = false
      motor?.stop()
      void ctx?.close().catch(() => {})
    }
  }
}

// Scanner sounds, made in the browser so they work offline. iPhones cannot
// vibrate from a web page, so every result also has its own sound.
export type ScanSound = "ok" | "already" | "rejected" | "unchecked"

// [start, seconds, hertz]
const TONES: Record<ScanSound, [number, number, number][]> = {
  ok: [[0, 0.15, 880]],
  already: [
    [0, 0.1, 660],
    [0.18, 0.1, 660],
  ],
  rejected: [[0, 0.7, 180]],
  unchecked: [[0, 0.25, 440]],
}

const VIBRATION: Record<ScanSound, number[]> = {
  ok: [80],
  already: [60, 60, 60],
  rejected: [500],
  unchecked: [200],
}

let context: AudioContext | null = null

/** Call from a button press: browsers only allow sound after one. */
export function unlockScanSound(): void {
  try {
    context ??= new AudioContext()
    void context.resume()
  } catch {
    context = null
  }
}

export function playScanSound(sound: ScanSound): void {
  navigator.vibrate?.(VIBRATION[sound])
  unlockScanSound()
  if (!context) return
  for (const [start, seconds, hertz] of TONES[sound]) {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const at = context.currentTime + start
    oscillator.type = sound === "rejected" ? "square" : "sine"
    oscillator.frequency.value = hertz
    gain.gain.setValueAtTime(0.4, at)
    gain.gain.exponentialRampToValueAtTime(0.001, at + seconds)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(at)
    oscillator.stop(at + seconds)
  }
}

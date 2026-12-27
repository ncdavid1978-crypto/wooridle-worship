// Lightweight Web Audio API synthesizer for Worship-Book quick Piano & Guitar chord previews.
// Zero external audio files — works fully offline on iPad, iPhone, Android, and desktop.

let sharedAudioCtx = null

function getAudioContext() {
  if (typeof window === 'undefined') return null
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return null
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx()
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {})
  }
  return sharedAudioCtx
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

/**
 * Play a warm electric-piano-like tone for a single MIDI note.
 */
export function playPianoNote(midi, { duration = 1.4, gain = 0.22, startOffset = 0 } = {}) {
  const ctx = getAudioContext()
  if (!ctx) return

  const now = ctx.currentTime + startOffset
  const freq = midiToFreq(midi)

  const osc1 = ctx.createOscillator()
  const osc2 = ctx.createOscillator()
  const filter = ctx.createBiquadFilter()
  const env = ctx.createGain()

  osc1.type = 'triangle'
  osc1.frequency.setValueAtTime(freq, now)

  osc2.type = 'sine'
  osc2.frequency.setValueAtTime(freq * 2, now)

  const overtoneGain = ctx.createGain()
  overtoneGain.gain.setValueAtTime(0.18, now)
  overtoneGain.gain.exponentialRampToValueAtTime(0.01, now + Math.min(duration, 0.55))

  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(Math.min(freq * 6, 4200), now)
  filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.8, 520), now + duration)

  env.gain.setValueAtTime(0.0001, now)
  env.gain.linearRampToValueAtTime(gain, now + 0.012)
  env.gain.exponentialRampToValueAtTime(gain * 0.42, now + 0.22)
  env.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  osc1.connect(filter)
  osc2.connect(overtoneGain)
  overtoneGain.connect(filter)
  filter.connect(env)
  env.connect(ctx.destination)

  osc1.start(now)
  osc2.start(now)
  osc1.stop(now + duration + 0.04)
  osc2.stop(now + duration + 0.04)
}

/**
 * Play a piano chord smoothly (with slight natural arpeggio spread).
 */
export function playPianoChord(midiNotes, { duration = 1.9, arpeggioStep = 0.032 } = {}) {
  if (!Array.isArray(midiNotes) || midiNotes.length === 0) return
  const perNoteGain = Math.min(0.2, 0.56 / Math.sqrt(midiNotes.length))
  midiNotes.forEach((midi, idx) => {
    playPianoNote(midi, {
      duration,
      gain: perNoteGain,
      startOffset: idx * arpeggioStep,
    })
  })
}

/**
 * Play a realistic plucked guitar strum from an array of 6 frets (-1 = mute, 0+ = fret).
 * Standard tuning: E2(40), A2(45), D3(50), G3(55), B3(59), E4(64).
 */
export function playGuitarStrum(frets, { direction = 'down', duration = 2.0 } = {}) {
  const ctx = getAudioContext()
  if (!ctx || !Array.isArray(frets)) return

  const openMidi = [40, 45, 50, 55, 59, 64]
  const indices = direction === 'up' ? [5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5]
  let step = 0

  indices.forEach((strIdx) => {
    const fret = frets[strIdx]
    if (fret == null || fret < 0) return
    const now = ctx.currentTime + step * 0.036
    step += 1

    const freq = midiToFreq(openMidi[strIdx] + fret)
    const osc = ctx.createOscillator()
    const oscSub = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const env = ctx.createGain()

    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(freq, now)
    oscSub.type = 'triangle'
    oscSub.frequency.setValueAtTime(freq, now)

    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(Math.min(freq * 7.5, 4800), now)
    filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.4, 320), now + duration * 0.75)

    const peak = 0.11
    env.gain.setValueAtTime(0.0001, now)
    env.gain.linearRampToValueAtTime(peak, now + 0.008)
    env.gain.exponentialRampToValueAtTime(peak * 0.35, now + 0.25)
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration)

    const sawGain = ctx.createGain()
    sawGain.gain.setValueAtTime(0.32, now)
    const triGain = ctx.createGain()
    triGain.gain.setValueAtTime(0.75, now)

    osc.connect(sawGain)
    oscSub.connect(triGain)
    sawGain.connect(filter)
    triGain.connect(filter)
    filter.connect(env)
    env.connect(ctx.destination)

    osc.start(now)
    oscSub.start(now)
    osc.stop(now + duration + 0.05)
    oscSub.stop(now + duration + 0.05)
  })
}

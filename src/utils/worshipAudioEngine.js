// Web Audio API Ambient Worship Pad (12 keys) & Metronome Engine (Zero external assets / works 100% offline)

const NOTE_FREQ_HZ = {
  C: 130.81,
  'C#': 138.59,
  Db: 138.59,
  D: 146.83,
  'D#': 155.56,
  Eb: 155.56,
  E: 164.81,
  F: 174.61,
  'F#': 185.0,
  Gb: 185.0,
  G: 196.0,
  'G#': 207.65,
  Ab: 207.65,
  A: 220.0,
  'A#': 233.08,
  Bb: 233.08,
  B: 246.94,
}

export const PAD_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

export function normalizePadKey(rawKey = '') {
  const cleaned = String(rawKey || '')
    .trim()
    .replace(/m$/i, '')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
  const map = { 'C#': 'Db', 'D#': 'Eb', Gb: 'F#', 'G#': 'Ab', 'A#': 'Bb' }
  const k = map[cleaned] || cleaned
  return PAD_KEYS.includes(k) ? k : 'G'
}

class WorshipAudioEngine {
  constructor() {
    this.ctx = null
    this.padNodes = null
    this.padKey = ''
    this.padVolume = 0.22
  }

  ensureContext() {
    if (typeof window === 'undefined') return null
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return null
    if (!this.ctx) {
      this.ctx = new AudioCtx()
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  startPad(rawKey, volume = this.padVolume) {
    const ctx = this.ensureContext()
    if (!ctx) return false
    const key = normalizePadKey(rawKey)
    this.padVolume = Math.max(0.02, Math.min(0.6, Number(volume) || 0.22))

    if (this.padNodes && this.padKey === key) {
      this.setPadVolume(this.padVolume)
      return true
    }

    this.stopPad(true)

    const root = NOTE_FREQ_HZ[key] || 196.0
    const fifth = root * 1.4983
    const octave = root * 2
    const sub = root * 0.5

    const masterGain = ctx.createGain()
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime)
    masterGain.gain.linearRampToValueAtTime(this.padVolume, ctx.currentTime + 1.4)

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(640, ctx.currentTime)
    filter.Q.setValueAtTime(0.8, ctx.currentTime)

    // Subtle slow LFO on filter for organic warm worship pad movement
    const lfo = ctx.createOscillator()
    const lfoGain = ctx.createGain()
    lfo.frequency.setValueAtTime(0.14, ctx.currentTime)
    lfoGain.gain.setValueAtTime(140, ctx.currentTime)
    lfo.connect(lfoGain)
    lfoGain.connect(filter.frequency)
    lfo.start()

    filter.connect(masterGain)
    masterGain.connect(ctx.destination)

    const voices = [
      { freq: sub, type: 'sine', gain: 0.36, detune: 0 },
      { freq: root, type: 'sawtooth', gain: 0.22, detune: -6 },
      { freq: root, type: 'triangle', gain: 0.26, detune: 6 },
      { freq: fifth, type: 'triangle', gain: 0.22, detune: 4 },
      { freq: octave, type: 'sine', gain: 0.16, detune: -4 },
    ]

    const oscs = voices.map((v) => {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = v.type
      osc.frequency.setValueAtTime(v.freq, ctx.currentTime)
      osc.detune.setValueAtTime(v.detune, ctx.currentTime)
      g.gain.setValueAtTime(v.gain, ctx.currentTime)
      osc.connect(g)
      g.connect(filter)
      osc.start()
      return osc
    })

    this.padKey = key
    this.padNodes = { masterGain, filter, oscs, lfo }
    return true
  }

  setPadVolume(volume) {
    this.padVolume = Math.max(0.02, Math.min(0.6, Number(volume) || 0.22))
    if (this.ctx && this.padNodes?.masterGain) {
      const now = this.ctx.currentTime
      this.padNodes.masterGain.gain.cancelScheduledValues(now)
      this.padNodes.masterGain.gain.setTargetAtTime(this.padVolume, now, 0.15)
    }
  }

  stopPad(quick = false) {
    if (!this.ctx || !this.padNodes) {
      this.padNodes = null
      this.padKey = ''
      return
    }
    const { masterGain, oscs, lfo } = this.padNodes
    const ctx = this.ctx
    const fadeSec = quick ? 0.35 : 0.9
    try {
      const now = ctx.currentTime
      masterGain.gain.cancelScheduledValues(now)
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now)
      masterGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec)
      window.setTimeout(() => {
        try {
          oscs.forEach((o) => o.stop())
          lfo.stop()
          masterGain.disconnect()
        } catch {
          // ignore already stopped
        }
      }, fadeSec * 1000 + 80)
    } catch {
      // ignore
    }
    this.padNodes = null
    this.padKey = ''
  }

  playMetronomeClick(accent = false) {
    const ctx = this.ensureContext()
    if (!ctx) return
    try {
      const now = ctx.currentTime
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(accent ? 1280 : 880, now)
      gain.gain.setValueAtTime(accent ? 0.24 : 0.14, now)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.05)
    } catch {
      // ignore
    }
  }
}

export const worshipAudioEngine = new WorshipAudioEngine()

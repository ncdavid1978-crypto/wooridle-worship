import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Guitar, Mic, MicOff, Volume2, X } from 'lucide-react'

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

const GUITAR_STRINGS_STANDARD = [
  { num: 6, note: 'E2', label: '6현 E', freq: 82.41 },
  { num: 5, note: 'A2', label: '5현 A', freq: 110.0 },
  { num: 4, note: 'D3', label: '4현 D', freq: 146.83 },
  { num: 3, note: 'G3', label: '3현 G', freq: 196.0 },
  { num: 2, note: 'B3', label: '2현 B', freq: 246.94 },
  { num: 1, note: 'E4', label: '1현 E', freq: 329.63 },
]

const GUITAR_STRINGS_HALF_DOWN = [
  { num: 6, note: 'D#2', label: '6현 Eb', freq: 77.78 },
  { num: 5, note: 'G#2', label: '5현 Ab', freq: 103.83 },
  { num: 4, note: 'C#3', label: '4현 Db', freq: 138.59 },
  { num: 3, note: 'F#3', label: '3현 Gb', freq: 185.0 },
  { num: 2, note: 'A#3', label: '2현 Bb', freq: 233.08 },
  { num: 1, note: 'D#4', label: '1현 Eb', freq: 311.13 },
]

// Autocorrelation pitch detector tuned for acoustic/electric guitar (65Hz ~ 1100Hz)
function detectPitchHz(buffer, sampleRate) {
  const size = buffer.length
  let rms = 0
  for (let i = 0; i < size; i += 1) {
    rms += buffer[i] * buffer[i]
  }
  rms = Math.sqrt(rms / size)
  if (rms < 0.012) return -1 // silence / room noise gate

  // Trim quiet leading/trailing edges
  let r1 = 0
  let r2 = size - 1
  const threshold = 0.2
  for (let i = 0; i < size / 2; i += 1) {
    if (Math.abs(buffer[i]) < threshold) {
      r1 = i
      break
    }
  }
  for (let i = 1; i < size / 2; i += 1) {
    if (Math.abs(buffer[size - i]) < threshold) {
      r2 = size - i
      break
    }
  }

  const trimmed = buffer.slice(r1, r2)
  const len = trimmed.length
  if (len < 128) return -1

  const c = new Float32Array(len)
  for (let lag = 0; lag < len; lag += 1) {
    let sum = 0
    for (let i = 0; i < len - lag; i += 1) {
      sum += trimmed[i] * trimmed[i + lag]
    }
    c[lag] = sum
  }

  let d = 0
  while (d + 1 < len && c[d] > c[d + 1]) d += 1

  let maxVal = -1
  let maxPos = -1
  const minLag = Math.max(d, Math.floor(sampleRate / 1100))
  const maxLag = Math.min(len - 2, Math.ceil(sampleRate / 65))
  for (let i = minLag; i <= maxLag; i += 1) {
    if (c[i] > maxVal) {
      maxVal = c[i]
      maxPos = i
    }
  }
  if (maxPos <= 0 || c[0] <= 0 || maxVal / c[0] < 0.35) return -1

  // Parabolic interpolation for sub-sample accuracy
  const x1 = c[maxPos - 1]
  const x2 = c[maxPos]
  const x3 = c[maxPos + 1]
  const a = (x1 + x3 - 2 * x2) / 2
  const b = (x3 - x1) / 2
  const refinedPos = a ? maxPos - b / (2 * a) : maxPos
  const freq = sampleRate / refinedPos
  return freq >= 65 && freq <= 1100 ? freq : -1
}

function freqToNoteInfo(freq, targetFreq = null) {
  const midiFloat = 69 + 12 * Math.log2(freq / 440)
  const midiNearest = Math.round(midiFloat)
  const noteName = NOTE_NAMES[((midiNearest % 12) + 12) % 12]
  const octave = Math.floor(midiNearest / 12) - 1

  const cents = targetFreq
    ? Math.round(1200 * Math.log2(freq / targetFreq))
    : Math.round((midiFloat - midiNearest) * 100)

  return {
    note: `${noteName}${octave}`,
    noteName,
    octave,
    freq,
    cents: Math.max(-50, Math.min(50, cents)),
  }
}

export default function GuitarTunerBar({ isOpen, onClose }) {
  const [tuningMode, setTuningMode] = useState('standard') // 'standard' | 'half-down'
  const [selectedString, setSelectedString] = useState(null) // null = auto chromatic, or string object
  const [listening, setListening] = useState(false)
  const [micError, setMicError] = useState('')
  const [reading, setReading] = useState(null) // { note, freq, cents }
  const [playingToneNum, setPlayingToneNum] = useState(null)

  const audioCtxRef = useRef(null)
  const streamRef = useRef(null)
  const rafRef = useRef(0)
  const smoothCentsRef = useRef(0)
  const selectedStringRef = useRef(null)

  useEffect(() => {
    selectedStringRef.current = selectedString
  }, [selectedString])

  const strings = tuningMode === 'half-down' ? GUITAR_STRINGS_HALF_DOWN : GUITAR_STRINGS_STANDARD

  const stopMic = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    setListening(false)
    setReading(null)
  }, [])

  const ensureAudioCtx = useCallback(() => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return null
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx()
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {})
    }
    return audioCtxRef.current
  }, [])

  const startMic = useCallback(async () => {
    setMicError('')
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicError('이 브라우저에서는 마이크 튜너를 지원하지 않습니다. 아래 줄 기준음으로 튜닝해 보세요.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      })
      const ctx = ensureAudioCtx()
      if (!ctx) {
        stream.getTracks().forEach((t) => t.stop())
        setMicError('오디오 엔진을 시작할 수 없습니다.')
        return
      }

      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 4096
      source.connect(analyser)

      streamRef.current = stream
      setListening(true)
      const buf = new Float32Array(analyser.fftSize)
      let lastUpdate = 0

      const loop = (ts) => {
        if (!streamRef.current) return
        if (ts - lastUpdate > 65) {
          lastUpdate = ts
          analyser.getFloatTimeDomainData(buf)
          const hz = detectPitchHz(buf, ctx.sampleRate)
          if (hz > 0) {
            const target = selectedStringRef.current
            const info = freqToNoteInfo(hz, target ? target.freq : null)
            smoothCentsRef.current = smoothCentsRef.current * 0.55 + info.cents * 0.45
            setReading({
              ...info,
              cents: Math.round(smoothCentsRef.current),
            })
          }
        }
        rafRef.current = window.requestAnimationFrame(loop)
      }
      rafRef.current = window.requestAnimationFrame(loop)
    } catch {
      setMicError('마이크 권한이 거부되었거나 마이크를 찾을 수 없습니다. 브라우저 마이크 허용을 확인해 주세요.')
      stopMic()
    }
  }, [ensureAudioCtx, stopMic])

  // Play warm guitar reference tone for ear tuning
  const playStringTone = useCallback(
    (strObj) => {
      const ctx = ensureAudioCtx()
      if (!ctx) return
      try {
        const now = ctx.currentTime
        const osc1 = ctx.createOscillator()
        const osc2 = ctx.createOscillator()
        const filter = ctx.createBiquadFilter()
        const gain = ctx.createGain()

        osc1.type = 'triangle'
        osc1.frequency.setValueAtTime(strObj.freq, now)
        osc2.type = 'sine'
        osc2.frequency.setValueAtTime(strObj.freq * 2, now)

        filter.type = 'lowpass'
        filter.frequency.setValueAtTime(1600, now)
        filter.frequency.exponentialRampToValueAtTime(520, now + 2.2)

        gain.gain.setValueAtTime(0.001, now)
        gain.gain.linearRampToValueAtTime(0.32, now + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 2.4)

        osc1.connect(filter)
        osc2.connect(filter)
        filter.connect(gain)
        gain.connect(ctx.destination)

        osc1.start(now)
        osc2.start(now)
        osc1.stop(now + 2.45)
        osc2.stop(now + 2.45)

        setPlayingToneNum(strObj.num)
        window.setTimeout(() => {
          setPlayingToneNum((prev) => (prev === strObj.num ? null : prev))
        }, 1800)
      } catch {
        // ignore audio error
      }
    },
    [ensureAudioCtx]
  )

  // Clean up mic whenever closed or unmounted
  useEffect(() => {
    if (!isOpen) stopMic()
  }, [isOpen, stopMic])

  useEffect(() => {
    return () => {
      stopMic()
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {})
      }
    }
  }, [stopMic])

  if (!isOpen) return null

  const cents = reading?.cents ?? 0
  const inTune = Boolean(reading && Math.abs(cents) <= 5)
  const isFlat = Boolean(reading && cents < -5)
  const isSharp = Boolean(reading && cents > 5)
  const needlePercent = reading ? Math.max(4, Math.min(96, 50 + cents)) : 50

  return (
    <div id="guitar-tuner-bar" className="guitar-tuner-bar no-print" role="region" aria-label="기타 튜너">
      <div className="tuner-top-row">
        <div className="tuner-title-group">
          <span className="tuner-title">
            <Guitar size={15} /> 기타 튜너
          </span>
          <div className="tuner-mode-pills">
            <button
              type="button"
              className={`tuner-pill ${tuningMode === 'standard' ? 'active' : ''}`}
              onClick={() => {
                setTuningMode('standard')
                setSelectedString(null)
              }}
            >
              표준 (EADGBE)
            </button>
            <button
              type="button"
              className={`tuner-pill ${tuningMode === 'half-down' ? 'active' : ''}`}
              onClick={() => {
                setTuningMode('half-down')
                setSelectedString(null)
              }}
            >
              반음 내림 (Eb)
            </button>
          </div>
        </div>

        <div className="tuner-right-controls">
          <button
            id="btn-tuner-mic"
            type="button"
            className={`tuner-mic-btn ${listening ? 'is-on' : ''}`}
            onClick={() => (listening ? stopMic() : startMic())}
          >
            {listening ? <MicOff size={14} /> : <Mic size={14} />}
            <span>{listening ? '마이크 끄기' : '마이크 튜너 시작'}</span>
          </button>
          {onClose && (
            <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="기타 튜너 닫기">
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {micError && (
        <div className="tuner-error" role="alert">
          {micError}
        </div>
      )}

      {/* Live Pitch Meter */}
      <div className="tuner-meter-box">
        <div className={`tuner-note-display ${inTune ? 'in-tune' : isFlat || isSharp ? 'off-tune' : ''}`}>
          <strong className="tuner-note-name">
            {reading ? reading.note : selectedString ? selectedString.note : '--'}
          </strong>
          <span className="tuner-status-text">
            {!listening
              ? '마이크를 켜고 줄을 튕기거나, 아래 줄을 눌러 기준음을 들으세요'
              : !reading
                ? '기타 줄을 튕겨주세요...'
                : inTune
                  ? `정확합니다 ✓ (${reading.freq.toFixed(1)}Hz)`
                  : isFlat
                    ? `낮음 ♭ · 감으세요 (${cents}¢ · ${reading.freq.toFixed(1)}Hz)`
                    : `높음 ♯ · 푸세요 (+${cents}¢ · ${reading.freq.toFixed(1)}Hz)`}
          </span>
        </div>

        <div className="tuner-gauge" aria-hidden="true">
          <span className="tuner-gauge-label">♭</span>
          <div className="tuner-gauge-track">
            <div className="tuner-gauge-center" />
            <div
              className={`tuner-gauge-needle ${inTune ? 'in-tune' : reading ? 'active' : ''}`}
              style={{ left: `${needlePercent}%` }}
            />
          </div>
          <span className="tuner-gauge-label">♯</span>
        </div>
      </div>

      {/* 6 Guitar Strings (Target lock + Reference tone playback) */}
      <div className="tuner-strings-row" role="group" aria-label="기타 6현 기준음">
        <button
          type="button"
          className={`tuner-string-btn is-auto ${!selectedString ? 'active' : ''}`}
          onClick={() => setSelectedString(null)}
          title="자동 음정 감지 (크로매틱)"
        >
          <strong>자동</strong>
          <span>크로매틱</span>
        </button>
        {strings.map((s) => {
          const isSelected = selectedString?.num === s.num
          const isSounding = playingToneNum === s.num
          return (
            <button
              key={s.num}
              type="button"
              className={`tuner-string-btn ${isSelected ? 'active' : ''} ${isSounding ? 'sounding' : ''}`}
              onClick={() => {
                setSelectedString(s)
                playStringTone(s)
              }}
              title={`${s.label} (${s.freq}Hz) 기준음 듣기 & 목표 줄 고정`}
            >
              <strong>{s.label}</strong>
              <span>
                <Volume2 size={10} /> {Math.round(s.freq)}Hz
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

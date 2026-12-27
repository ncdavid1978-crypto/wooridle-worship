import React, { useMemo, useState } from 'react'
import { Volume2 } from 'lucide-react'
import { playPianoChord, playPianoNote } from '../utils/synthAudio'

const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const KOREAN_SOLFEGE = ['도', '도#', '레', '미b', '미', '파', '파#', '솔', '라b', '라', '시b', '시']

const CHORD_QUALITIES = [
  { id: 'major', label: 'Major', suffix: '', intervals: [0, 4, 7] },
  { id: 'minor', label: 'm', suffix: 'm', intervals: [0, 3, 7] },
  { id: '7', label: '7', suffix: '7', intervals: [0, 4, 7, 10] },
  { id: 'maj7', label: 'maj7', suffix: 'maj7', intervals: [0, 4, 7, 11] },
  { id: 'm7', label: 'm7', suffix: 'm7', intervals: [0, 3, 7, 10] },
  { id: 'sus4', label: 'sus4', suffix: 'sus4', intervals: [0, 5, 7] },
  { id: 'add9', label: 'add9', suffix: 'add9', intervals: [0, 4, 7, 14] },
  { id: 'dim', label: 'dim', suffix: 'dim', intervals: [0, 3, 6] },
  { id: '6', label: '6', suffix: '6', intervals: [0, 4, 7, 9] },
]

// Two full octaves: C3 (48) to C5 (72)
const WHITE_KEYS = [
  { midi: 48, note: 'C3', pc: 0, idx: 0 },
  { midi: 50, note: 'D3', pc: 2, idx: 1 },
  { midi: 52, note: 'E3', pc: 4, idx: 2 },
  { midi: 53, note: 'F3', pc: 5, idx: 3 },
  { midi: 55, note: 'G3', pc: 7, idx: 4 },
  { midi: 57, note: 'A3', pc: 9, idx: 5 },
  { midi: 59, note: 'B3', pc: 11, idx: 6 },
  { midi: 60, note: 'C4', pc: 0, idx: 7 },
  { midi: 62, note: 'D4', pc: 2, idx: 8 },
  { midi: 64, note: 'E4', pc: 4, idx: 9 },
  { midi: 65, note: 'F4', pc: 5, idx: 10 },
  { midi: 67, note: 'G4', pc: 7, idx: 11 },
  { midi: 69, note: 'A4', pc: 9, idx: 12 },
  { midi: 71, note: 'B4', pc: 11, idx: 13 },
  { midi: 72, note: 'C5', pc: 0, idx: 14 },
]

// Black keys positioned relative to white key index (left% = (afterWhiteIdx + 1) / 15 * 100)
const BLACK_KEYS = [
  { midi: 49, note: 'C#3', pc: 1, afterIdx: 0 },
  { midi: 51, note: 'Eb3', pc: 3, afterIdx: 1 },
  { midi: 54, note: 'F#3', pc: 6, afterIdx: 3 },
  { midi: 56, note: 'Ab3', pc: 8, afterIdx: 4 },
  { midi: 58, note: 'Bb3', pc: 10, afterIdx: 5 },
  { midi: 61, note: 'C#4', pc: 1, afterIdx: 7 },
  { midi: 63, note: 'Eb4', pc: 3, afterIdx: 8 },
  { midi: 66, note: 'F#4', pc: 6, afterIdx: 10 },
  { midi: 68, note: 'Ab4', pc: 8, afterIdx: 11 },
  { midi: 70, note: 'Bb4', pc: 10, afterIdx: 12 },
]

export default function PianoKeyboardPanel() {
  const [rootPc, setRootPc] = useState(7) // Default: G (popular worship key)
  const [qualityId, setQualityId] = useState('major')
  const [pressedMidi, setPressedMidi] = useState(null)
  const [lastPlayedLabel, setLastPlayedLabel] = useState('')

  const activeQuality = useMemo(
    () => CHORD_QUALITIES.find((q) => q.id === qualityId) || CHORD_QUALITIES[0],
    [qualityId]
  )

  const chordMidiNotes = useMemo(() => {
    // Anchor chord cleanly inside C3..C5 range (root starts around C3..B3 or C4)
    const baseMidi = 48 + rootPc
    return activeQuality.intervals
      .map((interval) => baseMidi + interval)
      .filter((m) => m <= 72)
  }, [rootPc, activeQuality])

  const chordPcSet = useMemo(
    () => new Set(activeQuality.intervals.map((i) => (rootPc + i) % 12)),
    [rootPc, activeQuality]
  )

  const chordMidiSet = useMemo(() => new Set(chordMidiNotes), [chordMidiNotes])

  const chordName = `${NOTE_NAMES[rootPc]}${activeQuality.suffix}`
  const chordToneNames = activeQuality.intervals.map((i) => NOTE_NAMES[(rootPc + i) % 12])
  const chordKoreanNames = activeQuality.intervals.map((i) => KOREAN_SOLFEGE[(rootPc + i) % 12])

  const triggerChord = (nextRootPc = rootPc, nextQualityId = qualityId) => {
    const q = CHORD_QUALITIES.find((item) => item.id === nextQualityId) || CHORD_QUALITIES[0]
    const baseMidi = 48 + nextRootPc
    const notes = q.intervals.map((interval) => baseMidi + interval).filter((m) => m <= 72)
    playPianoChord(notes)
    setLastPlayedLabel(`${NOTE_NAMES[nextRootPc]}${q.suffix}`)
  }

  const handleKeyPress = (midi, label) => {
    playPianoNote(midi)
    setPressedMidi(midi)
    setLastPlayedLabel(label)
    window.setTimeout(() => {
      setPressedMidi((prev) => (prev === midi ? null : prev))
    }, 240)
  }

  return (
    <div className="piano-tool-panel">
      {/* Selected Chord Summary + Audio Trigger */}
      <div className="piano-chord-banner">
        <div className="piano-chord-info">
          <div className="piano-chord-name-row">
            <strong className="piano-chord-title">{chordName}</strong>
            <span className="piano-chord-notes">{chordToneNames.join(' · ')}</span>
          </div>
          <span className="piano-chord-korean">
            계이름: {chordKoreanNames.join(' · ')}
            {lastPlayedLabel ? `  |  최근 연주: ${lastPlayedLabel}` : ''}
          </span>
        </div>

        <button
          id="btn-piano-play-chord"
          type="button"
          className="piano-play-btn"
          onClick={() => triggerChord()}
        >
          <Volume2 size={16} />
          <span>코드 소리 듣기</span>
        </button>
      </div>

      {/* Root Note Selector */}
      <div className="tool-selector-group">
        <span className="tool-selector-label">근음</span>
        <div className="tool-chip-row">
          {NOTE_NAMES.map((note, idx) => (
            <button
              key={note}
              type="button"
              className={`tool-chip ${rootPc === idx ? 'is-active' : ''}`}
              onClick={() => {
                setRootPc(idx)
                triggerChord(idx, qualityId)
              }}
            >
              {note}
            </button>
          ))}
        </div>
      </div>

      {/* Quality Selector */}
      <div className="tool-selector-group">
        <span className="tool-selector-label">종류</span>
        <div className="tool-chip-row">
          {CHORD_QUALITIES.map((q) => (
            <button
              key={q.id}
              type="button"
              className={`tool-chip ${qualityId === q.id ? 'is-active' : ''}`}
              onClick={() => {
                setQualityId(q.id)
                triggerChord(rootPc, q.id)
              }}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      {/* Playable 2-Octave Piano Keyboard (C3 - C5) */}
      <div className="piano-scroll-wrap" aria-label="2옥타브 피아노 건반 (C3~C5)">
        <div className="piano-keyboard">
          <div className="piano-white-layer">
            {WHITE_KEYS.map((k) => {
              const isChordKey = chordMidiSet.has(k.midi)
              const isRoot = isChordKey && k.pc === rootPc
              const isPressed = pressedMidi === k.midi
              return (
                <button
                  key={k.midi}
                  type="button"
                  className={`piano-white-key ${isChordKey ? 'is-chord' : ''} ${
                    isRoot ? 'is-root' : ''
                  } ${isPressed ? 'is-pressed' : ''}`}
                  onPointerDown={() => handleKeyPress(k.midi, k.note)}
                  aria-label={`피아노 건반 ${k.note}`}
                >
                  {isChordKey && <span className="piano-dot" aria-hidden="true" />}
                  <span className="piano-key-label">{k.note.replace(/\d/, '')}</span>
                </button>
              )
            })}
          </div>

          <div className="piano-black-layer">
            {BLACK_KEYS.map((k) => {
              const isChordKey = chordMidiSet.has(k.midi)
              const isRoot = isChordKey && k.pc === rootPc
              const isPressed = pressedMidi === k.midi
              const leftPct = ((k.afterIdx + 1) / WHITE_KEYS.length) * 100
              return (
                <button
                  key={k.midi}
                  type="button"
                  style={{ left: `${leftPct}%` }}
                  className={`piano-black-key ${isChordKey ? 'is-chord' : ''} ${
                    isRoot ? 'is-root' : ''
                  } ${isPressed ? 'is-pressed' : ''}`}
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    handleKeyPress(k.midi, k.note)
                  }}
                  aria-label={`피아노 건반 ${k.note}`}
                >
                  {isChordKey && <span className="piano-dot is-on-black" aria-hidden="true" />}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <p className="tool-helper-hint">
        건반을 직접 눌러 단음을 확인하거나, 위 코드 버튼을 눌러 구성음 위치와 소리를 바로 들어보세요. (진한 초록색 점이 근음입니다)
      </p>
    </div>
  )
}

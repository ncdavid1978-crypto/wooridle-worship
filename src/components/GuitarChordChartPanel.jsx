import React, { useMemo, useState } from 'react'
import { Search, Volume2 } from 'lucide-react'
import { GUITAR_CHORDS, GUITAR_ROOTS, GUITAR_TYPE_FILTERS } from '../data/guitarChords'
import { playGuitarStrum } from '../utils/synthAudio'

const STRING_LABELS = ['E', 'A', 'D', 'G', 'B', 'e']

export function ChordDiagram({ chord, size = 'md' }) {
  const isLarge = size === 'lg'
  const width = isLarge ? 186 : 118
  const height = isLarge ? 204 : 136
  const padLeft = isLarge ? 30 : 20
  const padRight = isLarge ? 20 : 12
  const padTop = isLarge ? 34 : 24
  const padBottom = isLarge ? 26 : 18
  const numFrets = 5
  const gridW = width - padLeft - padRight
  const gridH = height - padTop - padBottom
  const colStep = gridW / 5
  const rowStep = gridH / numFrets
  const baseFret = chord.baseFret || 1
  const isNut = baseFret === 1

  const xFor = (strIdx) => padLeft + strIdx * colStep
  const yForFret = (relFret) => padTop + (relFret - 0.5) * rowStep

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`guitar-chord-svg ${isLarge ? 'is-large' : ''}`}
      role="img"
      aria-label={`${chord.name} 기타 코드 다이어그램`}
    >
      {/* Nut or starting fret indicator */}
      {isNut ? (
        <rect
          x={padLeft - 1}
          y={padTop - (isLarge ? 5 : 3.5)}
          width={gridW + 2}
          height={isLarge ? 5 : 3.5}
          rx={1.5}
          className="chord-nut"
        />
      ) : (
        <text
          x={padLeft - (isLarge ? 10 : 7)}
          y={yForFret(1) + 4}
          textAnchor="end"
          fontSize={isLarge ? 12 : 9.5}
          fontWeight="800"
          className="chord-fret-num"
        >
          {baseFret}fr
        </text>
      )}

      {/* Horizontal fret lines */}
      {Array.from({ length: numFrets + 1 }).map((_, idx) => (
        <line
          key={`f-${idx}`}
          x1={padLeft}
          y1={padTop + idx * rowStep}
          x2={padLeft + gridW}
          y2={padTop + idx * rowStep}
          className="chord-grid-line"
        />
      ))}

      {/* Vertical string lines */}
      {STRING_LABELS.map((_, idx) => (
        <line
          key={`s-${idx}`}
          x1={xFor(idx)}
          y1={padTop}
          x2={xFor(idx)}
          y2={padTop + gridH}
          strokeWidth={idx === 0 ? 1.5 : 1}
          className="chord-grid-line"
        />
      ))}

      {/* Barre bars */}
      {Array.isArray(chord.barres) &&
        chord.barres.map((barre, bIdx) => {
          const relFret = barre.fret - baseFret + 1
          if (relFret < 1 || relFret > numFrets) return null
          const x1 = xFor(barre.from)
          const x2 = xFor(barre.to)
          const y = yForFret(relFret)
          const h = isLarge ? 17 : 11.5
          return (
            <rect
              key={`b-${bIdx}`}
              x={x1 - h / 2}
              y={y - h / 2}
              width={x2 - x1 + h}
              height={h}
              rx={h / 2}
              className="chord-barre"
            />
          )
        })}

      {/* Open (O) / Mute (X) indicators above nut */}
      {chord.frets.map((fret, idx) => {
        const cx = xFor(idx)
        const cy = padTop - (isLarge ? 16 : 11.5)
        if (fret < 0) {
          return (
            <text
              key={`m-${idx}`}
              x={cx}
              y={cy + 3.5}
              textAnchor="middle"
              fontSize={isLarge ? 13 : 9.5}
              fontWeight="800"
              className="chord-mute"
            >
              ×
            </text>
          )
        }
        if (fret === 0) {
          return (
            <circle
              key={`o-${idx}`}
              cx={cx}
              cy={cy}
              r={isLarge ? 5.2 : 3.6}
              fill="none"
              strokeWidth={isLarge ? 2 : 1.5}
              className="chord-open"
            />
          )
        }
        return null
      })}

      {/* Finger dots */}
      {chord.frets.map((fret, idx) => {
        if (fret <= 0) return null
        const relFret = fret - baseFret + 1
        if (relFret < 1 || relFret > numFrets) return null
        const cx = xFor(idx)
        const cy = yForFret(relFret)
        const r = isLarge ? 9.5 : 6.2
        const finger = chord.fingers?.[idx] || 0
        return (
          <g key={`d-${idx}`}>
            <circle cx={cx} cy={cy} r={r} className="chord-dot" />
            {finger > 0 && (
              <text
                x={cx}
                y={cy + (isLarge ? 3.8 : 2.7)}
                textAnchor="middle"
                fontSize={isLarge ? 10.5 : 7.5}
                fontWeight="800"
                className="chord-finger-text"
              >
                {finger}
              </text>
            )}
          </g>
        )
      })}

      {/* String names */}
      {STRING_LABELS.map((label, idx) => (
        <text
          key={`lbl-${label}-${idx}`}
          x={xFor(idx)}
          y={height - (isLarge ? 8 : 5)}
          textAnchor="middle"
          fontSize={isLarge ? 11 : 8.5}
          fontWeight="700"
          className="chord-str-label"
        >
          {label}
        </text>
      ))}
    </svg>
  )
}

export default function GuitarChordChartPanel() {
  const [selectedRoot, setSelectedRoot] = useState('G')
  const [selectedType, setSelectedType] = useState('all')
  const [query, setQuery] = useState('')
  const [activeChordName, setActiveChordName] = useState('G')

  const filteredChords = useMemo(() => {
    const q = query.trim().toLowerCase()
    return GUITAR_CHORDS.filter((chord) => {
      if (q) {
        const hay = [chord.name, ...(chord.aliases || []), chord.note || '']
          .join(' ')
          .toLowerCase()
        return hay.includes(q)
      }
      if (selectedRoot !== 'ALL' && chord.root !== selectedRoot) return false
      if (selectedType !== 'all' && chord.type !== selectedType) return false
      return true
    })
  }, [selectedRoot, selectedType, query])

  const activeChord = useMemo(() => {
    return (
      filteredChords.find((c) => c.name === activeChordName) ||
      GUITAR_CHORDS.find((c) => c.name === activeChordName) ||
      filteredChords[0] ||
      GUITAR_CHORDS[0]
    )
  }, [filteredChords, activeChordName])

  const handleSelectChord = (chord) => {
    setActiveChordName(chord.name)
    playGuitarStrum(chord.frets)
  }

  return (
    <div className="guitar-chord-panel">
      {/* Spotlight Active Chord */}
      <div className="guitar-spotlight-card">
        <div className="guitar-spotlight-diagram">
          <ChordDiagram chord={activeChord} size="lg" />
        </div>
        <div className="guitar-spotlight-info">
          <div className="guitar-spotlight-head">
            <strong className="guitar-spotlight-name">{activeChord.name}</strong>
            {activeChord.aliases?.length > 0 && (
              <span className="guitar-alias-badge">(= {activeChord.aliases.join(', ')})</span>
            )}
          </div>
          <p className="guitar-fret-summary">
            프렛: {activeChord.frets.map((f) => (f < 0 ? 'X' : f)).join(' - ')}
          </p>
          {activeChord.note && <span className="guitar-tip-pill">{activeChord.note}</span>}
          <div className="guitar-strum-actions">
            <button
              id="btn-guitar-strum"
              type="button"
              className="piano-play-btn"
              onClick={() => playGuitarStrum(activeChord.frets, { direction: 'down' })}
            >
              <Volume2 size={16} />
              <span>스트럼 듣기</span>
            </button>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="guitar-search-row">
        <Search size={14} />
        <input
          id="input-guitar-chord-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="모르는 코드 검색 (예: D/F#, G/B, Bm7, Csus4, F#m)..."
        />
      </div>

      {/* Root filter */}
      {!query.trim() && (
        <>
          <div className="tool-selector-group">
            <span className="tool-selector-label">근음</span>
            <div className="tool-chip-row">
              <button
                type="button"
                className={`tool-chip ${selectedRoot === 'ALL' ? 'is-active' : ''}`}
                onClick={() => setSelectedRoot('ALL')}
              >
                전체
              </button>
              {GUITAR_ROOTS.map((root) => (
                <button
                  key={root}
                  type="button"
                  className={`tool-chip ${selectedRoot === root ? 'is-active' : ''}`}
                  onClick={() => setSelectedRoot(root)}
                >
                  {root}
                </button>
              ))}
            </div>
          </div>

          <div className="tool-selector-group">
            <span className="tool-selector-label">종류</span>
            <div className="tool-chip-row">
              {GUITAR_TYPE_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`tool-chip ${selectedType === f.id ? 'is-active' : ''}`}
                  onClick={() => setSelectedType(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Chord Cards Grid */}
      {filteredChords.length === 0 ? (
        <div className="guitar-empty-state">
          검색 결과가 없습니다. 다른 코드명(예: `G`, `Bm7`, `D/F#`)을 입력해 보세요.
        </div>
      ) : (
        <div className="guitar-chord-grid">
          {filteredChords.map((chord) => (
            <button
              key={chord.name}
              type="button"
              className={`guitar-chord-card ${
                activeChord.name === chord.name ? 'is-active' : ''
              }`}
              onClick={() => handleSelectChord(chord)}
            >
              <strong className="guitar-card-name">{chord.name}</strong>
              <ChordDiagram chord={chord} size="md" />
            </button>
          ))}
        </div>
      )}

      <p className="tool-helper-hint">
        원 안의 숫자는 운지 손가락 번호(1: 검지, 2: 중지, 3: 약지, 4: 새끼)이며, ×는 뮤트(치기 않음), ○는 개방현입니다.
      </p>
    </div>
  )
}

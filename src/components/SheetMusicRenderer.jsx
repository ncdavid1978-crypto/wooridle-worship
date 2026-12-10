import React, { useEffect, useState } from 'react'
import { getFallbackCssFilter, remasterSheetImageUrl } from '../utils/sheetRemaster'
import {
  buildKeyTransposeMap,
  formatKeySignatureInfo,
  getDiatonicStepDiff,
  getKeySignatureStaffGlyphs,
  getSemitoneDiff,
  transposeChord,
} from '../utils/transpose'

function renderStaffSystem(section, sectionIndex, fromKey, toKey, timeSignature, totalSections = 6) {
  const systemStep = totalSections > 6 ? Math.floor(830 / totalSections) : 142
  const startY = (totalSections > 6 ? 182 : 188) + sectionIndex * systemStep
  const leftX = 56
  const rightX = 738
  const staffWidth = rightX - leftX
  const lineGap = 8.5
  const halfStepY = lineGap / 2
  const measures = section.measures || []

  const keyGlyphs = getKeySignatureStaffGlyphs(toKey)
  const keySigWidth = keyGlyphs.length > 0 ? keyGlyphs.length * 7.2 + 6 : 0
  const timeSigWidth = sectionIndex === 0 ? 22 : 6
  const headerOffset = 34 + keySigWidth + timeSigWidth
  const measureWidth = (staffWidth - headerOffset) / Math.max(measures.length, 1)
  const pitchShift = getDiatonicStepDiff(fromKey, toKey)

  const [topBeat, bottomBeat] = (timeSignature || '4/4').split('/')

  return (
    <g key={`${section.label}-${sectionIndex}`} className="sheet-system">
      {/* Section Label Pill positioned cleanly above the chord row */}
      <rect
        x={leftX}
        y={startY - 45}
        width={Math.max(66, (section.label?.length || 5) * 7.4 + 18)}
        height={18}
        rx={4}
        fill="#F3F0E8"
        stroke="#D6CFC2"
        strokeWidth="0.9"
      />
      <text
        x={leftX + 9}
        y={startY - 32.5}
        fontSize="10"
        fontWeight="700"
        fill="#57534E"
        fontFamily="Inter, Noto Sans KR, sans-serif"
      >
        {section.label}
      </text>

      {/* 5-Line Musical Staff */}
      {[0, 1, 2, 3, 4].map((lineIdx) => (
        <line
          key={lineIdx}
          x1={leftX}
          y1={startY + lineIdx * lineGap}
          x2={rightX}
          y2={startY + lineIdx * lineGap}
          stroke="#44403C"
          strokeWidth="0.85"
          opacity="0.72"
        />
      ))}

      {/* Left & Right System Barlines */}
      <line x1={leftX} y1={startY} x2={leftX} y2={startY + 4 * lineGap} stroke="#1C1917" strokeWidth="1.4" />
      <line x1={rightX} y1={startY} x2={rightX} y2={startY + 4 * lineGap} stroke="#1C1917" strokeWidth="1.6" />
      {sectionIndex === 5 && (
        <line x1={rightX - 4} y1={startY} x2={rightX - 4} y2={startY + 4 * lineGap} stroke="#1C1917" strokeWidth="0.9" />
      )}

      {/* Treble Clef Glyph */}
      <text
        x={leftX + 6}
        y={startY + 32}
        fontSize="41"
        fill="#1C1917"
        fontFamily="Georgia, Times New Roman, serif"
        opacity="0.88"
      >
        𝄞
      </text>

      {/* Key Signature Accidentals (♯ / ♭) synced with song.key */}
      {keyGlyphs.map((glyph) => {
        const gx = leftX + 31 + glyph.index * 7.2
        const gy = startY + 4 * lineGap - glyph.step * halfStepY + 4.5
        return (
          <text
            key={`${glyph.symbol}-${glyph.index}`}
            x={gx}
            y={gy}
            fontSize="14.5"
            fontWeight="700"
            fill="#1C1917"
            fontFamily="Georgia, Times New Roman, serif"
          >
            {glyph.symbol}
          </text>
        )
      })}

      {/* Time Signature on first system */}
      {sectionIndex === 0 && (
        <g fontFamily="IBM Plex Mono, Georgia, serif" fontWeight="700" fontSize="15" fill="#1C1917">
          <text x={leftX + 33 + keySigWidth} y={startY + 14}>{topBeat || '4'}</text>
          <text x={leftX + 33 + keySigWidth} y={startY + 31}>{bottomBeat || '4'}</text>
        </g>
      )}

      {/* Measures, Chords, Notes & Korean Lyrics */}
      {measures.map((measure, mIdx) => {
        const mStartX = leftX + headerOffset + mIdx * measureWidth
        const mEndX = mStartX + measureWidth
        const transposed = (measure.chord || '')
          .split('→')
          .map((c) => transposeChord(c.trim(), fromKey, toKey))
          .join(' → ')
        const notes = measure.notes || [2, 4, 5, 4]
        const noteStep = (measureWidth - 24) / Math.max(notes.length, 1)

        return (
          <g key={mIdx}>
            {/* Measure Barline */}
            {mIdx > 0 && (
              <line
                x1={mStartX}
                y1={startY}
                x2={mStartX}
                y2={startY + 4 * lineGap}
                stroke="#292524"
                strokeWidth="0.95"
              />
            )}

            {/* Chord Symbol above staff */}
            <text
              x={mStartX + 8}
              y={startY - 12}
              fontSize="14.5"
              fontWeight="700"
              fill="#B45309"
              fontFamily="IBM Plex Mono, Inter, sans-serif"
            >
              {transposed}
            </text>

            {/* Melody Notes transposed with key */}
            {notes.map((rawPitch, nIdx) => {
              let pitch = rawPitch + pitchShift
              while (pitch > 10) pitch -= 7
              while (pitch < -2) pitch += 7
              const cx = mStartX + 18 + nIdx * noteStep
              const cy = startY + 4 * lineGap - pitch * 3.4
              const stemUp = pitch < 5
              return (
                <g key={nIdx}>
                  {/* Ledger line if below staff */}
                  {pitch <= 0 && (
                    <line
                      x1={cx - 7.5}
                      y1={startY + 4 * lineGap + 4}
                      x2={cx + 7.5}
                      y2={startY + 4 * lineGap + 4}
                      stroke="#1C1917"
                      strokeWidth="0.85"
                    />
                  )}
                  {/* Ledger line if above staff */}
                  {pitch >= 10 && (
                    <line
                      x1={cx - 7.5}
                      y1={startY - 4}
                      x2={cx + 7.5}
                      y2={startY - 4}
                      stroke="#1C1917"
                      strokeWidth="0.85"
                    />
                  )}
                  <ellipse
                    cx={cx}
                    cy={cy}
                    rx="4.6"
                    ry="3.3"
                    transform={`rotate(-18 ${cx} ${cy})`}
                    fill={nIdx === notes.length - 1 && mIdx === measures.length - 1 ? '#FFFFFF' : '#1C1917'}
                    stroke="#1C1917"
                    strokeWidth="1.25"
                  />
                  <line
                    x1={stemUp ? cx + 4.1 : cx - 4.1}
                    y1={cy}
                    x2={stemUp ? cx + 4.1 : cx - 4.1}
                    y2={stemUp ? cy - 22 : cy + 22}
                    stroke="#1C1917"
                    strokeWidth="1.05"
                  />
                </g>
              )
            })}

            {/* Korean Lyrics below staff */}
            <text
              x={mStartX + (mEndX - mStartX) / 2}
              y={startY + 62}
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="500"
              fill="#1C1917"
              fontFamily="Noto Sans KR, sans-serif"
              letterSpacing="0.06em"
            >
              {measure.lyrics}
            </text>
          </g>
        )
      })}
    </g>
  )
}

function ChordChartBody({ song }) {
  const lines = (song.chordChartText || '').split('\n')
  const fromKey = song.originalKey || song.key || 'C'
  const toKey = song.key || fromKey

  const transposeLine = (line) => {
    return line.replace(/\[([^\]]+)\]/g, (_, chord) => `[${transposeChord(chord, fromKey, toKey)}]`)
  }

  return (
    <div className="a4-chordchart-body">
      {lines.map((rawLine, idx) => {
        const trimmed = rawLine.trim()
        if (!trimmed) return <div key={idx} className="chordchart-spacer" />
        if (/^(Intro|Verse|Pre-Chorus|Chorus|Bridge|Outro|Tag|Interlude|1절|2절|3절|후렴)/i.test(trimmed)) {
          return (
            <div key={idx} className="chordchart-section-tag">
              {trimmed}
            </div>
          )
        }
        const transposed = transposeLine(rawLine)
        const parts = transposed.split(/(\[[^\]]+\])/g)
        return (
          <div key={idx} className="chordchart-line">
            {parts.map((part, pIdx) => {
              if (part.startsWith('[') && part.endsWith(']')) {
                return (
                  <span key={pIdx} className="chordchart-chord">
                    {part.slice(1, -1)}
                  </span>
                )
              }
              return (
                <span key={pIdx} className="chordchart-lyric">
                  {part}
                </span>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

function RemasteredSheetImage({ song }) {
  const primarySrc = song.imageUrl || song.fallbackImageUrl || ''
  const remaster = song.remaster || { mode: 'original', autoCrop: true, strength: 0 }
  const mode = remaster.mode || 'original'
  const autoCrop = remaster.autoCrop !== false
  const strength = Number(remaster.strength || 0)

  const [activeSrc, setActiveSrc] = useState(primarySrc)
  const [rendered, setRendered] = useState({
    key: '',
    dataUrl: primarySrc,
    fallbackFilter: 'none',
  })

  useEffect(() => {
    setActiveSrc(primarySrc)
  }, [primarySrc, song.id])

  const targetKey = `${activeSrc}::${mode}::${autoCrop ? '1' : '0'}::${strength}`

  useEffect(() => {
    if (!activeSrc || mode === 'original') return
    let cancelled = false
    remasterSheetImageUrl(activeSrc, { mode, autoCrop, strength })
      .then((res) => {
        if (cancelled) return
        setRendered({
          key: targetKey,
          dataUrl: res.dataUrl || activeSrc,
          fallbackFilter: res.usedCssFallback ? res.fallbackFilter : 'none',
        })
      })
      .catch(() => {
        if (cancelled) return
        setRendered({
          key: targetKey,
          dataUrl: activeSrc,
          fallbackFilter: getFallbackCssFilter({ mode, strength }),
        })
      })
    return () => {
      cancelled = true
    }
  }, [activeSrc, mode, autoCrop, strength, targetKey])

  if (!activeSrc) {
    return <div className="a4-sheet-empty">악보 이미지가 없습니다.</div>
  }

  const isRemasterReady = mode !== 'original' && rendered.key === targetKey
  const displaySrc = mode === 'original' ? activeSrc : isRemasterReady ? rendered.dataUrl : activeSrc
  const cssFilter =
    mode === 'original'
      ? 'none'
      : isRemasterReady
        ? rendered.fallbackFilter
        : getFallbackCssFilter({ mode, strength })

  return (
    <img
      key={`${song.id}-${mode}`}
      src={displaySrc}
      alt={`${song.title} 악보`}
      className="a4-sheet-img"
      style={cssFilter !== 'none' ? { filter: cssFilter } : undefined}
      draggable={false}
      onError={() => {
        if (song.fallbackImageUrl && activeSrc !== song.fallbackImageUrl) {
          setActiveSrc(song.fallbackImageUrl)
        }
      }}
    />
  )
}

export default function SheetMusicRenderer({
  song,
  songIndex = 0,
  totalSongs = 1,
  contiTitle = '',
  contiDate = '',
  showHeader = true,
}) {
  if (!song) return null

  const keyInfo = formatKeySignatureInfo(song.key || 'G')
  const isTransposed = song.originalKey && song.key && song.originalKey !== song.key

  // Vector Engraved A4 Lead Sheet
  if (song.sheetType === 'vector' && Array.isArray(song.sections)) {
    return (
      <div className="a4-sheet-surface">
        <svg
          viewBox="0 0 794 1123"
          className="a4-vector-svg"
          role="img"
          aria-label={`${song.title} 악보`}
          preserveAspectRatio="xMidYMid meet"
        >
          <rect x="0" y="0" width="794" height="1123" fill="#FFFFFF" />

          {/* Subtle Top Service Meta Bar */}
          {showHeader && (
            <g>
              <text
                x="56"
                y="38"
                fontSize="10.5"
                fontWeight="600"
                fill="#78716C"
                fontFamily="Noto Sans KR, Inter, sans-serif"
              >
                {contiTitle || 'Wooridle Worship'} {contiDate ? `· ${contiDate}` : ''}
              </text>
              <text
                x="738"
                y="38"
                textAnchor="end"
                fontSize="10.5"
                fontWeight="700"
                fill="#0F766E"
                fontFamily="IBM Plex Mono, monospace"
              >
                {String(songIndex + 1).padStart(2, '0')} / {String(totalSongs).padStart(2, '0')}
              </text>
              <line x1="56" y1="48" x2="738" y2="48" stroke="#E7E5E4" strokeWidth="1" />
            </g>
          )}

          {/* Song Title & Subtitle */}
          <text
            x="397"
            y="84"
            textAnchor="middle"
            fontSize="26"
            fontWeight="700"
            fill="#1C1917"
            fontFamily="Noto Serif KR, Georgia, serif"
          >
            {song.title}
          </text>
          {song.subtitle && (
            <text
              x="397"
              y="104"
              textAnchor="middle"
              fontSize="12"
              fill="#78716C"
              fontFamily="Noto Sans KR, Inter, sans-serif"
            >
              {song.subtitle}
            </text>
          )}

          {/* Left Key & Tempo Metadata */}
          <g fontFamily="IBM Plex Mono, Noto Sans KR, sans-serif">
            <rect x="56" y="64" width="118" height="44" rx="6" fill="#FAF8F4" stroke="#E5E1D8" strokeWidth="1" />
            <text x="68" y="83" fontSize="13.5" fontWeight="700" fill="#B45309">
              Key: {song.key}
            </text>
            <text x="68" y="100" fontSize="10" fill="#57534E">
              {keyInfo.label} {isTransposed ? `(원키 ${song.originalKey})` : ''}
            </text>
          </g>

          {/* Right Tempo & Artist */}
          <g fontFamily="IBM Plex Mono, Noto Sans KR, sans-serif">
            <text x="738" y="80" textAnchor="end" fontSize="12" fontWeight="600" fill="#1C1917">
              ♩ = {song.bpm || 76} BPM · {song.timeSignature || '4/4'}
            </text>
            <text x="738" y="98" textAnchor="end" fontSize="10.5" fill="#78716C">
              {song.artist || '찬양팀 악보'}
            </text>
          </g>

          {/* Arrangement Guide Strip */}
          {song.arrangement && (
            <g>
              <rect x="56" y="118" width="682" height="24" rx="5" fill="#F8F7F4" stroke="#EAE6DD" strokeWidth="0.9" />
              <text
                x="68"
                y="134"
                fontSize="10.5"
                fontWeight="600"
                fill="#57534E"
                fontFamily="Noto Sans KR, sans-serif"
              >
                구성: {song.arrangement}
              </text>
            </g>
          )}

          {/* Musical Staff Systems */}
          {(() => {
            const visibleSections = song.sections.slice(0, 8)
            return visibleSections.map((section, idx) =>
              renderStaffSystem(
                section,
                idx,
                song.originalKey || song.key,
                song.key,
                song.timeSignature,
                visibleSections.length
              )
            )
          })()}

          {/* Worship Leader Note Box at Bottom */}
          <g>
            <rect x="56" y="1038" width="682" height="44" rx="6" fill="#FFFBEB" stroke="#FDE68A" strokeWidth="1" />
            <text
              x="70"
              y="1056"
              fontSize="10"
              fontWeight="700"
              fill="#B45309"
              fontFamily="Noto Sans KR, sans-serif"
            >
              인도자 메모 · 콘티 노트
            </text>
            <text
              x="70"
              y="1072"
              fontSize="11.5"
              fill="#44403C"
              fontFamily="Noto Sans KR, sans-serif"
            >
              {song.leaderNote || '패드에서 애플 펜슬로 자유롭게 필기하거나 상단 메모를 편집할 수 있습니다.'}
            </text>
          </g>

          {/* A4 Footer */}
          <text
            x="56"
            y="1104"
            fontSize="9.5"
            fill="#A8A29E"
            fontFamily="Inter, Noto Sans KR, sans-serif"
          >
            Wooridle Worship · A4 Print Ready (210 × 297 mm)
          </text>
          <text
            x="738"
            y="1104"
            textAnchor="end"
            fontSize="9.5"
            fill="#A8A29E"
            fontFamily="IBM Plex Mono, monospace"
          >
            Page {songIndex + 1} of {totalSongs}
          </text>
        </svg>
      </div>
    )
  }

  // Custom Chord-Over-Lyric A4 Lead Sheet
  if (song.sheetType === 'chordchart') {
    return (
      <div className="a4-sheet-surface a4-html-sheet">
        {showHeader && (
          <header className="a4-html-header">
            <div className="a4-html-meta-row">
              <span>
                {contiTitle || 'Wooridle Worship'} {contiDate ? `· ${contiDate}` : ''}
              </span>
              <span className="a4-page-num">
                {String(songIndex + 1).padStart(2, '0')} / {String(totalSongs).padStart(2, '0')}
              </span>
            </div>
            <div className="a4-html-title-row">
              <div className="a4-key-box">
                <strong>Key: {song.key}</strong>
                <span>{keyInfo.label}</span>
              </div>
              <div className="a4-title-center">
                <h2>{song.title}</h2>
                <p>{song.artist || song.subtitle || '코드 악보'}</p>
              </div>
              <div className="a4-tempo-box">
                <strong>♩ = {song.bpm || 76}</strong>
                <span>{song.timeSignature || '4/4'}</span>
              </div>
            </div>
            {song.arrangement && <div className="a4-arrangement-bar">구성: {song.arrangement}</div>}
          </header>
        )}

        <ChordChartBody song={song} />

        <footer className="a4-html-footer">
          {song.leaderNote && (
            <div className="a4-leader-note-box">
              <strong>인도자 메모:</strong> {song.leaderNote}
            </div>
          )}
          <div className="a4-print-meta">
            <span>Wooridle Worship · A4 Print Ready</span>
            <span>
              Page {songIndex + 1} / {totalSongs}
            </span>
          </div>
        </footer>
      </div>
    )
  }

  // Imported Image Sheet Music (Search Engine / Clipboard Paste / Upload) framed cleanly to A4
  const imgFromKey = song.originalKey || song.key || 'G'
  const imgToKey = song.key || imgFromKey
  const imgSemitones = getSemitoneDiff(imgFromKey, imgToKey)
  const signedSemitones = imgSemitones > 6 ? imgSemitones - 12 : imgSemitones
  const chordGuide = buildKeyTransposeMap(imgFromKey, imgToKey)

  return (
    <div className="a4-sheet-surface a4-image-sheet">
      {showHeader && (
        <header className="a4-image-header">
          <div className="a4-image-header-left">
            <span className="a4-image-order">{String(songIndex + 1).padStart(2, '0')}</span>
            <div>
              <h2>{song.title}</h2>
              <p>
                {contiTitle} {contiDate ? `· ${contiDate}` : ''}
                {song.artist ? ` · ${song.artist}` : ''}
              </p>
            </div>
          </div>
          <div className="a4-image-header-right">
            <span className="a4-pill-key">
              Key {imgToKey}
              {signedSemitones !== 0 ? ` (${signedSemitones > 0 ? `+${signedSemitones}` : signedSemitones})` : ''}
            </span>
            <span className="a4-pill-bpm">{song.bpm || 76} BPM</span>
          </div>
        </header>
      )}

      {chordGuide.length > 0 && (
        <div className="a4-transpose-guide" aria-label="이조 코드 변환표">
          <span className="a4-tg-badge">
            이조 {imgFromKey} → {imgToKey} ({signedSemitones > 0 ? `+${signedSemitones}` : signedSemitones}반음)
          </span>
          <div className="a4-tg-pairs">
            {chordGuide.map((pair) => (
              <span key={pair.from} className="a4-tg-pair">
                {pair.from}→<strong>{pair.to}</strong>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="a4-image-frame">
        <RemasteredSheetImage song={song} />
      </div>

      {song.leaderNote && (
        <div className="a4-image-footer-note">
          <strong>인도자 메모:</strong> {song.leaderNote}
        </div>
      )}
    </div>
  )
}

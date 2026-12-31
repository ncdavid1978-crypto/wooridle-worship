import React, { useEffect, useRef, useState } from 'react'
import { Search, Upload } from 'lucide-react'
import { getFallbackCssFilter, remasterSheetImageUrl } from '../utils/sheetRemaster'
import { classifySongFormToken, parseSongFormTokens } from '../utils/songForm'
import {
  formatKeySignatureInfo,
  getDiatonicStepDiff,
  getKeySignatureStaffGlyphs,
  transposeChord,
} from '../utils/transpose'

const SVG_SECTION_TONES = {
  amber: { fill: '#FEF3C7', stroke: '#F59E0B', text: '#92400E' },
  teal: { fill: '#CCFBF1', stroke: '#14B8A6', text: '#115E59' },
  crimson: { fill: '#FEE2E2', stroke: '#F87171', text: '#991B1B' },
  slate: { fill: '#E2E8F0', stroke: '#94A3B8', text: '#1E293B' },
  stone: { fill: '#F3F0E8', stroke: '#D6CFC2', text: '#44403C' },
}

function renderStaffSystem(section, sectionIndex, fromKey, toKey, timeSignature, totalSections = 6) {
  const count = Math.max(1, totalSections)
  const systemStep =
    count <= 6 ? 138 : count === 7 ? 118 : count === 8 ? 104 : Math.floor(810 / count)
  const topOffset = count <= 6 ? 198 : count === 7 ? 192 : count === 8 ? 188 : 184
  const startY = topOffset + sectionIndex * systemStep
  const compact = count >= 8
  const leftX = 56
  const rightX = 738
  const staffWidth = rightX - leftX
  const lineGap = compact ? 7.6 : 8.5
  const halfStepY = lineGap / 2
  const measures = section.measures || []

  const keyGlyphs = getKeySignatureStaffGlyphs(toKey)
  const keySigWidth = keyGlyphs.length > 0 ? keyGlyphs.length * 7.2 + 6 : 0
  const timeSigWidth = sectionIndex === 0 ? 22 : 6
  const headerOffset = 34 + keySigWidth + timeSigWidth
  const measureWidth = (staffWidth - headerOffset) / Math.max(measures.length, 1)
  const pitchShift = getDiatonicStepDiff(fromKey, toKey)

  const [topBeat, bottomBeat] = (timeSignature || '4/4').split('/')
  const sectionTone = SVG_SECTION_TONES[classifySongFormToken(section.label)] || SVG_SECTION_TONES.stone
  const labelText = section.label || ''
  const pillWidth = Math.max(66, labelText.length * 7.6 + 20)

  return (
    <g key={`${section.label}-${sectionIndex}`} className="sheet-system">
      {/* Color-coded Section Label Pill positioned cleanly above the chord row */}
      <rect
        x={leftX}
        y={startY - (compact ? 40 : 45)}
        width={pillWidth}
        height={compact ? 17 : 19}
        rx={4.5}
        fill={sectionTone.fill}
        stroke={sectionTone.stroke}
        strokeWidth="1"
      />
      <text
        x={leftX + 10}
        y={startY - (compact ? 28 : 31.5)}
        fontSize={compact ? '10' : '11'}
        fontWeight="700"
        fill={sectionTone.text}
        fontFamily="Inter, Noto Sans KR, sans-serif"
      >
        {labelText}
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
      {sectionIndex === count - 1 && (
        <line x1={rightX - 4} y1={startY} x2={rightX - 4} y2={startY + 4 * lineGap} stroke="#1C1917" strokeWidth="0.9" />
      )}

      {/* Treble Clef Glyph */}
      <text
        x={leftX + 6}
        y={startY + (compact ? 29 : 32)}
        fontSize={compact ? '37' : '41'}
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
            fontSize={compact ? '13' : '14.5'}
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
        <g fontFamily="IBM Plex Mono, Georgia, serif" fontWeight="700" fontSize={compact ? '13.5' : '15'} fill="#1C1917">
          <text x={leftX + 33 + keySigWidth} y={startY + (compact ? 12.5 : 14)}>
            {topBeat || '4'}
          </text>
          <text x={leftX + 33 + keySigWidth} y={startY + (compact ? 27.5 : 31)}>
            {bottomBeat || '4'}
          </text>
        </g>
      )}

      {/* Measures, Chords, Notes & Korean Lyrics */}
      {measures.map((measure, mIdx) => {
        const mStartX = leftX + headerOffset + mIdx * measureWidth
        const mEndX = mStartX + measureWidth
        const transposed = (measure.chord || '')
          .split(/→|\|/)
          .map((c) => transposeChord(c.trim(), fromKey, toKey))
          .filter(Boolean)
          .join(' → ')
        const chordFontSize = transposed.length > 12 ? 11.5 : transposed.length > 8 ? 13 : compact ? 13.5 : 14.5
        const notes = measure.notes || [2, 4, 5, 4]
        const noteStep = (measureWidth - 24) / Math.max(notes.length, 1)
        const lyricsText = String(measure.lyrics || '')
        const lyricFontSize =
          lyricsText.length > 13 ? 10 : lyricsText.length > 9 ? 11.5 : compact ? 12.2 : 13.5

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
            {transposed && (
              <text
                x={mStartX + 7}
                y={startY - (compact ? 10 : 12)}
                fontSize={chordFontSize}
                fontWeight="700"
                fill="#B45309"
                fontFamily="IBM Plex Mono, Inter, sans-serif"
              >
                {transposed}
              </text>
            )}

            {/* Melody Notes transposed with key on exact diatonic staff steps */}
            {notes.map((rawPitch, nIdx) => {
              let pitch = rawPitch + pitchShift
              while (pitch > 9) pitch -= 7
              while (pitch < -2) pitch += 7
              const cx = mStartX + 18 + nIdx * noteStep
              const cy = startY + 4 * lineGap - pitch * halfStepY
              const stemUp = pitch < 4
              return (
                <g key={nIdx}>
                  {/* Ledger line if below staff (C4 = -2) */}
                  {pitch <= -2 && (
                    <line
                      x1={cx - 7.5}
                      y1={startY + 4 * lineGap + lineGap}
                      x2={cx + 7.5}
                      y2={startY + 4 * lineGap + lineGap}
                      stroke="#1C1917"
                      strokeWidth="0.85"
                    />
                  )}
                  {/* Ledger line if above staff (A5 = 10) */}
                  {pitch >= 10 && (
                    <line
                      x1={cx - 7.5}
                      y1={startY - lineGap}
                      x2={cx + 7.5}
                      y2={startY - lineGap}
                      stroke="#1C1917"
                      strokeWidth="0.85"
                    />
                  )}
                  <ellipse
                    cx={cx}
                    cy={cy}
                    rx={compact ? '4.2' : '4.6'}
                    ry={compact ? '3' : '3.3'}
                    transform={`rotate(-18 ${cx} ${cy})`}
                    fill={nIdx === notes.length - 1 && mIdx === measures.length - 1 ? '#FFFFFF' : '#1C1917'}
                    stroke="#1C1917"
                    strokeWidth="1.25"
                  />
                  <line
                    x1={stemUp ? cx + 3.9 : cx - 3.9}
                    y1={cy}
                    x2={stemUp ? cx + 3.9 : cx - 3.9}
                    y2={stemUp ? cy - (compact ? 19 : 22) : cy + (compact ? 19 : 22)}
                    stroke="#1C1917"
                    strokeWidth="1.05"
                  />
                </g>
              )
            })}

            {/* Korean Lyrics below staff */}
            {lyricsText && (
              <text
                x={mStartX + (mEndX - mStartX) / 2}
                y={startY + (compact ? 52 : 60)}
                textAnchor="middle"
                fontSize={lyricFontSize}
                fontWeight="500"
                fill="#1C1917"
                fontFamily="Noto Sans KR, sans-serif"
                letterSpacing="0.04em"
              >
                {lyricsText}
              </text>
            )}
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

function RemasteredSheetImage({
  song,
  fromKey = 'G',
  toKey = 'G',
  editChordsMode = false,
  onUpdateChordBoxes = null,
  onUpdateSectionMarkers = null,
  canEdit = false,
  onSearchSheetForCurrentSong = null,
  onUploadSheetForCurrentSong = null,
}) {
  const primarySrc = song.imageUrl || song.originalImageUrl || song.fallbackImageUrl || ''
  const chordBoxes = Array.isArray(song.chordBoxes) ? song.chordBoxes : []
  const sectionMarkers = Array.isArray(song.sectionMarkers) ? song.sectionMarkers : []
  const hasOverlays = chordBoxes.length > 0 || sectionMarkers.length > 0 || editChordsMode
  const remaster = song.remaster || { mode: 'original', autoCrop: true, strength: 0 }
  const mode = remaster.mode || 'original'
  // Keep 1:1 pixel coordinates whenever chord boxes or section markers exist or are being edited
  const autoCrop = hasOverlays ? false : remaster.autoCrop !== false
  const strength = Number(remaster.strength || 0)

  const frameRef = useRef(null)
  const [frameSize, setFrameSize] = useState({ w: 0, h: 0 })
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 })
  const [activeSrc, setActiveSrc] = useState(primarySrc)
  const [rendered, setRendered] = useState({
    key: '',
    dataUrl: primarySrc,
    fallbackFilter: 'none',
  })

  useEffect(() => {
    setActiveSrc(primarySrc)
  }, [primarySrc, song.id])

  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      setFrameSize({ w: rect.width, h: rect.height })
    }
    update()
    const printMedia = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('print') : null
    const handlePrintChange = () => {
      update()
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(update)
      }
    }
    window.addEventListener('beforeprint', handlePrintChange)
    printMedia?.addEventListener?.('change', handlePrintChange)
    let ro = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(update)
      ro.observe(el)
    }
    return () => {
      window.removeEventListener('beforeprint', handlePrintChange)
      printMedia?.removeEventListener?.('change', handlePrintChange)
      ro?.disconnect()
    }
  }, [])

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
    const hasActions = canEdit && (onSearchSheetForCurrentSong || onUploadSheetForCurrentSong)
    return (
      <div ref={frameRef} className="a4-image-frame">
        <div className="a4-sheet-empty">
          <div className="a4-sheet-empty-title">악보 이미지가 없습니다.</div>
          {hasActions ? (
            <>
              <p className="a4-sheet-empty-desc">
                이 곡의 악보를 검색하거나 이미지를 올려 바로 채울 수 있어요.
              </p>
              <div className="a4-sheet-empty-actions no-print">
                {onSearchSheetForCurrentSong && (
                  <button
                    id="btn-empty-sheet-search"
                    type="button"
                    className="a4-empty-action-btn is-primary"
                    onClick={() => onSearchSheetForCurrentSong(song)}
                  >
                    <Search size={16} />
                    <span>악보 이미지 검색하기</span>
                  </button>
                )}
                {onUploadSheetForCurrentSong && (
                  <button
                    id="btn-empty-sheet-upload"
                    type="button"
                    className="a4-empty-action-btn is-secondary"
                    onClick={() => onUploadSheetForCurrentSong(song)}
                  >
                    <Upload size={16} />
                    <span>파일 업로드 / 붙여넣기</span>
                  </button>
                )}
              </div>
            </>
          ) : (
            <p className="a4-sheet-empty-desc">
              콘티 인도자가 악보를 등록하면 이 자리에 자동으로 표시됩니다.
            </p>
          )}
        </div>
      </div>
    )
  }

  const isRemasterReady = mode !== 'original' && rendered.key === targetKey
  const displaySrc = mode === 'original' ? activeSrc : isRemasterReady ? rendered.dataUrl : activeSrc
  const cssFilter =
    mode === 'original'
      ? 'none'
      : isRemasterReady
        ? rendered.fallbackFilter
        : getFallbackCssFilter({ mode, strength })

  // In fullscreen focusMode the sheet card itself is sized to the viewport, so fit the image
  // almost edge-to-edge inside its frame (tiny inner margin) instead of A4 card padding.
  const focusFit =
    typeof frameRef.current?.closest === 'function' &&
    Boolean(frameRef.current.closest('.viewer-shell.is-sheet-view.focus-mode'))

  // Compute exact fitted image rect inside frame so overlay % coordinates stay 1:1 pixel-exact
  let fittedStyle = undefined
  let fittedHeightPx = 0
  if (frameSize.w > 0 && frameSize.h > 0 && naturalSize.w > 0 && naturalSize.h > 0) {
    const padX = focusFit ? 0 : Math.min(20, frameSize.w * 0.03)
    const padY = focusFit ? 0 : Math.min(16, frameSize.h * 0.02)
    const availW = Math.max(10, frameSize.w - padX * 2)
    const availH = Math.max(10, frameSize.h - padY * 2)
    const scale = Math.min(availW / naturalSize.w, availH / naturalSize.h)
    const round = focusFit ? Math.floor : Math.round
    const boxW = round(naturalSize.w * scale)
    const boxH = round(naturalSize.h * scale)
    fittedHeightPx = boxH
    fittedStyle = { width: `${boxW}px`, height: `${boxH}px` }
  }

  const isTransposed = Boolean(fromKey && toKey && fromKey !== toKey)
  const showOverlay = (isTransposed && chordBoxes.length > 0) || editChordsMode

  const handleEditBoxClick = (e, box) => {
    if (!editChordsMode || !onUpdateChordBoxes) return
    e.stopPropagation()
    const nextChord = window.prompt(
      `원곡(${fromKey}키) 코드를 수정하세요.\n(비우고 확인을 누르면 이 코드 박스가 삭제됩니다)`,
      box.chord
    )
    if (nextChord === null) return
    const trimmed = nextChord.trim()
    if (!trimmed) {
      onUpdateChordBoxes(chordBoxes.filter((b) => b.id !== box.id))
    } else {
      onUpdateChordBoxes(chordBoxes.map((b) => (b.id === box.id ? { ...b, chord: trimmed } : b)))
    }
  }

  const handleSurfaceAddBox = (e) => {
    if (!editChordsMode || !onUpdateChordBoxes) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const cx = ((e.clientX - rect.left) / rect.width) * 1000
    const cy = ((e.clientY - rect.top) / rect.height) * 1000
    const input = window.prompt(`이 위치에 추가할 원곡(${fromKey}키) 코드를 입력하세요 (예: G, D/F#, Em7):`, fromKey)
    if (!input || !input.trim()) return
    const chord = input.trim()
    const halfW = Math.max(22, chord.length * 10)
    const halfH = 13
    const nextBox = {
      id: `cb-user-${Date.now().toString(36)}`,
      chord,
      ymin: Math.max(0, Math.round(cy - halfH)),
      xmin: Math.max(0, Math.round(cx - halfW)),
      ymax: Math.min(1000, Math.round(cy + halfH)),
      xmax: Math.min(1000, Math.round(cx + halfW)),
    }
    onUpdateChordBoxes([...chordBoxes, nextBox])
  }

  const hasVisibleSectionMarkers = sectionMarkers.length > 0 && song.showSectionMarkers !== false
  const hasVisibleOverlays = showOverlay || hasVisibleSectionMarkers
  const wrapStyle = fittedStyle
    ? fittedStyle
    : naturalSize.w > 0 && naturalSize.h > 0
      ? { aspectRatio: `${naturalSize.w} / ${naturalSize.h}` }
      : undefined

  return (
    <div ref={frameRef} className="a4-image-frame">
      <div
        className={`a4-smart-img-wrap ${editChordsMode ? 'is-editing-chords' : ''} ${
          hasVisibleOverlays ? 'has-overlays' : 'is-plain-sheet'
        }`}
        style={wrapStyle}
        onClick={handleSurfaceAddBox}
      >
        <img
          key={`${song.id}-${mode}`}
          src={displaySrc}
          alt={`${song.title} 악보`}
          className="a4-sheet-img"
          style={cssFilter !== 'none' ? { filter: cssFilter } : undefined}
          draggable={false}
          onLoad={(e) => {
            const el = e.currentTarget
            if (el.naturalWidth > 0 && el.naturalHeight > 0) {
              setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight })
            }
          }}
          onError={() => {
            if (song.fallbackImageUrl && activeSrc !== song.fallbackImageUrl) {
              setActiveSrc(song.fallbackImageUrl)
            }
          }}
        />

        {showOverlay && (
          <div className="smart-chord-overlay-layer" aria-label="자동 이조 코드 레이어">
            {chordBoxes.map((box) => {
              const bArr = Array.isArray(box.box_2d) && box.box_2d.length === 4 ? box.box_2d : null
              const ymin = Number.isFinite(Number(box.ymin)) ? Number(box.ymin) : bArr ? Number(bArr[0]) : NaN
              const xmin = Number.isFinite(Number(box.xmin)) ? Number(box.xmin) : bArr ? Number(bArr[1]) : NaN
              const ymax = Number.isFinite(Number(box.ymax)) ? Number(box.ymax) : bArr ? Number(bArr[2]) : NaN
              const xmax = Number.isFinite(Number(box.xmax)) ? Number(box.xmax) : bArr ? Number(bArr[3]) : NaN
              if ([ymin, xmin, ymax, xmax].some((v) => !Number.isFinite(v))) return null

              const displayChord = isTransposed ? transposeChord(box.chord, fromKey, toKey) : box.chord
              const leftPct = Math.max(0, xmin / 10 - 0.35)
              const topPct = Math.max(0, ymin / 10 - 0.25)
              const widthPct = Math.min(100 - leftPct, (xmax - xmin) / 10 + 0.7)
              const heightPct = Math.min(100 - topPct, (ymax - ymin) / 10 + 0.5)
              const boxHPx = fittedHeightPx > 0 ? (heightPct / 100) * fittedHeightPx : 14
              const fontSizePx = Math.max(9.5, Math.min(20, Math.round(boxHPx * 0.82)))

              return (
                <button
                  key={box.id}
                  type="button"
                  className={`smart-chord-patch ${isTransposed ? 'is-transposed' : ''} ${editChordsMode ? 'is-editable' : ''}`}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    minWidth: `${widthPct}%`,
                    height: `${heightPct}%`,
                    fontSize: `${fontSizePx}px`,
                  }}
                  onClick={(e) => handleEditBoxClick(e, box)}
                  title={
                    editChordsMode
                      ? `클릭하여 코드 수정/삭제 (원곡: ${box.chord})`
                      : `${box.chord} → ${displayChord}`
                  }
                  tabIndex={editChordsMode ? 0 : -1}
                >
                  {displayChord}
                </button>
              )
            })}
          </div>
        )}
        {sectionMarkers.length > 0 && song.showSectionMarkers !== false && (
          <div className="smart-section-overlay-layer" aria-label="AI 자동 분석 구간 표시">
            {sectionMarkers.map((marker) => {
              const bArr = Array.isArray(marker.box_2d) && marker.box_2d.length === 4 ? marker.box_2d : null
              const y = Number.isFinite(Number(marker.y)) ? Number(marker.y) : bArr ? Number(bArr[0]) : NaN
              const x = Number.isFinite(Number(marker.x)) ? Number(marker.x) : bArr ? Number(bArr[1]) : 28
              if (!Number.isFinite(y)) return null
              const topPct = Math.max(0.5, Math.min(95, y / 10))
              const leftPct = Math.max(0.8, Math.min(82, x / 10))
              const tone = classifySongFormToken(marker.label)

              return (
                <button
                  key={marker.id}
                  type="button"
                  className={`smart-section-badge tone-${tone} ${editChordsMode ? 'is-editable' : ''}`}
                  style={{
                    top: `${topPct}%`,
                    left: `${leftPct}%`,
                  }}
                  onClick={(e) => {
                    if (!editChordsMode || !onUpdateSectionMarkers) return
                    e.stopPropagation()
                    const nextLabel = window.prompt(
                      '구간 표시 이름을 수정하세요 (예: Verse 1, Pre-Chorus, Chorus, Bridge).\n비우고 확인을 누르면 삭제됩니다.',
                      marker.label
                    )
                    if (nextLabel === null) return
                    const trimmed = nextLabel.trim()
                    if (!trimmed) {
                      onUpdateSectionMarkers(sectionMarkers.filter((m) => m.id !== marker.id))
                    } else {
                      onUpdateSectionMarkers(
                        sectionMarkers.map((m) => (m.id === marker.id ? { ...m, label: trimmed } : m))
                      )
                    }
                  }}
                  title={editChordsMode ? `클릭하여 구간(${marker.label}) 수정/삭제` : marker.label}
                  tabIndex={editChordsMode ? 0 : -1}
                >
                  {marker.label}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export default function SheetMusicRenderer({
  song,
  songIndex = 0,
  totalSongs = 1,
  contiTitle = '',
  contiDate = '',
  showHeader = true,
  editChordsMode = false,
  onUpdateChordBoxes = null,
  onUpdateSectionMarkers = null,
  canEdit = false,
  onSearchSheetForCurrentSong = null,
  onUploadSheetForCurrentSong = null,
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
                {contiTitle || 'Worship-Book'} {contiDate ? `· ${contiDate}` : ''}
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

          {/* Arrangement / Song Form Guide Strip */}
          {String(song.arrangement || '').trim() && (() => {
            const arrText = String(song.arrangement || '').trim()
            const arrLen = arrText.length
            const arrFontSize = arrLen > 52 ? 14.5 : arrLen > 38 ? 17 : 20
            return (
              <g>
                <rect x="56" y="109" width="682" height="36" rx="7" fill="#F8F7F4" stroke="#E2DDD3" strokeWidth="1.2" />
                <rect x="64" y="115" width="46" height="24" rx="5" fill="#0F766E" />
                <text
                  x="87"
                  y="132.5"
                  textAnchor="middle"
                  fontSize="15.5"
                  fontWeight="700"
                  fill="#FFFFFF"
                  fontFamily="Noto Sans KR, sans-serif"
                >
                  송폼
                </text>
                <text
                  x="120"
                  y="134"
                  fontSize={arrFontSize}
                  fontWeight="700"
                  fill="#1C1917"
                  fontFamily="IBM Plex Mono, Noto Sans KR, sans-serif"
                >
                  {arrText}
                </text>
              </g>
            )
          })()}

          {/* Musical Staff Systems */}
          {(() => {
            const visibleSections = song.sections.slice(0, 10)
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
            Worship-Book · A4 Print Ready (210 × 297 mm)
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

  const songFormTokens = parseSongFormTokens(song.arrangement)
  const renderSongFormStrip = () => {
    if (songFormTokens.length === 0) return null
    return (
      <div className="a4-songform-strip" aria-label="곡 송폼">
        <span className="a4-sf-label">송폼</span>
        <div className="a4-sf-flow">
          {songFormTokens.map((tok, idx) => (
            <React.Fragment key={`${tok}-${idx}`}>
              {idx > 0 && (
                <span className="a4-sf-arrow" aria-hidden="true">
                  →
                </span>
              )}
              <span className={`a4-sf-chip tone-${classifySongFormToken(tok)}`}>{tok}</span>
            </React.Fragment>
          ))}
        </div>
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
                {contiTitle || 'Worship-Book'} {contiDate ? `· ${contiDate}` : ''}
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
            {renderSongFormStrip()}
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
            <span>Worship-Book · A4 Print Ready</span>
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
            <span className="a4-pill-key">Key {imgToKey}</span>
            <span className="a4-pill-bpm">{song.bpm || 76} BPM</span>
          </div>
        </header>
      )}

      {renderSongFormStrip()}

      <RemasteredSheetImage
        song={song}
        fromKey={imgFromKey}
        toKey={imgToKey}
        editChordsMode={editChordsMode}
        onUpdateChordBoxes={onUpdateChordBoxes}
        onUpdateSectionMarkers={onUpdateSectionMarkers}
        canEdit={canEdit}
        onSearchSheetForCurrentSong={onSearchSheetForCurrentSong}
        onUploadSheetForCurrentSong={onUploadSheetForCurrentSong}
      />

      {song.leaderNote && (
        <div className="a4-image-footer-note">
          <strong>인도자 메모:</strong> {song.leaderNote}
        </div>
      )}
    </div>
  )
}

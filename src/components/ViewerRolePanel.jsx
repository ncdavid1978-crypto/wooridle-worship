import React, { useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Maximize2,
  Mic2,
  MonitorPlay,
  Type,
} from 'lucide-react'
import SheetMusicRenderer from './SheetMusicRenderer'

const BROADCAST_LOCAL_LYRICS_KEY = 'wooridle_broadcast_lyrics_v1'

function readLocalLyricsMap() {
  try {
    const raw = window.localStorage.getItem(BROADCAST_LOCAL_LYRICS_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function saveLocalLyricsForSong(songId, text) {
  if (!songId) return
  try {
    const map = readLocalLyricsMap()
    map[songId] = text
    window.localStorage.setItem(BROADCAST_LOCAL_LYRICS_KEY, JSON.stringify(map))
  } catch {
    // ignore storage errors
  }
}

function extractSongLyricsText(song, localOverride = '') {
  if (localOverride && localOverride.trim()) return localOverride.trim()
  if (song?.lyricsText && String(song.lyricsText).trim()) return String(song.lyricsText).trim()
  if (Array.isArray(song?.sections) && song.sections.length > 0) {
    const blocks = []
    for (const sec of song.sections) {
      const label = sec?.name || sec?.label || ''
      const lines = []
      if (label) lines.push(`[${label}]`)
      const measures = Array.isArray(sec?.measures) ? sec.measures : []
      let buf = ''
      for (const m of measures) {
        const lyr = String(m?.lyrics || m?.lyric || '').trim()
        if (lyr) buf = buf ? `${buf} ${lyr}` : lyr
      }
      if (buf) lines.push(buf)
      if (Array.isArray(sec?.lines)) {
        for (const ln of sec.lines) {
          const text = typeof ln === 'string' ? ln : ln?.lyrics || ln?.text || ''
          if (text.trim()) lines.push(text.trim())
        }
      }
      if (lines.length > (label ? 1 : 0)) blocks.push(lines.join('\n'))
    }
    if (blocks.length > 0) return blocks.join('\n\n')
  }
  return ''
}

function splitToBroadcastSlides(rawText = '') {
  const cleaned = String(rawText || '').replace(/\r\n/g, '\n').trim()
  if (!cleaned) return []
  const stanzas = cleaned
    .split(/\n{2,}/)
    .map((s) =>
      s
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !/^\[.*\]$/.test(l))
    )
    .filter((lines) => lines.length > 0)

  const slides = []
  for (const lines of stanzas) {
    for (let i = 0; i < lines.length; i += 2) {
      slides.push(lines.slice(i, i + 2).join('\n'))
    }
  }
  return slides
}

export default function ViewerRolePanel({
  roleView, // 'vocal' | 'broadcast'
  song,
  nextSong,
  songIndex,
  totalSongs,
  contiTitle,
  contiDate,
  onPrevSong,
  onNextSong,
}) {
  const [fontSize, setFontSize] = useState(24)
  const [showSheetInVocal, setShowSheetInVocal] = useState(false)
  const [localLyricsMap, setLocalLyricsMap] = useState(() => readLocalLyricsMap())
  const [editingLyrics, setEditingLyrics] = useState(false)
  const [draftLyrics, setDraftLyrics] = useState('')
  const [slideIdx, setSlideIdx] = useState(0)
  const [blackout, setBlackout] = useState(false)
  const [copied, setCopied] = useState(false)

  const lyricsText = useMemo(
    () => extractSongLyricsText(song, localLyricsMap[song?.id]),
    [song, localLyricsMap]
  )
  const slides = useMemo(() => splitToBroadcastSlides(lyricsText), [lyricsText])

  // Reset slide index when active song changes (e.g. from Leader Follow)
  useEffect(() => {
    setSlideIdx(0)
    setBlackout(false)
    setEditingLyrics(false)
  }, [song?.id])

  // Keyboard shortcuts for broadcast slide switching (ArrowUp/Down, B for blackout)
  useEffect(() => {
    if (roleView !== 'broadcast' || editingLyrics) return undefined
    const onKey = (e) => {
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.key.toLowerCase() === 'b') {
        e.preventDefault()
        setBlackout((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [roleView, editingLyrics])

  if (!song) return null

  const openLyricsEditor = () => {
    setDraftLyrics(lyricsText)
    setEditingLyrics(true)
  }

  const saveLyricsEditor = () => {
    saveLocalLyricsForSong(song.id, draftLyrics)
    setLocalLyricsMap((prev) => ({ ...prev, [song.id]: draftLyrics }))
    setEditingLyrics(false)
    setSlideIdx(0)
  }

  const handleCopyLyrics = async () => {
    if (!lyricsText) return
    try {
      await navigator.clipboard.writeText(`${song.title}\n\n${lyricsText}`)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore clipboard error
    }
  }

  // ==================== VOCAL VIEW (가사 + 큰 Key + 송폼) ====================
  if (roleView === 'vocal') {
    return (
      <div className="role-panel role-vocal-panel">
        <div className="role-vocal-header">
          <div className="role-vocal-title-block">
            <span className="role-badge is-vocal">
              <Mic2 size={13} /> 보컬 뷰 · {songIndex + 1}/{totalSongs}
            </span>
            <h2>{song.title}</h2>
            <div className="role-vocal-meta">
              <span className="role-key-big">Key {song.key || '-'}</span>
              <span className="role-bpm-pill">{song.bpm || 76} BPM</span>
              {song.arrangement && <span className="role-form-pill">송폼: {song.arrangement}</span>}
            </div>
            {song.leaderNote && <p className="role-leader-note">인도자 메모: {song.leaderNote}</p>}
          </div>

          <div className="role-vocal-tools">
            <button
              type="button"
              className="btn-secondary-sm"
              onClick={() => setFontSize((s) => Math.max(16, s - 2))}
              title="글자 작게"
            >
              <Type size={13} /> -
            </button>
            <button
              type="button"
              className="btn-secondary-sm"
              onClick={() => setFontSize((s) => Math.min(40, s + 2))}
              title="글자 크게"
            >
              <Type size={13} /> +
            </button>
            <button
              type="button"
              className={`btn-secondary-sm ${showSheetInVocal ? 'is-active-role' : ''}`}
              onClick={() => setShowSheetInVocal((v) => !v)}
            >
              <ImageIcon size={13} />
              <span>{showSheetInVocal ? '가사 보기' : '악보 보기'}</span>
            </button>
            <button type="button" className="btn-secondary-sm" onClick={openLyricsEditor}>
              <FileText size={13} />
              <span>가사 입력</span>
            </button>
          </div>
        </div>

        {editingLyrics ? (
          <div className="role-lyrics-editor">
            <textarea
              rows={10}
              value={draftLyrics}
              onChange={(e) => setDraftLyrics(e.target.value)}
              placeholder="이 곡의 가사를 붙여넣으세요. 빈 줄로 절을 구분하면 보컬·방송실 화면에 깔끔하게 표시됩니다."
            />
            <div className="role-editor-actions">
              <button type="button" className="btn-secondary-sm" onClick={() => setEditingLyrics(false)}>
                취소
              </button>
              <button type="button" className="btn-primary-sm" onClick={saveLyricsEditor}>
                저장
              </button>
            </div>
          </div>
        ) : showSheetInVocal ? (
          <div className="role-vocal-sheet-wrap">
            <div className="a4-paper-frame">
              <SheetMusicRenderer
                song={song}
                songIndex={songIndex}
                totalSongs={totalSongs}
                contiTitle={contiTitle}
                contiDate={contiDate}
              />
            </div>
          </div>
        ) : lyricsText ? (
          <div className="role-vocal-lyrics" style={{ fontSize: `${fontSize}px` }}>
            {lyricsText}
          </div>
        ) : (
          <div className="role-empty-lyrics">
            <p>이 곡에는 아직 텍스트 가사가 등록되지 않았습니다.</p>
            <div className="role-empty-actions">
              <button type="button" className="btn-primary-sm" onClick={openLyricsEditor}>
                <FileText size={14} /> 가사 붙여넣기
              </button>
              <button type="button" className="btn-secondary-sm" onClick={() => setShowSheetInVocal(true)}>
                <ImageIcon size={14} /> 악보 이미지로 보기
              </button>
            </div>
          </div>
        )}

        <footer className="role-nav-footer">
          <button type="button" className="btn-secondary-sm" disabled={songIndex <= 0} onClick={onPrevSong}>
            <ChevronLeft size={15} /> 이전 곡
          </button>
          <div className="role-next-preview">
            {nextSong ? (
              <span>
                다음 곡: <strong>{nextSong.title}</strong> [{nextSong.key || '-'}]
              </span>
            ) : (
              <span>마지막 곡입니다</span>
            )}
          </div>
          <button
            type="button"
            className="btn-primary-sm"
            disabled={songIndex >= totalSongs - 1}
            onClick={onNextSong}
          >
            다음 곡 <ChevronRight size={15} />
          </button>
        </footer>
      </div>
    )
  }

  // ==================== BROADCAST VIEW (방송실 자막 송출) ====================
  const activeSlide = slides[slideIdx] || ''

  return (
    <div className="role-panel role-broadcast-panel">
      <div className="role-broadcast-topbar">
        <div className="role-broadcast-title">
          <span className="role-badge is-broadcast">
            <MonitorPlay size={13} /> 방송실 자막 · {songIndex + 1}/{totalSongs}
          </span>
          <strong>
            {song.title} [{song.key || '-'}]
          </strong>
        </div>
        <div className="role-broadcast-tools">
          <button
            type="button"
            className={`btn-secondary-sm ${blackout ? 'is-blackout' : ''}`}
            onClick={() => setBlackout((b) => !b)}
            title="단축키 B: 프로젝터 블랙 화면"
          >
            <EyeOff size={13} />
            <span>{blackout ? '화면 복귀 (B)' : '블랙 화면 (B)'}</span>
          </button>
          <button type="button" className="btn-secondary-sm" onClick={openLyricsEditor}>
            <FileText size={13} />
            <span>가사 편집</span>
          </button>
          {lyricsText && (
            <button type="button" className="btn-secondary-sm" onClick={handleCopyLyrics}>
              {copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{copied ? '복사됨' : '가사 복사'}</span>
            </button>
          )}
          <button
            type="button"
            className="btn-secondary-sm"
            onClick={() => {
              const el = document.getElementById('broadcast-live-screen')
              if (el?.requestFullscreen) el.requestFullscreen().catch(() => {})
            }}
            title="자막 화면만 전체화면 송출"
          >
            <Maximize2 size={13} />
            <span>송출 전체화면</span>
          </button>
        </div>
      </div>

      {/* Live 16:9 Stage Projection Preview */}
      <div
        id="broadcast-live-screen"
        className={`broadcast-screen ${blackout ? 'is-blackout' : ''}`}
        onClick={() => {
          if (blackout) {
            setBlackout(false)
            return
          }
          if (slideIdx < slides.length - 1) setSlideIdx((i) => i + 1)
          else if (songIndex < totalSongs - 1) onNextSong?.()
        }}
        title="클릭하면 다음 자막 슬라이드로 넘어갑니다"
      >
        {blackout ? (
          <span className="broadcast-blackout-hint">BLACKOUT (클릭 또는 B키로 복귀)</span>
        ) : activeSlide ? (
          <div className="broadcast-slide-text">{activeSlide}</div>
        ) : (
          <div className="broadcast-slide-title-card">
            <span className="broadcast-eyebrow">{contiTitle}</span>
            <strong>{song.title}</strong>
          </div>
        )}
      </div>

      {editingLyrics ? (
        <div className="role-lyrics-editor">
          <textarea
            rows={8}
            value={draftLyrics}
            onChange={(e) => setDraftLyrics(e.target.value)}
            placeholder="방송실 자막용 가사를 붙여넣으세요. 2줄 단위로 자동 슬라이드 분할됩니다."
          />
          <div className="role-editor-actions">
            <button type="button" className="btn-secondary-sm" onClick={() => setEditingLyrics(false)}>
              취소
            </button>
            <button type="button" className="btn-primary-sm" onClick={saveLyricsEditor}>
              슬라이드 적용
            </button>
          </div>
        </div>
      ) : slides.length > 0 ? (
        <div className="broadcast-slides-grid">
          {slides.map((txt, idx) => (
            <button
              key={idx}
              type="button"
              className={`broadcast-slide-card ${idx === slideIdx && !blackout ? 'active' : ''}`}
              onClick={() => {
                setBlackout(false)
                setSlideIdx(idx)
              }}
            >
              <span className="broadcast-slide-num">{idx + 1}</span>
              <span className="broadcast-slide-preview">{txt}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="role-empty-lyrics">
          <p>이 곡의 가사가 아직 없습니다. 가사를 붙여넣으면 2줄 단위 방송실 자막 슬라이드가 즉시 생성됩니다.</p>
          <button type="button" className="btn-primary-sm" onClick={openLyricsEditor}>
            <FileText size={14} /> 가사 붙여넣기
          </button>
        </div>
      )}

      <footer className="role-nav-footer">
        <button type="button" className="btn-secondary-sm" disabled={songIndex <= 0} onClick={onPrevSong}>
          <ChevronLeft size={15} /> 이전 곡
        </button>
        <div className="role-next-preview">
          슬라이드 {slides.length > 0 ? `${slideIdx + 1} / ${slides.length}` : '0 / 0'}
          {nextSong ? ` · 다음 곡: ${nextSong.title}` : ''}
        </div>
        <button
          type="button"
          className="btn-primary-sm"
          disabled={songIndex >= totalSongs - 1}
          onClick={onNextSong}
        >
          다음 곡 <ChevronRight size={15} />
        </button>
      </footer>
    </div>
  )
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Link2,
  Maximize2,
  Mic2,
  Minimize2,
  MonitorPlay,
  Moon,
  Sun,
  Type,
} from 'lucide-react'
import {
  buildProjectorUrl,
  createProjectorSender,
  PROJECTOR_THEMES,
} from '../utils/projectorBus'
import { enterNativeFullscreen, exitNativeFullscreen } from '../utils/fullscreen'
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
  contiId = 'default',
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
  const [vocalFullscreen, setVocalFullscreen] = useState(false)
  const [vocalFsControls, setVocalFsControls] = useState(true)
  const [vocalFsDark, setVocalFsDark] = useState(true)
  const [localLyricsMap, setLocalLyricsMap] = useState(() => readLocalLyricsMap())
  const [editingLyrics, setEditingLyrics] = useState(false)
  const [draftLyrics, setDraftLyrics] = useState('')
  const [slideIdx, setSlideIdx] = useState(0)
  const [blackout, setBlackout] = useState(false)
  const [showTitleCard, setShowTitleCard] = useState(false)
  const [projTheme, setProjTheme] = useState('black') // 'black' | 'worship-dark' | 'lower-third' | 'chroma'
  const [projFontScale, setProjFontScale] = useState(1)
  const [projectorLinked, setProjectorLinked] = useState(false)
  const [copiedType, setCopiedType] = useState('')

  const senderRef = useRef(null)
  const projectorWinRef = useRef(null)
  const vocalTouchStartRef = useRef(null)

  const lyricsText = useMemo(
    () => extractSongLyricsText(song, localLyricsMap[song?.id]),
    [song, localLyricsMap]
  )
  const slides = useMemo(() => splitToBroadcastSlides(lyricsText), [lyricsText])
  const activeSlide = slides[slideIdx] || ''

  const currentProjectionPayload = useMemo(
    () => ({
      songTitle: song?.title || '',
      contiTitle: contiTitle || '',
      slideText: activeSlide,
      slideIndex: slideIdx,
      totalSlides: slides.length,
      blackout,
      showTitleCard,
      theme: projTheme,
      fontScale: projFontScale,
    }),
    [song?.title, contiTitle, activeSlide, slideIdx, slides.length, blackout, showTitleCard, projTheme, projFontScale]
  )
  const latestPayloadRef = useRef(currentProjectionPayload)
  useEffect(() => {
    latestPayloadRef.current = currentProjectionPayload
  }, [currentProjectionPayload])

  // Reset slide index when active song changes (e.g. from Leader Follow or song nav)
  useEffect(() => {
    setSlideIdx(0)
    setBlackout(false)
    setShowTitleCard(false)
    setEditingLyrics(false)
  }, [song?.id])

  // Broadcast live state to dual-monitor / OBS projector window
  useEffect(() => {
    if (roleView !== 'broadcast') {
      senderRef.current?.dispose()
      senderRef.current = null
      return undefined
    }
    const sender = createProjectorSender(contiId || 'default')
    sender.onPingRequest(() => {
      setProjectorLinked(true)
      sender.publish(latestPayloadRef.current)
    })
    senderRef.current = sender
    sender.publish(latestPayloadRef.current)
    return () => {
      sender.dispose()
      if (senderRef.current === sender) senderRef.current = null
    }
  }, [roleView, contiId])

  useEffect(() => {
    if (roleView !== 'broadcast' || !senderRef.current) return
    senderRef.current.publish(currentProjectionPayload)
  }, [roleView, currentProjectionPayload])

  const stepNextSlide = useCallback(() => {
    if (blackout || showTitleCard) {
      setBlackout(false)
      setShowTitleCard(false)
      return
    }
    if (slideIdx < slides.length - 1) {
      setSlideIdx((i) => i + 1)
    } else if (songIndex < totalSongs - 1) {
      onNextSong?.()
    }
  }, [blackout, showTitleCard, slideIdx, slides.length, songIndex, totalSongs, onNextSong])

  const stepPrevSlide = useCallback(() => {
    if (blackout || showTitleCard) {
      setBlackout(false)
      setShowTitleCard(false)
      return
    }
    if (slideIdx > 0) {
      setSlideIdx((i) => i - 1)
    } else if (songIndex > 0) {
      onPrevSong?.()
    }
  }, [blackout, showTitleCard, slideIdx, songIndex, onPrevSong])

  // Keyboard shortcuts for broadcast desk: Arrows/Space step slides, B=Blackout, T=Title Card
  useEffect(() => {
    if (roleView !== 'broadcast' || editingLyrics) return undefined
    const onKey = (e) => {
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const lower = e.key.toLowerCase()
      if (lower === 'b') {
        e.preventDefault()
        setBlackout((v) => !v)
      } else if (lower === 't') {
        e.preventDefault()
        setBlackout(false)
        setShowTitleCard((v) => !v)
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') {
        if (e.key === ' ' && (tag === 'BUTTON' || tag === 'A')) return
        e.preventDefault()
        stepNextSlide()
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        stepPrevSlide()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [roleView, editingLyrics, stepNextSlide, stepPrevSlide])

  const enterVocalFullscreen = useCallback(() => {
    setShowSheetInVocal(false)
    setEditingLyrics(false)
    setVocalFsControls(true)
    setVocalFullscreen(true)
    enterNativeFullscreen()
  }, [])

  const exitVocalFullscreen = useCallback(() => {
    setVocalFullscreen(false)
    exitNativeFullscreen()
  }, [])

  useEffect(() => {
    if (roleView !== 'vocal' && vocalFullscreen) {
      setVocalFullscreen(false)
    }
  }, [roleView, vocalFullscreen])

  useEffect(() => {
    if (!vocalFullscreen) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        exitVocalFullscreen()
      } else if (e.key === 'ArrowRight' && songIndex < totalSongs - 1) {
        e.preventDefault()
        onNextSong?.()
      } else if (e.key === 'ArrowLeft' && songIndex > 0) {
        e.preventDefault()
        onPrevSong?.()
      } else if (e.key === '+' || e.key === '=') {
        setFontSize((s) => Math.min(52, s + 2))
      } else if (e.key === '-') {
        setFontSize((s) => Math.max(16, s - 2))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [vocalFullscreen, exitVocalFullscreen, songIndex, totalSongs, onNextSong, onPrevSong])

  if (!song) return null

  const openProjectorWindow = () => {
    const url = buildProjectorUrl(contiId || 'default')
    senderRef.current?.publish(latestPayloadRef.current)
    const win = window.open(
      url,
      'worshipbook-projector',
      'popup=yes,width=1280,height=720,menubar=no,toolbar=no,location=no,status=no'
    )
    if (win) {
      projectorWinRef.current = win
      setProjectorLinked(true)
      win.focus?.()
    }
  }

  const copyProjectorLink = async () => {
    const url = buildProjectorUrl(contiId || 'default')
    try {
      await navigator.clipboard.writeText(url)
      setCopiedType('projector-url')
      window.setTimeout(() => setCopiedType(''), 2000)
    } catch {
      // ignore
    }
  }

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
      setCopiedType('lyrics')
      window.setTimeout(() => setCopiedType(''), 1800)
    } catch {
      // ignore
    }
  }

  // ==================== VOCAL VIEW (가사 + 큰 Key + 송폼) ====================
  if (roleView === 'vocal') {
    const handleVocalTouchStart = (e) => {
      e.stopPropagation()
      if (e.touches.length !== 1) return
      vocalTouchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      }
    }

    const handleVocalTouchEnd = (e) => {
      e.stopPropagation()
      const start = vocalTouchStartRef.current
      vocalTouchStartRef.current = null
      if (!start || e.changedTouches.length !== 1) return
      const dx = e.changedTouches[0].clientX - start.x
      const dy = e.changedTouches[0].clientY - start.y
      if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        if (dx < 0 && songIndex < totalSongs - 1) onNextSong?.()
        else if (dx > 0 && songIndex > 0) onPrevSong?.()
      }
    }

    if (vocalFullscreen) {
      return (
        <div
          id="vocal-lyrics-fullscreen"
          className={`vocal-fs-overlay ${vocalFsDark ? 'is-dark' : 'is-light'} ${vocalFsControls ? 'controls-open' : 'controls-hidden'}`}
          onClick={(e) => {
            e.stopPropagation()
            setVocalFsControls((v) => !v)
          }}
          onTouchStart={handleVocalTouchStart}
          onTouchEnd={handleVocalTouchEnd}
        >
          {/* Always-reachable floating back pill so phone/iPad users can exit in 1 tap */}
          {!vocalFsControls && (
            <button
              id="btn-vocal-fs-back-mini"
              type="button"
              className="vocal-fs-mini-back"
              onClick={(e) => {
                e.stopPropagation()
                exitVocalFullscreen()
              }}
              aria-label="전체화면에서 돌아가기"
            >
              <ArrowLeft size={15} />
              <span>돌아가기</span>
            </button>
          )}

          {/* Top floating control bar (toggled by tapping lyrics) */}
          {vocalFsControls && (
            <header className="vocal-fs-topbar" onClick={(e) => e.stopPropagation()}>
              <button
                id="btn-vocal-fs-back"
                type="button"
                className="vocal-fs-back-btn"
                onClick={exitVocalFullscreen}
              >
                <ArrowLeft size={15} />
                <span>돌아가기</span>
              </button>
              <div className="vocal-fs-song-meta">
                <strong>{song.title}</strong>
                <span className="vocal-fs-key-pill">Key {song.key || '-'}</span>
                <span className="vocal-fs-count">
                  {songIndex + 1}/{totalSongs}
                </span>
              </div>
              <div className="vocal-fs-actions">
                <button
                  type="button"
                  className="vocal-fs-icon-btn"
                  onClick={() => setFontSize((s) => Math.max(16, s - 2))}
                  title="글자 작게"
                >
                  A-
                </button>
                <button
                  type="button"
                  className="vocal-fs-icon-btn"
                  onClick={() => setFontSize((s) => Math.min(52, s + 2))}
                  title="글자 크게"
                >
                  A+
                </button>
                <button
                  type="button"
                  className="vocal-fs-icon-btn"
                  onClick={() => setVocalFsDark((d) => !d)}
                  title={vocalFsDark ? '밝은 배경으로 전환' : '어두운 무대 배경으로 전환'}
                  aria-label="배경 테마 전환"
                >
                  {vocalFsDark ? <Sun size={15} /> : <Moon size={15} />}
                </button>
                <button
                  type="button"
                  className="vocal-fs-icon-btn"
                  onClick={exitVocalFullscreen}
                  title="전체화면 닫기 (ESC)"
                  aria-label="전체화면 닫기"
                >
                  <Minimize2 size={15} />
                </button>
              </div>
            </header>
          )}

          {/* Pure Centered Scrollable Lyrics Body */}
          <div className="vocal-fs-body">
            {lyricsText ? (
              <div className="vocal-fs-lyrics" style={{ fontSize: `${Math.max(fontSize, 22)}px` }}>
                {lyricsText}
              </div>
            ) : (
              <div className="vocal-fs-empty" onClick={(e) => e.stopPropagation()}>
                <p>이 곡에는 아직 텍스트 가사가 없습니다.</p>
                <div className="role-empty-actions">
                  <button
                    type="button"
                    className="btn-primary-sm"
                    onClick={() => {
                      exitVocalFullscreen()
                      openLyricsEditor()
                    }}
                  >
                    <FileText size={14} /> 가사 입력하기
                  </button>
                  <button type="button" className="btn-secondary-sm" onClick={exitVocalFullscreen}>
                    <ArrowLeft size={14} /> 돌아가기
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Song Nav Bar (toggled by tapping lyrics) */}
          {vocalFsControls && (
            <footer className="vocal-fs-bottombar" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="vocal-fs-nav-btn"
                disabled={songIndex <= 0}
                onClick={onPrevSong}
              >
                <ChevronLeft size={16} /> 이전 곡
              </button>
              <span className="vocal-fs-hint">화면을 탭하면 가사만 표시 · 좌우 스와이프 곡 이동</span>
              <button
                type="button"
                className="vocal-fs-nav-btn is-primary"
                disabled={songIndex >= totalSongs - 1}
                onClick={onNextSong}
              >
                다음 곡 <ChevronRight size={16} />
              </button>
            </footer>
          )}
        </div>
      )
    }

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
              id="btn-vocal-fullscreen"
              type="button"
              className="btn-primary-sm"
              onClick={enterVocalFullscreen}
              title="메뉴를 모두 숨기고 가사만 크게 전체화면으로 봅니다"
            >
              <Maximize2 size={13} />
              <span>가사만 전체화면</span>
            </button>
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
              onClick={() => setFontSize((s) => Math.min(52, s + 2))}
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

  // ==================== BROADCAST VIEW (듀얼 모니터 프로젝터 & OBS 실시간 송출) ====================
  return (
    <div className="role-panel role-broadcast-panel">
      <div className="role-broadcast-topbar">
        <div className="role-broadcast-title">
          <span className="role-badge is-broadcast">
            <MonitorPlay size={13} /> 방송실 송출 · {songIndex + 1}/{totalSongs}
          </span>
          <strong>
            {song.title} [{song.key || '-'}]
          </strong>
          {projectorLinked && <span className="broadcast-live-dot">● 송출 연결됨</span>}
        </div>
        <div className="role-broadcast-tools">
          <button
            id="btn-open-projector"
            type="button"
            className="btn-primary-sm"
            onClick={openProjectorWindow}
            title="프로젝터(보조 모니터)용 송출 전용 새 창 열기"
          >
            <ExternalLink size={14} />
            <span>송출 창 열기 (프로젝터)</span>
          </button>
          <button
            id="btn-copy-projector-url"
            type="button"
            className="btn-secondary-sm"
            onClick={copyProjectorLink}
            title="보조 PC 또는 OBS 브라우저 소스에 붙여넣을 송출 주소 복사"
          >
            {copiedType === 'projector-url' ? <Check size={13} /> : <Link2 size={13} />}
            <span>{copiedType === 'projector-url' ? '주소 복사됨 ✓' : 'OBS·보조PC 링크'}</span>
          </button>
        </div>
      </div>

      {/* Broadcast Control Strip: Blackout / Title / Theme / Size / Edit */}
      <div className="broadcast-control-strip">
        <button
          type="button"
          className={`btn-secondary-sm ${blackout ? 'is-blackout' : ''}`}
          onClick={() => setBlackout((b) => !b)}
          title="단축키 B: 프로젝터 블랙 화면"
        >
          <EyeOff size={13} />
          <span>{blackout ? '화면 복귀 (B)' : '블랙 화면 (B)'}</span>
        </button>
        <button
          type="button"
          className={`btn-secondary-sm ${showTitleCard && !blackout ? 'is-active-role' : ''}`}
          onClick={() => {
            setBlackout(false)
            setShowTitleCard((t) => !t)
          }}
          title="단축키 T: 곡 제목 화면만 송출"
        >
          <span>곡 제목 (T)</span>
        </button>
        <select
          className="broadcast-theme-select"
          value={projTheme}
          onChange={(e) => setProjTheme(e.target.value)}
          aria-label="송출 배경 테마"
        >
          {PROJECTOR_THEMES.map((t) => (
            <option key={t.id} value={t.id}>
              배경: {t.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn-secondary-sm"
          onClick={() => setProjFontScale((s) => Math.max(0.75, Number((s - 0.1).toFixed(2))))}
          title="송출 자막 작게"
        >
          <Type size={12} /> -
        </button>
        <button
          type="button"
          className="btn-secondary-sm"
          onClick={() => setProjFontScale((s) => Math.min(1.4, Number((s + 0.1).toFixed(2))))}
          title="송출 자막 크게"
        >
          <Type size={12} /> +
        </button>
        <button type="button" className="btn-secondary-sm" onClick={openLyricsEditor}>
          <FileText size={13} />
          <span>가사 편집</span>
        </button>
        {lyricsText && (
          <button type="button" className="btn-secondary-sm" onClick={handleCopyLyrics}>
            {copiedType === 'lyrics' ? <Check size={13} /> : <Copy size={13} />}
            <span>{copiedType === 'lyrics' ? '복사됨' : '가사 복사'}</span>
          </button>
        )}
      </div>

      {/* Live 16:9 Stage Projection Monitor Preview */}
      <div
        id="broadcast-live-screen"
        className={`broadcast-screen theme-${blackout ? 'black' : projTheme}`}
        onClick={stepNextSlide}
        title="클릭하거나 키보드 ←/→/Space로 다음 자막 슬라이드를 송출합니다"
      >
        {blackout ? (
          <span className="broadcast-blackout-hint">BLACKOUT · 송출 화면 검정 (B키로 복귀)</span>
        ) : showTitleCard || (!activeSlide && song.title) ? (
          <div className="broadcast-slide-title-card">
            <span className="broadcast-eyebrow">{contiTitle}</span>
            <strong>{song.title}</strong>
          </div>
        ) : (
          <div className="broadcast-slide-text" style={{ fontSize: `calc(clamp(20px, 3vw, 38px) * ${projFontScale})` }}>
            {activeSlide}
          </div>
        )}
      </div>

      <p className="broadcast-guide-hint">
        💡 <strong>송출 창 열기</strong>를 눌러 프로젝터(보조 모니터)로 옮긴 뒤 <strong>더블클릭</strong>하면 전체화면 송출됩니다. 키보드 <code>←</code>/<code>→</code>/<code>Space</code>로 슬라이드 이동, <code>B</code> 블랙 화면, <code>T</code> 곡 제목.
      </p>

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
              className={`broadcast-slide-card ${idx === slideIdx && !blackout && !showTitleCard ? 'active' : ''}`}
              onClick={() => {
                setBlackout(false)
                setShowTitleCard(false)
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

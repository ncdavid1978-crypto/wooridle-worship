import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BookMarked,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Loader2,
  Move,
  Presentation,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import {
  autoFindLyricsApi,
  autoFormatLyricsForPpt,
  buildLyricsSearchUrl,
  buildPresentationDeckModel,
  downloadLyricsTextFile,
  extractBuiltInLyricsFromSong,
  extractLyricsFromImageApi,
  formatContiLyricsText,
  generateLyricsPptxFile,
  getPptTheme,
  PPT_THEMES,
} from '../utils/lyricsPpt'
import { findCachedLyricsInLibrary } from '../utils/songLibrary'

const PPT_LAYOUT_STORAGE_KEY = 'worshipbook_ppt_layout_v1'
const DEFAULT_PPT_LAYOUT = {
  fontSize: 40,
  textXPercent: 50,
  textYPercent: 50,
  boxWidthPercent: 86,
  lineHeight: 1.4,
  textAlign: 'center',
  showLowerThirdBg: false,
}

function readSavedPptLayout() {
  try {
    const raw = window.localStorage.getItem(PPT_LAYOUT_STORAGE_KEY)
    if (!raw) return DEFAULT_PPT_LAYOUT
    const parsed = JSON.parse(raw)
    return {
      fontSize: Math.max(18, Math.min(72, Number(parsed.fontSize) || 40)),
      textXPercent: Math.max(15, Math.min(85, Number(parsed.textXPercent) || 50)),
      textYPercent: Math.max(12, Math.min(88, Number(parsed.textYPercent) || 50)),
      boxWidthPercent: Math.max(30, Math.min(96, Number(parsed.boxWidthPercent) || 86)),
      lineHeight: Math.max(1.05, Math.min(2.0, Number(parsed.lineHeight) || 1.4)),
      textAlign: ['left', 'center', 'right'].includes(parsed.textAlign)
        ? parsed.textAlign
        : 'center',
      showLowerThirdBg: Boolean(parsed.showLowerThirdBg),
    }
  } catch {
    return DEFAULT_PPT_LAYOUT
  }
}

export default function LyricsPptModal({
  isOpen,
  conti,
  librarySongs = [],
  onClose,
  onUpdateSong,
}) {
  const [activeTab, setActiveTab] = useState('lyrics') // 'lyrics' | 'ppt'
  const [lyricsMap, setLyricsMap] = useState({})
  const [cachedLoadedIds, setCachedLoadedIds] = useState(() => new Set())
  const [autoFoundIds, setAutoFoundIds] = useState(() => new Set())
  const [autoFindingIds, setAutoFindingIds] = useState(() => new Set())
  const [autoFindingBatch, setAutoFindingBatch] = useState(false)
  const [extractingIds, setExtractingIds] = useState(() => new Set())
  const [batchExtracting, setBatchExtracting] = useState(false)
  const autoSearchRunIdRef = useRef(0)
  const [statusNotice, setStatusNotice] = useState(null) // { type: 'info' | 'success' | 'error', text }
  const [copied, setCopied] = useState(false)
  const [generatingPpt, setGeneratingPpt] = useState(false)

  // Text Export Options
  const [includeContiHeader, setIncludeContiHeader] = useState(true)
  const [includeSongTitle, setIncludeSongTitle] = useState(true)
  const [includeSectionHeaders, setIncludeSectionHeaders] = useState(false)

  // PPT Options (detailed position & size persisted in localStorage)
  const initialLayout = useMemo(() => readSavedPptLayout(), [])
  const [themeId, setThemeId] = useState('worship-dark')
  const [aspectRatio, setAspectRatio] = useState('16:9')
  const [linesPerSlide, setLinesPerSlide] = useState(2)
  const [fontSize, setFontSize] = useState(initialLayout.fontSize)
  const [textXPercent, setTextXPercent] = useState(initialLayout.textXPercent)
  const [textYPercent, setTextYPercent] = useState(initialLayout.textYPercent)
  const [boxWidthPercent, setBoxWidthPercent] = useState(initialLayout.boxWidthPercent)
  const [lineHeight, setLineHeight] = useState(initialLayout.lineHeight)
  const [textAlign, setTextAlign] = useState(initialLayout.textAlign)
  const [showLowerThirdBg, setShowLowerThirdBg] = useState(initialLayout.showLowerThirdBg)
  const [includeCoverSlide, setIncludeCoverSlide] = useState(true)
  const [includeSongTitleSlide, setIncludeSongTitleSlide] = useState(true)
  const [blankBetweenSongs, setBlankBetweenSongs] = useState(true)
  const [showFooterMeta, setShowFooterMeta] = useState(true)
  const [includeSectionBadge, setIncludeSectionBadge] = useState(false)
  const [previewIdx, setPreviewIdx] = useState(0)
  const [isDraggingBox, setIsDraggingBox] = useState(false)
  const stageRef = useRef(null)
  const [stageWidthPx, setStageWidthPx] = useState(520)

  const textPosition =
    showLowerThirdBg && textYPercent >= 70
      ? 'bottom'
      : textYPercent <= 30
        ? 'top'
        : Math.abs(textYPercent - 50) <= 6 && Math.abs(textXPercent - 50) <= 4
          ? 'center'
          : 'custom'

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PPT_LAYOUT_STORAGE_KEY,
        JSON.stringify({
          fontSize,
          textXPercent,
          textYPercent,
          boxWidthPercent,
          lineHeight,
          textAlign,
          showLowerThirdBg,
        })
      )
    } catch {
      // ignore storage errors
    }
  }, [fontSize, textXPercent, textYPercent, boxWidthPercent, lineHeight, textAlign, showLowerThirdBg])

  useEffect(() => {
    if (!isOpen || activeTab !== 'ppt' || !stageRef.current) return undefined
    const el = stageRef.current
    const updateWidth = () => {
      const w = el.getBoundingClientRect().width
      if (w > 100) setStageWidthPx(w)
    }
    updateWidth()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(updateWidth)
    ro.observe(el)
    return () => ro.disconnect()
  }, [isOpen, activeTab, aspectRatio])

  const applyLayoutPreset = (preset) => {
    if (preset === 'center') {
      setTextXPercent(50)
      setTextYPercent(50)
      setBoxWidthPercent(86)
      setShowLowerThirdBg(false)
      setTextAlign('center')
    } else if (preset === 'bottom') {
      setTextXPercent(50)
      setTextYPercent(81)
      setBoxWidthPercent(88)
      setShowLowerThirdBg(true)
      setTextAlign('center')
    } else if (preset === 'top') {
      setTextXPercent(50)
      setTextYPercent(21)
      setBoxWidthPercent(86)
      setShowLowerThirdBg(false)
      setTextAlign('center')
    } else if (preset === 'reset') {
      setFontSize(DEFAULT_PPT_LAYOUT.fontSize)
      setTextXPercent(DEFAULT_PPT_LAYOUT.textXPercent)
      setTextYPercent(DEFAULT_PPT_LAYOUT.textYPercent)
      setBoxWidthPercent(DEFAULT_PPT_LAYOUT.boxWidthPercent)
      setLineHeight(DEFAULT_PPT_LAYOUT.lineHeight)
      setTextAlign(DEFAULT_PPT_LAYOUT.textAlign)
      setShowLowerThirdBg(DEFAULT_PPT_LAYOUT.showLowerThirdBg)
    }
  }

  const handleBoxPointerDown = (e) => {
    if (!stageRef.current) return
    e.preventDefault()
    const stageRect = stageRef.current.getBoundingClientRect()
    const startX = e.clientX
    const startY = e.clientY
    const origX = textXPercent
    const origY = textYPercent
    setIsDraggingBox(true)

    const onMove = (ev) => {
      const dxPct = ((ev.clientX - startX) / Math.max(1, stageRect.width)) * 100
      const dyPct = ((ev.clientY - startY) / Math.max(1, stageRect.height)) * 100
      setTextXPercent(Math.round(Math.max(15, Math.min(85, origX + dxPct))))
      setTextYPercent(Math.round(Math.max(12, Math.min(88, origY + dyPct))))
    }
    const onUp = () => {
      setIsDraggingBox(false)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const songs = useMemo(() => conti?.songs || [], [conti])

  // Initialize lyricsMap from each song's saved lyricsText / chordChart / vector sections,
  // auto-fill in 0ms from Team Sheet Library cache, AND automatically search public lyrics
  // first for any songs that are still empty!
  useEffect(() => {
    if (!isOpen || !conti) return undefined
    const runId = ++autoSearchRunIdRef.current
    const initial = {}
    const fromCache = new Set()
    const missingSongs = []
    for (const song of conti.songs || []) {
      const builtIn = extractBuiltInLyricsFromSong(song)
      if (builtIn) {
        initial[song.id] = builtIn
      } else {
        const cached = findCachedLyricsInLibrary(song, librarySongs)
        initial[song.id] = cached || ''
        if (cached) {
          fromCache.add(song.id)
        } else {
          missingSongs.push(song)
        }
      }
    }
    setLyricsMap(initial)
    setCachedLoadedIds(fromCache)
    setAutoFoundIds(new Set())
    setAutoFindingIds(new Set())
    setAutoFindingBatch(false)
    setCopied(false)
    setPreviewIdx(0)

    if (missingSongs.length === 0) {
      setStatusNotice(
        fromCache.size > 0
          ? {
              type: 'success',
              text: `내 악보 보관함에 저장되어 있던 ${fromCache.size}곡의 가사를 즉시 불러왔습니다!`,
            }
          : null
      )
      return undefined
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return undefined
    }

    // Automatically search public lyrics in parallel (up to 3 at a time)
    setAutoFindingBatch(true)
    setStatusNotice({
      type: 'info',
      text: `가사가 비어 있는 ${missingSongs.length}곡의 가사를 자동으로 찾아 채우는 중...`,
    })

    const queue = [...missingSongs]
    let foundCount = 0

    const worker = async () => {
      while (queue.length > 0 && autoSearchRunIdRef.current === runId) {
        const song = queue.shift()
        if (!song) break
        setAutoFindingIds((prev) => new Set(prev).add(song.id))
        try {
          const res = await autoFindLyricsApi(song)
          if (autoSearchRunIdRef.current !== runId) return
          if (res?.found && res.lyrics) {
            const formatted = autoFormatLyricsForPpt(res.lyrics, {
              maxCharsPerLine: 22,
              linesPerStanza: 2,
            })
            const finalLyrics = formatted || res.lyrics
            foundCount += 1
            setLyricsMap((prev) => {
              // Do not overwrite if the user started typing manually
              if (String(prev[song.id] || '').trim()) return prev
              return { ...prev, [song.id]: finalLyrics }
            })
            setAutoFoundIds((prev) => new Set(prev).add(song.id))
            if (onUpdateSong) {
              onUpdateSong(song.id, { lyricsText: finalLyrics })
            }
          }
        } finally {
          if (autoSearchRunIdRef.current === runId) {
            setAutoFindingIds((prev) => {
              const next = new Set(prev)
              next.delete(song.id)
              return next
            })
          }
        }
      }
    }

    const concurrency = Math.min(3, missingSongs.length)
    Promise.all(Array.from({ length: concurrency }, () => worker())).then(() => {
      if (autoSearchRunIdRef.current !== runId) return
      setAutoFindingBatch(false)
      if (foundCount > 0) {
        const remaining = missingSongs.length - foundCount
        setStatusNotice({
          type: 'success',
          text:
            remaining > 0
              ? `가사 ${foundCount}곡을 자동으로 찾아 2줄 정리까지 완료했습니다! (나머지 ${remaining}곡은 [이미지 가사 추출] 또는 [가사 검색]을 이용해 주세요)`
              : `비어 있던 ${foundCount}곡의 가사를 모두 자동으로 찾아 채웠습니다!`,
        })
      } else {
        setStatusNotice(
          fromCache.size > 0
            ? {
                type: 'info',
                text: `보관함 ${fromCache.size}곡은 불러왔습니다. 나머지 곡은 [이미지 가사 추출] 또는 [가사 검색]을 이용해 주세요.`,
              }
            : null
        )
      }
    })

    return () => {
      if (autoSearchRunIdRef.current === runId) {
        autoSearchRunIdRef.current += 1
      }
    }
  }, [isOpen, conti?.id])

  const imageSongsNeedingOcr = useMemo(
    () =>
      songs.filter(
        (s) =>
          (s.sheetType === 'image' || s.sheetType === 'smart-image' || s.imageUrl || s.originalImageUrl) &&
          !String(lyricsMap[s.id] || '').trim()
      ),
    [songs, lyricsMap]
  )

  const emptySongsForAutoFind = useMemo(
    () => songs.filter((s) => !String(lyricsMap[s.id] || '').trim()),
    [songs, lyricsMap]
  )

  const combinedText = useMemo(
    () =>
      formatContiLyricsText(conti, lyricsMap, {
        includeContiHeader,
        includeSongTitle,
        includeSectionHeaders,
      }),
    [conti, lyricsMap, includeContiHeader, includeSongTitle, includeSectionHeaders]
  )

  const pptOptions = useMemo(
    () => ({
      themeId,
      aspectRatio,
      linesPerSlide,
      fontSize,
      textPosition,
      textXPercent,
      textYPercent,
      boxWidthPercent,
      lineHeight,
      textAlign,
      showLowerThirdBg,
      includeCoverSlide,
      includeSongTitleSlide,
      blankBetweenSongs,
      showFooterMeta,
      includeSectionBadge,
    }),
    [
      themeId,
      aspectRatio,
      linesPerSlide,
      fontSize,
      textPosition,
      textXPercent,
      textYPercent,
      boxWidthPercent,
      lineHeight,
      textAlign,
      showLowerThirdBg,
      includeCoverSlide,
      includeSongTitleSlide,
      blankBetweenSongs,
      showFooterMeta,
      includeSectionBadge,
    ]
  )

  const deck = useMemo(
    () => buildPresentationDeckModel(conti, lyricsMap, pptOptions),
    [conti, lyricsMap, pptOptions]
  )

  const clampedPreviewIdx = Math.min(Math.max(0, previewIdx), Math.max(0, deck.length - 1))
  const currentSlide = deck[clampedPreviewIdx] || null
  const activeTheme = getPptTheme(themeId)
  // 1:1 WYSIWYG preview font scale matching PowerPoint pt -> slide width in inches (72 pt/in)
  const slideWidthPt = (aspectRatio === '4:3' ? 10 : 13.333) * 72
  const previewScale = stageWidthPx / slideWidthPt

  if (!isOpen || !conti) return null

  const handleLyricsChange = (songId, nextText) => {
    setLyricsMap((prev) => ({ ...prev, [songId]: nextText }))
    if (onUpdateSong) {
      onUpdateSong(songId, { lyricsText: nextText })
    }
  }

  const handleAutoFormatSong = (song) => {
    const raw = String(lyricsMap[song.id] || '').trim()
    if (!raw) {
      setStatusNotice({
        type: 'info',
        text: `"${song.title}" 입력창에 가사를 먼저 붙여넣거나 추출해 주세요.`,
      })
      return
    }
    const formatted = autoFormatLyricsForPpt(raw, { maxCharsPerLine: 22, linesPerStanza: 2 })
    handleLyricsChange(song.id, formatted)
    setStatusNotice({
      type: 'success',
      text: `"${song.title}" 가사를 PPT용 2줄 단위로 깔끔하게 정리했습니다!`,
    })
  }

  const handleAutoFindSingle = async (song) => {
    if (!song || autoFindingIds.has(song.id) || extractingIds.has(song.id)) return
    setAutoFindingIds((prev) => new Set(prev).add(song.id))
    setStatusNotice({
      type: 'info',
      text: `"${song.title}"의 가사를 자동으로 검색하고 있습니다...`,
    })
    try {
      const res = await autoFindLyricsApi(song)
      if (res?.found && res.lyrics) {
        const formatted = autoFormatLyricsForPpt(res.lyrics, {
          maxCharsPerLine: 22,
          linesPerStanza: 2,
        })
        handleLyricsChange(song.id, formatted || res.lyrics)
        setAutoFoundIds((prev) => new Set(prev).add(song.id))
        setStatusNotice({
          type: 'success',
          text: `"${song.title}" 가사를 자동으로 찾아 2줄 정리까지 마쳤습니다! (오타·반복 구간만 확인해 주세요)`,
        })
      } else {
        setStatusNotice({
          type: 'info',
          text: `"${song.title}"의 공개 가사를 찾지 못했습니다. [이미지 가사 추출] 또는 [가사 검색]을 이용해 주세요.`,
        })
      }
    } finally {
      setAutoFindingIds((prev) => {
        const next = new Set(prev)
        next.delete(song.id)
        return next
      })
    }
  }

  const handleAutoFindMissing = async () => {
    if (autoFindingBatch || emptySongsForAutoFind.length === 0) return
    setAutoFindingBatch(true)
    const queue = [...emptySongsForAutoFind]
    const total = queue.length
    let foundCount = 0
    setStatusNotice({
      type: 'info',
      text: `빈 곡 ${total}곡의 가사를 자동으로 찾고 있습니다...`,
    })

    const worker = async () => {
      while (queue.length > 0) {
        const song = queue.shift()
        if (!song) break
        setAutoFindingIds((prev) => new Set(prev).add(song.id))
        try {
          const res = await autoFindLyricsApi(song)
          if (res?.found && res.lyrics) {
            const formatted = autoFormatLyricsForPpt(res.lyrics, {
              maxCharsPerLine: 22,
              linesPerStanza: 2,
            })
            handleLyricsChange(song.id, formatted || res.lyrics)
            setAutoFoundIds((prev) => new Set(prev).add(song.id))
            foundCount += 1
          }
        } finally {
          setAutoFindingIds((prev) => {
            const next = new Set(prev)
            next.delete(song.id)
            return next
          })
        }
      }
    }

    await Promise.all(Array.from({ length: Math.min(3, total) }, () => worker()))
    setAutoFindingBatch(false)
    setStatusNotice(
      foundCount > 0
        ? {
            type: 'success',
            text: `${foundCount}곡의 가사를 자동으로 찾아 채웠습니다!`,
          }
        : {
            type: 'info',
            text: '공개 가사 데이터베이스에서 일치하는 곡을 찾지 못했습니다. [이미지 가사 추출] 또는 [가사 검색]을 이용해 주세요.',
          }
    )
  }

  const handleExtractSingleImage = async (song) => {
    if (!song || extractingIds.has(song.id)) return
    setExtractingIds((prev) => new Set(prev).add(song.id))
    setStatusNotice({ type: 'info', text: `"${song.title}" 악보 이미지에서 고속으로 가사를 추출하고 있습니다...` })
    try {
      const res = await extractLyricsFromImageApi(song)
      const text = res.lyrics || ''
      handleLyricsChange(song.id, text)
      setStatusNotice({
        type: 'success',
        text: `"${song.title}" 가사 추출 완료! (내 악보 보관함에도 자동 저장되어 다음엔 0초로 불러옵니다)`,
      })
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err.message || `"${song.title}" 가사를 추출하지 못했습니다.`,
      })
    } finally {
      setExtractingIds((prev) => {
        const next = new Set(prev)
        next.delete(song.id)
        return next
      })
    }
  }

  // Parallel batch extraction (up to 3 songs simultaneously for 3x faster multi-song OCR!)
  const handleExtractAllImages = async () => {
    if (batchExtracting || imageSongsNeedingOcr.length === 0) return
    setBatchExtracting(true)
    const queue = [...imageSongsNeedingOcr]
    const total = queue.length
    let completed = 0
    let okCount = 0
    let lastErr = ''
    let abortAll = false

    setStatusNotice({
      type: 'info',
      text: `이미지 악보 ${total}곡을 동시에 고속 가사 추출 중... (0/${total})`,
    })

    const worker = async () => {
      while (queue.length > 0 && !abortAll) {
        const song = queue.shift()
        if (!song) break
        setExtractingIds((prev) => new Set(prev).add(song.id))
        try {
          const res = await extractLyricsFromImageApi(song)
          if (res.lyrics) {
            handleLyricsChange(song.id, res.lyrics)
            okCount += 1
          }
        } catch (err) {
          lastErr = err.message || lastErr
          if (err.needsApiKey) {
            abortAll = true
          }
        } finally {
          completed += 1
          setExtractingIds((prev) => {
            const next = new Set(prev)
            next.delete(song.id)
            return next
          })
          if (!abortAll && completed < total) {
            setStatusNotice({
              type: 'info',
              text: `이미지 악보 고속 가사 추출 중... (${completed}/${total} 완료)`,
            })
          }
        }
      }
    }

    const concurrency = Math.min(3, total)
    await Promise.all(Array.from({ length: concurrency }, () => worker()))

    setBatchExtracting(false)
    if (okCount > 0 && !lastErr) {
      setStatusNotice({
        type: 'success',
        text: `이미지 악보 ${okCount}곡의 가사를 모두 추출했습니다! (보관함에 자동 저장됨)`,
      })
    } else if (okCount > 0 && lastErr) {
      setStatusNotice({ type: 'info', text: `${okCount}곡 추출 완료 (일부 오류: ${lastErr})` })
    } else if (lastErr) {
      setStatusNotice({ type: 'error', text: lastErr })
    }
  }

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(combinedText)
      setCopied(true)
      setStatusNotice({ type: 'success', text: '콘티 전체 가사를 클립보드에 복사했습니다! 카카오톡·문서에 바로 붙여넣으세요.' })
      setTimeout(() => setCopied(false), 2200)
    } catch {
      setStatusNotice({ type: 'error', text: '클립보드 복사에 실패했습니다. TXT 파일 저장을 이용해 주세요.' })
    }
  }

  const handleDownloadTxt = () => {
    const fileName = downloadLyricsTextFile(conti, combinedText)
    setStatusNotice({ type: 'success', text: `"${fileName}" 가사 텍스트 파일이 저장되었습니다.` })
  }

  const handleGeneratePpt = async () => {
    if (generatingPpt) return
    setGeneratingPpt(true)
    setStatusNotice({ type: 'info', text: `PPT 슬라이드(${deck.length}장)를 생성하고 있습니다...` })
    try {
      const result = await generateLyricsPptxFile(conti, lyricsMap, pptOptions)
      setStatusNotice({
        type: 'success',
        text: `PPT 생성 완료! "${result.fileName}" (총 ${result.slideCount}장) 다운로드가 시작되었습니다.`,
      })
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err.message || 'PPT 생성 중 오류가 발생했습니다.',
      })
    } finally {
      setGeneratingPpt(false)
    }
  }

  const filledSongsCount = songs.filter((s) => String(lyricsMap[s.id] || '').trim().length > 0).length

  return (
    <div className="modal-backdrop no-print" onClick={onClose}>
      <div
        className="modal-panel lyrics-ppt-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lyrics-ppt-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-title-group">
            <Presentation size={20} />
            <div>
              <h2 id="lyrics-ppt-title">콘티 가사 추출 · 자동 PPT 생성</h2>
              <p>
                {conti.title} · 총 {songs.length}곡 중 {filledSongsCount}곡 가사 준비됨 · PPT {deck.length}장
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="lyrics-ppt-tabs" role="tablist">
          <button
            id="tab-lyrics-text"
            type="button"
            role="tab"
            aria-selected={activeTab === 'lyrics'}
            className={activeTab === 'lyrics' ? 'active' : ''}
            onClick={() => setActiveTab('lyrics')}
          >
            <FileText size={15} />
            <span>1. 가사 추출 · 텍스트 ({filledSongsCount}/{songs.length})</span>
          </button>
          <button
            id="tab-lyrics-ppt"
            type="button"
            role="tab"
            aria-selected={activeTab === 'ppt'}
            className={activeTab === 'ppt' ? 'active' : ''}
            onClick={() => setActiveTab('ppt')}
          >
            <Presentation size={15} />
            <span>2. 자동 PPT 설정 · 미리보기 ({deck.length}장)</span>
          </button>
        </div>

        {statusNotice && (
          <div className={`lyrics-status-banner is-${statusNotice.type}`} role="status">
            <span>{statusNotice.text}</span>
            <button type="button" onClick={() => setStatusNotice(null)} aria-label="알림 닫기">
              <X size={14} />
            </button>
          </div>
        )}

        <div className="lyrics-ppt-body">
          {activeTab === 'lyrics' ? (
            <div className="lyrics-workspace-grid">
              {/* Left: Per-Song Lyrics Cards */}
              <div className="lyrics-songs-col">
                <div className="lyrics-col-head">
                  <strong>곡별 가사 편집 (빈 줄 = 다음 슬라이드)</strong>
                  <div className="lyrics-col-head-actions">
                    {emptySongsForAutoFind.length > 0 && (
                      <button
                        id="btn-auto-find-all-lyrics"
                        type="button"
                        className="btn-extract-lyrics-cta is-autofind"
                        disabled={autoFindingBatch || batchExtracting}
                        onClick={handleAutoFindMissing}
                        title="곡 제목으로 공개 찬양 가사를 먼저 자동 검색해 빈 칸을 채웁니다"
                      >
                        {autoFindingBatch ? <Loader2 size={13} className="spin" /> : <Search size={13} />}
                        <span>
                          {autoFindingBatch
                            ? '자동 찾는 중...'
                            : `가사 자동 찾기 (${emptySongsForAutoFind.length}곡)`}
                        </span>
                      </button>
                    )}
                    {imageSongsNeedingOcr.length > 0 && (
                      <button
                        id="btn-extract-all-lyrics"
                        type="button"
                        className="btn-extract-lyrics-cta"
                        disabled={batchExtracting || autoFindingBatch}
                        onClick={handleExtractAllImages}
                      >
                        {batchExtracting ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
                        <span>
                          {batchExtracting
                            ? '가사 추출 중...'
                            : `이미지 악보 가사 추출 (${imageSongsNeedingOcr.length}곡)`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {songs.length === 0 ? (
                  <div className="lyrics-empty-box">콘티에 추가된 곡이 없습니다. 먼저 곡을 추가해 주세요.</div>
                ) : (
                  <div className="lyrics-song-cards">
                    {songs.map((song, idx) => {
                      const val = lyricsMap[song.id] ?? ''
                      const isImage = Boolean(
                        song.sheetType === 'image' || song.sheetType === 'smart-image' || song.imageUrl || song.originalImageUrl
                      )
                      const isBusy = extractingIds.has(song.id)
                      const isFinding = autoFindingIds.has(song.id)
                      const isCached = cachedLoadedIds.has(song.id)
                      const isAutoFound = autoFoundIds.has(song.id)
                      return (
                        <div key={song.id} className="lyrics-song-card">
                          <div className="lyrics-song-card-head">
                            <div className="lyrics-song-title-wrap">
                              <span className="lyrics-song-num">{String(idx + 1).padStart(2, '0')}</span>
                              <strong>{song.title}</strong>
                              {song.key && <span className="lyrics-song-key">{song.key}</span>}
                              {isCached && (
                                <span className="lyrics-cached-chip" title="내 악보 보관함에서 즉시 불러온 가사">
                                  <BookMarked size={10} />
                                  <span>보관함</span>
                                </span>
                              )}
                              {isAutoFound && !isCached && (
                                <span className="lyrics-cached-chip is-autofound" title="곡 제목으로 자동 검색해 채운 가사">
                                  <Sparkles size={10} />
                                  <span>자동 검색</span>
                                </span>
                              )}
                            </div>
                            <div className="lyrics-song-card-actions">
                              <button
                                type="button"
                                className="lyrics-mini-tool-btn is-autofind"
                                disabled={isFinding || isBusy || autoFindingBatch}
                                onClick={() => handleAutoFindSingle(song)}
                                title="곡 제목으로 공개 가사를 자동으로 찾아 입력창에 채웁니다"
                              >
                                {isFinding ? <Loader2 size={12} className="spin" /> : <Search size={12} />}
                                <span>{isFinding ? '찾는 중...' : '자동 찾기'}</span>
                              </button>
                              <a
                                href={buildLyricsSearchUrl(song.title, song.artist)}
                                target="_blank"
                                rel="noreferrer"
                                className="lyrics-mini-tool-btn"
                                title="네이버에서 오타 없는 원곡 가사 바로 찾기"
                              >
                                <Search size={12} />
                                <span>네이버</span>
                              </a>
                              {val.trim() && (
                                <button
                                  type="button"
                                  className="lyrics-mini-tool-btn is-format"
                                  onClick={() => handleAutoFormatSong(song)}
                                  title="붙여넣은 가사를 방송실 PPT용 2줄 단위로 자동 줄바꿈 정리합니다"
                                >
                                  <AlignLeft size={12} />
                                  <span>2줄 정리</span>
                                </button>
                              )}
                              {isImage && (
                                <button
                                  type="button"
                                  className="lyrics-mini-extract-btn"
                                  disabled={isBusy || isFinding || batchExtracting}
                                  onClick={() => handleExtractSingleImage(song)}
                                  title="첨부된 악보 이미지에서 고속으로 가사만 읽어옵니다"
                                >
                                  {isBusy ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />}
                                  <span>{isBusy ? '추출 중...' : val.trim() ? '다시 추출' : '이미지 가사 추출'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                          <textarea
                            rows={5}
                            value={val}
                            onChange={(e) => handleLyricsChange(song.id, e.target.value)}
                            placeholder={
                              isImage
                                ? '[가사 검색]에서 복사해 붙여넣거나 [이미지 가사 추출]을 누르세요.\n붙여넣은 뒤 [2줄 정리]를 누르면 PPT 슬라이드가 자동으로 깔끔하게 나뉩니다.'
                                : '가사를 자유롭게 수정하거나 [2줄 정리]로 PPT 줄바꿈을 자동 정리할 수 있습니다.'
                            }
                          />
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Right: Combined Plain Text Preview */}
              <div className="lyrics-text-col">
                <div className="lyrics-col-head">
                  <strong>추출된 전체 가사 텍스트</strong>
                  <div className="lyrics-text-checks">
                    <label>
                      <input
                        type="checkbox"
                        checked={includeContiHeader}
                        onChange={(e) => setIncludeContiHeader(e.target.checked)}
                      />
                      <span>콘티 제목</span>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={includeSongTitle}
                        onChange={(e) => setIncludeSongTitle(e.target.checked)}
                      />
                      <span>곡명</span>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={includeSectionHeaders}
                        onChange={(e) => setIncludeSectionHeaders(e.target.checked)}
                      />
                      <span>구간 표기</span>
                    </label>
                  </div>
                </div>
                <textarea
                  id="lyrics-combined-preview"
                  className="lyrics-combined-textarea"
                  readOnly
                  value={combinedText}
                />
              </div>
            </div>
          ) : (
            <div className="ppt-workspace-grid">
              {/* Live Slide Preview */}
              <div className="ppt-preview-col">
                <div className="lyrics-col-head">
                  <strong>슬라이드 실시간 미리보기</strong>
                  <div className="ppt-slide-nav">
                    <button
                      type="button"
                      className="icon-btn-subtle"
                      disabled={clampedPreviewIdx <= 0}
                      onClick={() => setPreviewIdx((i) => Math.max(0, i - 1))}
                      aria-label="이전 슬라이드"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span>
                      {deck.length > 0 ? clampedPreviewIdx + 1 : 0} / {deck.length}
                    </span>
                    <button
                      type="button"
                      className="icon-btn-subtle"
                      disabled={clampedPreviewIdx >= deck.length - 1}
                      onClick={() => setPreviewIdx((i) => Math.min(deck.length - 1, i + 1))}
                      aria-label="다음 슬라이드"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>

                <div
                  ref={stageRef}
                  className={`ppt-slide-stage ${aspectRatio === '4:3' ? 'ratio-4x3' : 'ratio-16x9'}`}
                  style={{
                    background: activeTheme.bgCss,
                    color: activeTheme.textCss,
                  }}
                >
                  {!currentSlide ? (
                    <div className="ppt-slide-empty">표시할 슬라이드가 없습니다.</div>
                  ) : currentSlide.type === 'blank' ? (
                    <div className="ppt-slide-blank-hint" style={{ color: activeTheme.mutedCss }}>
                      곡 사이 암전(빈 화면) 슬라이드
                    </div>
                  ) : currentSlide.type === 'cover' ? (
                    <div className="ppt-slide-cover">
                      <span className="ppt-accent-bar" style={{ background: activeTheme.accentCss }} />
                      <h3>{currentSlide.title}</h3>
                      {(currentSlide.date || currentSlide.leader) && (
                        <p className="ppt-cover-meta" style={{ color: activeTheme.mutedCss }}>
                          {[currentSlide.date, currentSlide.leader].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      <ul className="ppt-cover-songs">
                        {currentSlide.songTitles.slice(0, 6).map((t, i) => (
                          <li key={i}>{t}</li>
                        ))}
                      </ul>
                    </div>
                  ) : currentSlide.type === 'song-title' ? (
                    <div className="ppt-slide-songtitle">
                      <span className="ppt-song-eyebrow" style={{ color: activeTheme.accentCss }}>
                        WORSHIP {String(currentSlide.songIndex).padStart(2, '0')} /{' '}
                        {String(currentSlide.totalSongs).padStart(2, '0')}
                      </span>
                      <h3>{currentSlide.title}</h3>
                      <span className="ppt-accent-bar center" style={{ background: activeTheme.accentCss }} />
                      <p style={{ color: activeTheme.mutedCss }}>
                        {[currentSlide.subtitle, currentSlide.songKey ? `Key ${currentSlide.songKey}` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  ) : (
                    <div className="ppt-slide-lyric is-custom-layout">
                      {currentSlide.section && (
                        <span className="ppt-lyric-sec-tag" style={{ color: activeTheme.accentCss }}>
                          {currentSlide.section}
                        </span>
                      )}

                      {showLowerThirdBg && (
                        <div
                          className="ppt-lyric-strip-bg"
                          style={{
                            top: `${textYPercent}%`,
                            background: activeTheme.dark
                              ? 'rgba(0, 0, 0, 0.72)'
                              : 'rgba(239, 234, 224, 0.85)',
                            height: `${Math.max(
                              16,
                              Math.min(
                                88,
                                (((currentSlide.lines?.length || 2) *
                                  fontSize *
                                  lineHeight *
                                  previewScale) /
                                  Math.max(1, stageWidthPx * (aspectRatio === '4:3' ? 0.75 : 0.5625))) *
                                  100 +
                                  10
                              )
                            )}%`,
                          }}
                          aria-hidden="true"
                        />
                      )}

                      <div
                        className={`ppt-lyric-text-box is-draggable ${isDraggingBox ? 'is-dragging' : ''}`}
                        onPointerDown={handleBoxPointerDown}
                        title="드래그해서 가사 위치를 직접 이동할 수 있습니다"
                        style={{
                          left: `${textXPercent}%`,
                          top: `${textYPercent}%`,
                          width: `${boxWidthPercent}%`,
                          fontSize: `${Math.max(10, fontSize * previewScale)}px`,
                          lineHeight,
                          textAlign,
                          textShadow: activeTheme.dark ? '0 2px 8px rgba(0,0,0,0.65)' : 'none',
                        }}
                      >
                        {(currentSlide.lines || []).map((line, lIdx) => (
                          <div key={lIdx}>{line}</div>
                        ))}
                      </div>

                      {showFooterMeta && (
                        <div className="ppt-slide-footer" style={{ color: activeTheme.mutedCss }}>
                          <span>{currentSlide.songTitle}</span>
                          <span>
                            {currentSlide.slideInSong} / {currentSlide.totalInSong}
                          </span>
                        </div>
                      )}

                      <span className="ppt-drag-hint-pill" aria-hidden="true">
                        <Move size={11} />
                        <span>드래그로 위치 이동 ({textXPercent}%, {textYPercent}%)</span>
                      </span>
                    </div>
                  )}
                </div>

                {/* Quick Slide Jump Pills */}
                <div className="ppt-slide-thumbs">
                  {deck.map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`ppt-thumb-pill ${idx === clampedPreviewIdx ? 'active' : ''}`}
                      onClick={() => setPreviewIdx(idx)}
                    >
                      {s.type === 'cover'
                        ? '표지'
                        : s.type === 'song-title'
                          ? `${s.songIndex}. 제목`
                          : s.type === 'blank'
                            ? '암전'
                            : `${s.songIndex}-${s.slideInSong}`}
                    </button>
                  ))}
                </div>
              </div>

              {/* PPT Style & Layout Controls */}
              <div className="ppt-settings-col">
                <div className="ppt-setting-group">
                  <span className="ppt-setting-label">배경 테마</span>
                  <div className="ppt-theme-grid">
                    {PPT_THEMES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`ppt-theme-card ${themeId === t.id ? 'active' : ''}`}
                        onClick={() => setThemeId(t.id)}
                      >
                        <span
                          className="ppt-theme-swatch"
                          style={{ background: t.bgCss, color: t.textCss, borderColor: t.accentCss }}
                        >
                          가사
                        </span>
                        <strong>{t.label}</strong>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="ppt-setting-row">
                  <div className="ppt-setting-group">
                    <span className="ppt-setting-label">슬라이드당 줄 수</span>
                    <div className="ppt-seg-btns">
                      {[
                        { val: 2, label: '2줄 (추천)' },
                        { val: 3, label: '3줄' },
                        { val: 4, label: '4줄' },
                        { val: 'blank', label: '빈 줄 기준' },
                      ].map((opt) => (
                        <button
                          key={String(opt.val)}
                          type="button"
                          className={linesPerSlide === opt.val ? 'active' : ''}
                          onClick={() => {
                            setLinesPerSlide(opt.val)
                            setPreviewIdx(0)
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="ppt-setting-group">
                  <div className="ppt-setting-head-row">
                    <span className="ppt-setting-label">자막 위치 프리셋</span>
                    <button
                      type="button"
                      className="ppt-reset-btn"
                      onClick={() => applyLayoutPreset('reset')}
                      title="가사 위치와 크기를 기본값으로 초기화합니다"
                    >
                      <RotateCcw size={12} />
                      <span>초기화</span>
                    </button>
                  </div>
                  <div className="ppt-seg-btns">
                    <button
                      type="button"
                      className={textPosition === 'center' ? 'active' : ''}
                      onClick={() => applyLayoutPreset('center')}
                    >
                      가운데
                    </button>
                    <button
                      type="button"
                      className={textPosition === 'bottom' ? 'active' : ''}
                      onClick={() => applyLayoutPreset('bottom')}
                    >
                      하단 자막 (라이브)
                    </button>
                    <button
                      type="button"
                      className={textPosition === 'top' ? 'active' : ''}
                      onClick={() => applyLayoutPreset('top')}
                    >
                      상단 자막
                    </button>
                  </div>
                </div>

                {/* Granular Sliders: Font Size, Y, X, Box Width, Line Height */}
                <div className="ppt-detail-sliders">
                  <div className="ppt-slider-row">
                    <div className="ppt-slider-head">
                      <label htmlFor="slider-ppt-font">글자 크기</label>
                      <div className="ppt-slider-value-wrap">
                        <button
                          type="button"
                          className="ppt-nudge-btn"
                          onClick={() => setFontSize((v) => Math.max(18, v - 1))}
                          aria-label="글자 크기 1pt 줄이기"
                        >
                          -
                        </button>
                        <strong>{fontSize} pt</strong>
                        <button
                          type="button"
                          className="ppt-nudge-btn"
                          onClick={() => setFontSize((v) => Math.min(72, v + 1))}
                          aria-label="글자 크기 1pt 키우기"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <input
                      id="slider-ppt-font"
                      type="range"
                      min={18}
                      max={72}
                      step={1}
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                    />
                  </div>

                  <div className="ppt-slider-grid-2">
                    <div className="ppt-slider-row">
                      <div className="ppt-slider-head">
                        <label htmlFor="slider-ppt-y">세로 위치 (Y)</label>
                        <strong>{textYPercent}%</strong>
                      </div>
                      <input
                        id="slider-ppt-y"
                        type="range"
                        min={12}
                        max={88}
                        step={1}
                        value={textYPercent}
                        onChange={(e) => setTextYPercent(Number(e.target.value))}
                      />
                    </div>

                    <div className="ppt-slider-row">
                      <div className="ppt-slider-head">
                        <label htmlFor="slider-ppt-x">가로 위치 (X)</label>
                        <strong>{textXPercent}%</strong>
                      </div>
                      <input
                        id="slider-ppt-x"
                        type="range"
                        min={15}
                        max={85}
                        step={1}
                        value={textXPercent}
                        onChange={(e) => setTextXPercent(Number(e.target.value))}
                      />
                    </div>

                    <div className="ppt-slider-row">
                      <div className="ppt-slider-head">
                        <label htmlFor="slider-ppt-width">상자 너비</label>
                        <strong>{boxWidthPercent}%</strong>
                      </div>
                      <input
                        id="slider-ppt-width"
                        type="range"
                        min={30}
                        max={96}
                        step={1}
                        value={boxWidthPercent}
                        onChange={(e) => setBoxWidthPercent(Number(e.target.value))}
                      />
                    </div>

                    <div className="ppt-slider-row">
                      <div className="ppt-slider-head">
                        <label htmlFor="slider-ppt-lh">줄 간격</label>
                        <strong>{lineHeight.toFixed(2)}</strong>
                      </div>
                      <input
                        id="slider-ppt-lh"
                        type="range"
                        min={1.05}
                        max={2.0}
                        step={0.05}
                        value={lineHeight}
                        onChange={(e) => setLineHeight(Number(e.target.value))}
                      />
                    </div>
                  </div>
                </div>

                <div className="ppt-setting-row two-col">
                  <div className="ppt-setting-group">
                    <span className="ppt-setting-label">가로 정렬</span>
                    <div className="ppt-seg-btns">
                      <button
                        type="button"
                        className={textAlign === 'left' ? 'active' : ''}
                        onClick={() => setTextAlign('left')}
                        aria-label="왼쪽 정렬"
                      >
                        <AlignLeft size={14} />
                      </button>
                      <button
                        type="button"
                        className={textAlign === 'center' ? 'active' : ''}
                        onClick={() => setTextAlign('center')}
                        aria-label="가운데 정렬"
                      >
                        <AlignCenter size={14} />
                      </button>
                      <button
                        type="button"
                        className={textAlign === 'right' ? 'active' : ''}
                        onClick={() => setTextAlign('right')}
                        aria-label="오른쪽 정렬"
                      >
                        <AlignRight size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="ppt-setting-group">
                    <span className="ppt-setting-label">화면 비율</span>
                    <div className="ppt-seg-btns">
                      {['16:9', '4:3'].map((ratio) => (
                        <button
                          key={ratio}
                          type="button"
                          className={aspectRatio === ratio ? 'active' : ''}
                          onClick={() => setAspectRatio(ratio)}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="ppt-setting-group">
                  <label className="ppt-bar-toggle">
                    <input
                      type="checkbox"
                      checked={showLowerThirdBg}
                      onChange={(e) => setShowLowerThirdBg(e.target.checked)}
                    />
                    <span>가사 뒤 반투명 배경 띠 표시 (영상·라이브 자막용)</span>
                  </label>
                </div>

                <div className="ppt-setting-group">
                  <span className="ppt-setting-label">슬라이드 구성</span>
                  <div className="ppt-checkbox-grid">
                    <label>
                      <input
                        type="checkbox"
                        checked={includeCoverSlide}
                        onChange={(e) => {
                          setIncludeCoverSlide(e.target.checked)
                          setPreviewIdx(0)
                        }}
                      />
                      <span>콘티 표지 슬라이드</span>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={includeSongTitleSlide}
                        onChange={(e) => {
                          setIncludeSongTitleSlide(e.target.checked)
                          setPreviewIdx(0)
                        }}
                      />
                      <span>곡 시작 제목 슬라이드</span>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={blankBetweenSongs}
                        onChange={(e) => setBlankBetweenSongs(e.target.checked)}
                      />
                      <span>곡 사이 암전(빈 화면)</span>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={showFooterMeta}
                        onChange={(e) => setShowFooterMeta(e.target.checked)}
                      />
                      <span>하단 곡명 · 쪽수 표시</span>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={includeSectionBadge}
                        onChange={(e) => setIncludeSectionBadge(e.target.checked)}
                      />
                      <span>좌상단 구간(Verse/Chorus)</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Unified Action Footer */}
        <div className="modal-footer-actions lyrics-ppt-footer">
          <div className="lyrics-footer-left">
            <button id="btn-copy-lyrics-text" type="button" className="btn-secondary" onClick={handleCopyText}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              <span>{copied ? '복사 완료!' : '가사 텍스트 복사'}</span>
            </button>
            <button id="btn-download-lyrics-txt" type="button" className="btn-secondary" onClick={handleDownloadTxt}>
              <Download size={15} />
              <span>TXT 저장</span>
            </button>
          </div>
          <div className="lyrics-footer-right">
            <button
              id="btn-download-lyrics-ppt"
              type="button"
              className="btn-primary btn-ppt-download"
              disabled={generatingPpt || deck.length === 0}
              onClick={handleGeneratePpt}
            >
              {generatingPpt ? <Loader2 size={15} className="spin" /> : <Presentation size={15} />}
              <span>{generatingPpt ? 'PPT 생성 중...' : `PPT 자동 생성 (${deck.length}장)`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

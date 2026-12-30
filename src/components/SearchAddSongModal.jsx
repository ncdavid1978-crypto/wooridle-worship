import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Calendar,
  Check,
  CheckSquare,
  ClipboardPaste,
  FileMusic,
  FileText,
  FolderHeart,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Maximize2,
  Music2,
  Plus,
  Search,
  Sparkles,
  Upload,
  Wifi,
  X,
  CirclePlay,
  ZoomIn,
} from 'lucide-react'
import SheetMusicRenderer from './SheetMusicRenderer'
import { createBlankSong, WORSHIP_CATALOG } from '../data/worshipCatalog'
import {
  cloneLibrarySongForConti,
  formatLastUsedLabel,
  LIBRARY_SORT_OPTIONS,
  sortLibrarySongs,
} from '../utils/songLibrary'
import { buildApiUrl } from '../utils/supabaseClient'
import { MUSICAL_KEYS } from '../utils/transpose'
import { normalizeYoutubeUrl } from '../utils/youtube'

const SEARCH_STYLES = ['악보', '코드 악보', '단선 악보', '피아노 악보']

const QUICK_SEARCH_CHIPS = [
  '주 은혜임을',
  '예수 늘 함께 하시네',
  '성령이 오셨네',
  '감사함으로',
  '나의 가장 낮은 마음',
  '주의 자비가 내려와',
]

const SAMPLE_CHORD_CHART = `Verse 1
[G]주 은혜 [D/F#]임을 [Em7]나는 알 [Bm7]았네
[C]내 삶의 [G/B]모든 것 [Am7]주님의 [D7]선물이라

Chorus
[G]할렐루 [D/F#]야 주 [Em7]이름 높 [Bm7]이리
[C]영원토 [G/B]록 주 [Am7]만 찬 [D7]양하 [G]리`

function compressSheetDataUrl(rawDataUrl, maxDim = 1600, quality = 0.85) {
  return new Promise((resolve) => {
    if (!rawDataUrl || !String(rawDataUrl).startsWith('data:image/')) {
      resolve(rawDataUrl || '')
      return
    }
    const img = new Image()
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width
        const h = img.naturalHeight || img.height
        if (!w || !h) {
          resolve(rawDataUrl)
          return
        }
        // Keep small already-lightweight images untouched
        if (w <= maxDim && h <= maxDim && rawDataUrl.length < 280000) {
          resolve(rawDataUrl)
          return
        }
        const scale = Math.min(1, maxDim / Math.max(w, h))
        const cw = Math.max(1, Math.round(w * scale))
        const ch = Math.max(1, Math.round(h * scale))
        const canvas = document.createElement('canvas')
        canvas.width = cw
        canvas.height = ch
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(rawDataUrl)
          return
        }
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, cw, ch)
        ctx.drawImage(img, 0, 0, cw, ch)
        resolve(canvas.toDataURL('image/jpeg', quality))
      } catch {
        resolve(rawDataUrl)
      }
    }
    img.onerror = () => resolve(rawDataUrl)
    img.src = rawDataUrl
  })
}

export default function SearchAddSongModal({
  isOpen,
  onClose,
  onAddSong,
  onAddSongs,
  librarySongs = [],
  initialQuery = '',
  initialKey = '',
  initialTab = 'search',
  targetSongTitle = '',
}) {
  const [activeTab, setActiveTab] = useState('search')
  const [query, setQuery] = useState('')
  const [selectedKey, setSelectedKey] = useState('')
  const [searchStyle, setSearchStyle] = useState('악보')

  // Team Library Tab Filter State
  const [libraryFilter, setLibraryFilter] = useState('')
  const [libraryKeyFilter, setLibraryKeyFilter] = useState('')
  const [librarySortBy, setLibrarySortBy] = useState('recent')
  const [libraryPreviewSong, setLibraryPreviewSong] = useState(null)

  // Live Image Search State
  const [searching, setSearching] = useState(false)
  const [connected, setConnected] = useState(true)
  const [searchError, setSearchError] = useState('')
  const [lastExecutedQuery, setLastExecutedQuery] = useState('')
  const [imageResults, setImageResults] = useState([])
  const [brokenIds, setBrokenIds] = useState(() => new Set())
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const [lightboxImage, setLightboxImage] = useState(null)

  // Import Tab (Clipboard Paste / URL / Local File)
  const [importTitle, setImportTitle] = useState('')
  const [importKey, setImportKey] = useState('G')
  const [importBpm, setImportBpm] = useState(76)
  const [importArtist, setImportArtist] = useState('')
  const [importNote, setImportNote] = useState('')
  const [importYoutubeUrl, setImportYoutubeUrl] = useState('')
  const [imageUrlInput, setImageUrlInput] = useState('')
  const [previewDataUrl, setPreviewDataUrl] = useState('')
  const [importStatus, setImportStatus] = useState('')

  // Built-in Catalog + Chord Chart Tab
  const [catalogFilter, setCatalogFilter] = useState('')
  const [chartTitle, setChartTitle] = useState('')
  const [chartKey, setChartKey] = useState('G')
  const [chartBpm, setChartBpm] = useState(74)
  const [chartText, setChartText] = useState(SAMPLE_CHORD_CHART)

  const filteredLibrary = useMemo(() => {
    const q = libraryFilter.trim().toLowerCase()
    const list = (librarySongs || []).filter((item) => {
      if (libraryKeyFilter && String(item.key || '').toUpperCase() !== libraryKeyFilter.toUpperCase()) {
        return false
      }
      if (!q) return true
      const hay = [item.title, item.artist, item.subtitle, item.key, item.leaderNote, item.teamName]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
    return sortLibrarySongs(list, librarySortBy)
  }, [librarySongs, libraryFilter, libraryKeyFilter, librarySortBy])

  const filteredCatalog = useMemo(() => {
    const q = catalogFilter.trim().toLowerCase()
    return WORSHIP_CATALOG.filter((item) => {
      if (!q) return true
      const haystack = [item.title, item.subtitle, item.artist, item.category, ...(item.tags || [])]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [catalogFilter])

  const queryMatchedCatalog = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return WORSHIP_CATALOG.filter((item) => {
      const haystack = [item.title, item.subtitle, item.artist, item.category, ...(item.tags || [])]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [query])

  const visibleImages = useMemo(
    () => imageResults.filter((img) => !brokenIds.has(img.id)),
    [imageResults, brokenIds]
  )

  const runImageSearch = useCallback(
    async (overrideQuery, overrideKey, overrideStyle) => {
      const q = (overrideQuery !== undefined ? overrideQuery : query).trim()
      const k = overrideKey !== undefined ? overrideKey : selectedKey
      const st = overrideStyle !== undefined ? overrideStyle : searchStyle
      if (!q) return

      setSearching(true)
      setSearchError('')
      setBrokenIds(new Set())
      setSelectedIds(new Set())

      try {
        const params = new URLSearchParams({ q, key: k, style: st })
        const res = await fetch(buildApiUrl(`/api/search-sheets?${params.toString()}`))
        const ct = (res.headers.get('content-type') || '').toLowerCase()
        if (!ct.includes('application/json')) {
          setConnected(false)
          setLastExecutedQuery([q, k ? `${k}키` : '', st].filter(Boolean).join(' '))
          setImageResults([])
          setSearchError('static-hosting')
          return
        }
        const data = await res.json()
        setConnected(Boolean(data.connected))
        setLastExecutedQuery(data.query || q)

        if (!res.ok || data.error) {
          setSearchError(data.error || '이미지 검색 결과를 불러오지 못했습니다.')
          setImageResults([])
        } else {
          const normalized = (data.images || []).map((img) => ({
            ...img,
            imageUrl: buildApiUrl(img.imageUrl),
            thumbnailUrl: buildApiUrl(img.thumbnailUrl),
          }))
          setImageResults(normalized)
          if (normalized.length === 0) {
            setSearchError('일치하는 악보 이미지를 찾지 못했습니다. 다른 곡명이나 키워드로 검색해 보세요.')
          }
        }
      } catch {
        setConnected(false)
        setLastExecutedQuery([q, k ? `${k}키` : '', st].filter(Boolean).join(' '))
        setSearchError('static-hosting')
        setImageResults([])
      } finally {
        setSearching(false)
      }
    },
    [query, selectedKey, searchStyle]
  )

  // Pre-fill query/key/tab and auto-search when launched from empty sheet or songbook
  useEffect(() => {
    if (!isOpen) return
    const nextTab = initialTab || 'search'
    if (initialQuery) {
      setQuery(initialQuery)
      setSelectedKey(initialKey || '')
      setImportTitle(initialQuery)
      if (initialKey) setImportKey(initialKey)
    } else if (initialKey) {
      setSelectedKey(initialKey)
      setImportKey(initialKey)
    }
    if (nextTab === 'import') {
      setActiveTab('import')
      return
    }
    if (initialQuery) {
      setActiveTab('search')
      runImageSearch(initialQuery, initialKey || '', '악보')
    } else if (initialTab) {
      setActiveTab(nextTab)
    }
  }, [isOpen, initialQuery, initialKey, initialTab])

  // Global clipboard paste support (Ctrl+V / Cmd+V) when modal is open
  useEffect(() => {
    if (!isOpen) return
    const handlePaste = (e) => {
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) {
            const reader = new FileReader()
            reader.onload = async () => {
              const optimized = await compressSheetDataUrl(String(reader.result || ''))
              setPreviewDataUrl(optimized)
              setActiveTab('import')
              if (!importTitle && query.trim()) setImportTitle(query.trim())
              setImportStatus('클립보드에서 악보 이미지를 붙여넣었습니다! 아래 [악보 추가]를 누르세요.')
            }
            reader.readAsDataURL(file)
            e.preventDefault()
            return
          }
        }
      }
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [isOpen, importTitle, query])

  if (!isOpen) return null

  const buildSongFromImage = (img, pageIndex = null, totalSelected = 1) => {
    const baseTitle = query.trim() || img.title.slice(0, 32) || '검색 추가 악보'
    const title = totalSelected > 1 && pageIndex !== null ? `${baseTitle} (${pageIndex + 1}/${totalSelected})` : baseTitle
    return createBlankSong({
      title,
      key: selectedKey || 'G',
      bpm: 76,
      artist: '웹 악보 이미지',
      imageUrl: img.imageUrl,
      fallbackImageUrl: img.originalUrl || img.thumbnailUrl,
      sheetType: 'image',
    })
  }

  const handleInsertSingleImage = (img) => {
    const song = buildSongFromImage(img)
    onAddSong(song)
    setLightboxImage(null)
    onClose()
  }

  const toggleSelectImage = (imgId, e) => {
    e.stopPropagation()
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(imgId)) next.delete(imgId)
      else next.add(imgId)
      return next
    })
  }

  const handleInsertSelectedImages = () => {
    const chosen = visibleImages.filter((img) => selectedIds.has(img.id))
    if (chosen.length === 0) return
    const newSongs = chosen.map((img, idx) => buildSongFromImage(img, idx, chosen.length))
    if (onAddSongs) {
      onAddSongs(newSongs)
    } else {
      newSongs.forEach((s) => onAddSong(s))
    }
    setSelectedIds(new Set())
    onClose()
  }

  const handleAddCatalogSong = (item) => {
    const newSong = {
      id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      catalogId: item.catalogId,
      title: item.title,
      subtitle: item.subtitle,
      artist: item.artist,
      originalKey: item.originalKey,
      key: selectedKey || item.originalKey,
      bpm: item.bpm,
      timeSignature: item.timeSignature,
      sheetType: 'vector',
      sections: item.sections,
      arrangement: '',
      leaderNote: '',
      annotations: {
        shared: { strokes: [], stamps: [], texts: [] },
        personal: { strokes: [], stamps: [], texts: [] },
      },
    }
    onAddSong(newSong)
    onClose()
  }

  const handleLoadImageUrl = () => {
    const trimmed = imageUrlInput.trim()
    if (!trimmed) return
    const resolved =
      trimmed.startsWith('data:') || !connected
        ? trimmed
        : buildApiUrl(`/api/image-proxy?url=${encodeURIComponent(trimmed)}`)
    setPreviewDataUrl(resolved)
    if (!importTitle && query.trim()) setImportTitle(query.trim())
    setImportStatus('이미지 주소를 불러왔습니다. 미리보기를 확인한 뒤 추가하세요.')
  }

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async () => {
      const optimized = await compressSheetDataUrl(String(reader.result || ''))
      setPreviewDataUrl(optimized)
      if (!importTitle) setImportTitle(file.name.replace(/\.[^.]+$/, ''))
      setImportStatus(`파일 "${file.name}" 불러오기 완료`)
    }
    reader.readAsDataURL(file)
  }

  const handleClipboardButton = async () => {
    try {
      const items = await navigator.clipboard.read()
      for (const clip of items) {
        const imgType = clip.types.find((t) => t.startsWith('image/'))
        if (imgType) {
          const blob = await clip.getType(imgType)
          const reader = new FileReader()
          reader.onload = async () => {
            const optimized = await compressSheetDataUrl(String(reader.result || ''))
            setPreviewDataUrl(optimized)
            if (!importTitle && query.trim()) setImportTitle(query.trim())
            setImportStatus('클립보드 악보 이미지를 가져왔습니다!')
          }
          reader.readAsDataURL(blob)
          return
        }
      }
      setImportStatus('클립보드에 복사된 이미지가 없습니다.')
    } catch {
      setImportStatus('키보드 Ctrl+V (또는 ⌘+V)로 바로 이미지를 붙여넣을 수 있습니다.')
    }
  }

  const handleConfirmImportSong = (e) => {
    e.preventDefault()
    if (!previewDataUrl) {
      setImportStatus('먼저 악보 이미지를 붙여넣거나 URL/파일을 선택해 주세요.')
      return
    }
    const song = createBlankSong({
      title: importTitle.trim() || query.trim() || '추가된 악보',
      key: importKey,
      bpm: importBpm,
      artist: importArtist.trim() || '찬양팀 악보',
      imageUrl: previewDataUrl,
      sheetType: 'image',
      leaderNote: importNote.trim(),
      youtubeUrl: normalizeYoutubeUrl(importYoutubeUrl),
    })
    onAddSong(song)
    setPreviewDataUrl('')
    setImportTitle('')
    setImportYoutubeUrl('')
    setImageUrlInput('')
    setImportStatus('')
    onClose()
  }

  const handleConfirmChordChart = (e) => {
    e.preventDefault()
    const song = {
      id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: chartTitle.trim() || query.trim() || '새 코드 악보',
      subtitle: '직접 생성한 A4 코드 악보',
      artist: '찬양팀 악보',
      originalKey: chartKey,
      key: chartKey,
      bpm: Number(chartBpm) || 74,
      timeSignature: '4/4',
      sheetType: 'chordchart',
      chordChartText: chartText,
      arrangement: '',
      leaderNote: '',
      youtubeUrl: '',
      annotations: {
        shared: { strokes: [], stamps: [], texts: [] },
        personal: { strokes: [], stamps: [], texts: [] },
      },
    }
    onAddSong(song)
    onClose()
  }

  return (
    <div
      className="modal-backdrop no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="search-modal-title"
    >
      <div className="modal-panel modal-xl" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <div className="modal-title-status-row">
              <h2 id="search-modal-title">악보 검색 · 추가</h2>
              <span className={`engine-status-pill ${connected ? 'online' : 'offline'}`}>
                <Wifi size={12} />
                {connected ? '실시간 검색엔진 연결됨' : '외부 검색 · 파일 추가 모드'}
              </span>
            </div>
            <p className="modal-subtitle">
              내 악보 보관함에서 이전 악보를 1초 만에 다시 넣거나, 웹 검색·사진 업로드로 새 악보를 추가하세요.
            </p>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        {targetSongTitle && (
          <div className="search-target-song-banner" role="status">
            <span>
              <strong>「{targetSongTitle}」</strong> 곡의 악보를 바로 채웁니다. 검색 결과에서 선택하거나 이미지를 올려 주세요.
            </span>
          </div>
        )}

        {/* Tabs */}
        <div className="modal-tabs" role="tablist">
          <button
            id="tab-team-library"
            type="button"
            role="tab"
            aria-selected={activeTab === 'library'}
            className={`modal-tab ${activeTab === 'library' ? 'active' : ''}`}
            onClick={() => setActiveTab('library')}
          >
            <FolderHeart size={15} />
            <span>내 보관함 ({librarySongs.length})</span>
          </button>
          <button
            id="tab-live-image-search"
            type="button"
            role="tab"
            aria-selected={activeTab === 'search'}
            className={`modal-tab ${activeTab === 'search' ? 'active' : ''}`}
            onClick={() => setActiveTab('search')}
          >
            <ImageIcon size={15} />
            <span>악보 이미지 검색</span>
          </button>
          <button
            id="tab-import-file"
            type="button"
            role="tab"
            aria-selected={activeTab === 'import'}
            className={`modal-tab ${activeTab === 'import' ? 'active' : ''}`}
            onClick={() => setActiveTab('import')}
          >
            <ClipboardPaste size={15} />
            <span>붙여넣기 · 파일 업로드</span>
          </button>
          <button
            id="tab-catalog-chord"
            type="button"
            role="tab"
            aria-selected={activeTab === 'chord'}
            className={`modal-tab ${activeTab === 'chord' ? 'active' : ''}`}
            onClick={() => setActiveTab('chord')}
          >
            <FileMusic size={15} />
            <span>기본 악보 · 코드 생성</span>
          </button>
        </div>

        <div className="modal-body">
          {activeTab === 'library' && (
            <div className="modal-library-tab">
              <div className="library-toolbar">
                <div className="library-search-box">
                  <Search size={15} />
                  <input
                    id="modal-library-search-input"
                    type="text"
                    value={libraryFilter}
                    onChange={(e) => setLibraryFilter(e.target.value)}
                    placeholder="우리 팀에서 사용했던 곡명, 키, 메모 검색..."
                    autoFocus
                  />
                </div>
                <select
                  className="library-select"
                  value={libraryKeyFilter}
                  onChange={(e) => setLibraryKeyFilter(e.target.value)}
                  aria-label="보관함 키 필터"
                >
                  <option value="">전체 Key</option>
                  {MUSICAL_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {k} Key
                    </option>
                  ))}
                </select>
                <select
                  className="library-select"
                  value={librarySortBy}
                  onChange={(e) => setLibrarySortBy(e.target.value)}
                  aria-label="보관함 정렬 기준"
                >
                  {LIBRARY_SORT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {filteredLibrary.length === 0 ? (
                <div className="library-empty">
                  <Music2 size={26} />
                  <strong>보관된 악보가 없습니다</strong>
                  <p>다른 탭에서 악보를 추가하면 자동으로 보관함에 저장되어 다음 예배 때도 1탭으로 재사용할 수 있습니다.</p>
                </div>
              ) : (
                <div className="library-grid modal-library-grid">
                  {filteredLibrary.map((item) => (
                    <article key={item.libraryKey} className="library-card">
                      <div
                        className="library-card-main library-card-clickable"
                        role="button"
                        tabIndex={0}
                        onClick={() => setLibraryPreviewSong(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setLibraryPreviewSong(item)
                          }
                        }}
                        title="눌러서 악보 크게 미리보기"
                      >
                        {item.imageUrl ? (
                          <div className="library-thumb-wrap">
                            <img src={item.imageUrl} alt={item.title} loading="lazy" />
                            <span className="library-thumb-zoom-hint" aria-hidden="true">
                              <Maximize2 size={11} />
                            </span>
                          </div>
                        ) : (
                          <div className="library-thumb-placeholder">
                            <Music2 size={18} />
                            <span>{item.sheetType === 'vector' ? '벡터' : '코드'}</span>
                            <span className="library-thumb-zoom-hint" aria-hidden="true">
                              <Maximize2 size={11} />
                            </span>
                          </div>
                        )}
                        <div className="library-card-info">
                          <div className="library-card-top">
                            <strong className="library-card-title">{item.title}</strong>
                            <span className="library-key-badge">{item.key}</span>
                          </div>
                          <div className="library-card-meta">
                            <span>{item.artist || '찬양팀 악보'}</span>
                            <span>· {item.bpm || 76} BPM</span>
                          </div>
                          <div className="library-usage-row">
                            <span className="library-date-chip">
                              <Calendar size={11} />
                              <span>{formatLastUsedLabel(item.lastUsedDate)}</span>
                            </span>
                            {item.usageCount > 0 && (
                              <span className="library-count-chip">{item.usageCount}회</span>
                            )}
                            {typeof item.lyricsText === 'string' && item.lyricsText.trim() && (
                              <span className="library-lyrics-chip">
                                <FileText size={10} />
                                <span>가사 ✓</span>
                              </span>
                            )}
                            {item.youtubeUrl && (
                              <span className="library-yt-chip">
                                <CirclePlay size={11} />
                                <span>유튜브</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="library-card-footer">
                        <button
                          type="button"
                          className="btn-library-preview"
                          onClick={() => setLibraryPreviewSong(item)}
                        >
                          <Maximize2 size={13} />
                          <span>크게 보기</span>
                        </button>
                        <button
                          type="button"
                          className="btn-library-add"
                          onClick={() => {
                            onAddSong(cloneLibrarySongForConti(item))
                            onClose()
                          }}
                        >
                          <Plus size={13} />
                          <span>바로 추가</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'search' && (
            <>
              {/* Live Image Search Bar */}
              <form
                className="search-engine-bar"
                onSubmit={(e) => {
                  e.preventDefault()
                  runImageSearch()
                }}
              >
                <div className="search-input-wrap">
                  <Search size={17} />
                  <input
                    id="sheet-search-input"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="찬양 곡명 검색 (예: 주 은혜임을, 예수 늘 함께 하시네, 성령이 오셨네)"
                    autoFocus
                  />
                </div>
                <select
                  id="sheet-search-key"
                  className="search-filter-select"
                  value={selectedKey}
                  onChange={(e) => {
                    const nextKey = e.target.value
                    setSelectedKey(nextKey)
                    if (lastExecutedQuery && query.trim()) runImageSearch(query, nextKey, searchStyle)
                  }}
                  aria-label="키 선택"
                >
                  <option value="">전체 키</option>
                  {MUSICAL_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {k} 키
                    </option>
                  ))}
                </select>
                <select
                  id="sheet-search-style"
                  className="search-filter-select"
                  value={searchStyle}
                  onChange={(e) => {
                    const nextStyle = e.target.value
                    setSearchStyle(nextStyle)
                    if (lastExecutedQuery && query.trim()) runImageSearch(query, selectedKey, nextStyle)
                  }}
                  aria-label="악보 종류"
                >
                  {SEARCH_STYLES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <button id="btn-run-image-search" type="submit" className="btn-primary" disabled={searching || !query.trim()}>
                  {searching ? <Loader2 size={16} className="spin" /> : <Search size={16} />}
                  <span>이미지 검색</span>
                </button>
              </form>

              {/* Quick Worship Song Suggestions */}
              <div className="quick-search-row">
                <span className="quick-search-label">
                  <Sparkles size={13} /> 빠른 검색:
                </span>
                <div className="quick-chip-list">
                  {QUICK_SEARCH_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      className={`quick-search-chip ${query === chip ? 'active' : ''}`}
                      onClick={() => {
                        setQuery(chip)
                        runImageSearch(chip, selectedKey, searchStyle)
                      }}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              {/* Multi-Select Action Bar when 1+ images checked */}
              {selectedIds.size > 0 && (
                <div className="multi-select-banner">
                  <span>
                    <Layers size={15} />
                    <strong>{selectedIds.size}장</strong>의 악보 이미지가 선택되었습니다 (2쪽 악보 연속 추가 가능)
                  </span>
                  <div className="multi-select-actions">
                    <button type="button" className="btn-ghost-sm" onClick={() => setSelectedIds(new Set())}>
                      선택 해제
                    </button>
                    <button
                      id="btn-insert-selected-images"
                      type="button"
                      className="btn-primary-sm"
                      onClick={handleInsertSelectedImages}
                    >
                      <Plus size={14} />
                      <span>선택한 {selectedIds.size}장 콘티에 바로 넣기</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Image-Only Results Gallery */}
              {searching ? (
                <div className="image-search-loading">
                  <Loader2 size={28} className="spin" />
                  <p>검색엔진에서 악보 이미지만 불러오는 중입니다...</p>
                </div>
              ) : searchError === 'static-hosting' ? (
                <div className="image-search-empty">
                  <ImageIcon size={28} />
                  <p>
                    아래 검색엔진에서 <strong>“{lastExecutedQuery || query}”</strong> 악보를 찾은 뒤,
                    <strong> 이미지 복사 후 Ctrl+V 붙여넣기</strong> 또는 <strong>사진·파일 바로 올리기</strong>로
                    A4 콘티에 추가할 수 있습니다.
                  </p>
                  <div className="engine-buttons">
                    <a
                      href={`https://search.naver.com/search.naver?where=image&query=${encodeURIComponent(lastExecutedQuery || query)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="engine-link-btn"
                    >
                      Naver 악보 이미지 검색
                    </a>
                    <a
                      href={`https://search.daum.net/search?w=img&q=${encodeURIComponent(lastExecutedQuery || query)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="engine-link-btn"
                    >
                      Daum 악보 이미지 검색
                    </a>
                    <a
                      href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(lastExecutedQuery || query)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="engine-link-btn"
                    >
                      Google 악보 이미지 검색
                    </a>
                    <button
                      type="button"
                      className="engine-link-btn engine-paste"
                      onClick={() => {
                        if (!importTitle && query.trim()) setImportTitle(query.trim())
                        setActiveTab('import')
                      }}
                    >
                      <Upload size={14} />
                      <span>사진·파일 올리기 / 붙여넣기</span>
                    </button>
                  </div>

                  {queryMatchedCatalog.length > 0 && (
                    <div className="catalog-quick-matches">
                      <span className="quick-match-label">기본 내장 코드 악보 바로 추가:</span>
                      <div className="quick-match-list">
                        {queryMatchedCatalog.map((item) => (
                          <button
                            key={item.catalogId}
                            type="button"
                            className="quick-search-chip"
                            onClick={() => handleAddCatalogSong(item)}
                          >
                            <Plus size={12} />
                            <span>
                              {item.title} ({item.originalKey})
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : searchError ? (
                <div className="image-search-empty">
                  <ImageIcon size={28} />
                  <p>{searchError}</p>
                </div>
              ) : visibleImages.length > 0 ? (
                <div className="image-gallery-section">
                  <div className="section-label-row">
                    <h3>
                      “{lastExecutedQuery}” 악보 이미지 ({visibleImages.length}장)
                    </h3>
                    <span>이미지를 누르면 A4 콘티에 바로 붙여넣어집니다</span>
                  </div>
                  <div className="image-only-grid">
                    {visibleImages.map((img) => {
                      const isChecked = selectedIds.has(img.id)
                      return (
                        <div
                          key={img.id}
                          className={`sheet-image-card ${isChecked ? 'selected' : ''}`}
                        >
                          <div
                            className="sheet-image-stage"
                            onClick={() => handleInsertSingleImage(img)}
                            role="button"
                            tabIndex={0}
                            title="클릭하여 콘티에 바로 붙여넣기"
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                handleInsertSingleImage(img)
                              }
                            }}
                          >
                            <img
                              src={img.thumbnailUrl}
                              alt={img.title}
                              loading="lazy"
                              onError={(e) => {
                                const el = e.currentTarget
                                if (img.originalUrl && el.dataset.origFallback !== '1') {
                                  el.dataset.origFallback = '1'
                                  el.src = img.originalUrl
                                  return
                                }
                                setBrokenIds((prev) => {
                                  const next = new Set(prev)
                                  next.add(img.id)
                                  return next
                                })
                              }}
                            />

                            {/* Top-left multi-select checkbox */}
                            <button
                              type="button"
                              className={`img-select-toggle ${isChecked ? 'checked' : ''}`}
                              onClick={(e) => toggleSelectImage(img.id, e)}
                              title="여러 장 선택"
                              aria-label="이 악보 선택"
                            >
                              {isChecked ? <Check size={13} /> : <CheckSquare size={13} />}
                            </button>

                            {/* Top-right zoom inspect button */}
                            <button
                              type="button"
                              className="img-zoom-btn"
                              onClick={(e) => {
                                e.stopPropagation()
                                setLightboxImage(img)
                              }}
                              title="악보 크게 보기"
                              aria-label="악보 크게 보기"
                            >
                              <ZoomIn size={14} />
                            </button>

                            {/* Resolution badge */}
                            {img.width > 0 && img.height > 0 && (
                              <span className="img-dim-badge">
                                {img.width}×{img.height}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            className="btn-direct-insert"
                            onClick={() => handleInsertSingleImage(img)}
                          >
                            <Plus size={14} />
                            <span>콘티에 바로 넣기</span>
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div className="image-search-welcome">
                  <div className="welcome-icon-ring">
                    <ImageIcon size={26} />
                  </div>
                  <h3>원하는 찬양 곡명을 검색해 보세요</h3>
                  <p>
                    실시간 웹 이미지 검색엔진이 연결되어 있어 <strong>악보 이미지만</strong> 깔끔하게 모아 보여줍니다.
                    <br />
                    검색된 악보를 클릭하면 즉시 A4 콘티에 붙여넣어져 패드 펜슬 필기와 출력이 가능합니다.
                  </p>
                </div>
              )}
            </>
          )}

          {activeTab === 'import' && (
            <form className="import-form" onSubmit={handleConfirmImportSong}>
              <div className="import-drop-zone">
                <div className="import-quick-actions">
                  <button type="button" className="btn-secondary" onClick={handleClipboardButton}>
                    <ClipboardPaste size={16} />
                    <span>클립보드 악보 붙여넣기 (Ctrl+V)</span>
                  </button>
                  <label className="btn-secondary file-upload-label">
                    <Upload size={16} />
                    <span>내 기기 이미지 선택</span>
                    <input type="file" accept="image/*" onChange={handleFileUpload} hidden />
                  </label>
                </div>

                <div className="url-import-row">
                  <Link2 size={16} />
                  <input
                    type="url"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="직접 복사한 악보 이미지 주소 (https://...)"
                  />
                  <button type="button" className="btn-secondary-sm" onClick={handleLoadImageUrl}>
                    불러오기
                  </button>
                </div>

                {importStatus && <p className="import-status-msg">{importStatus}</p>}

                {previewDataUrl ? (
                  <div className="import-preview-frame">
                    <img src={previewDataUrl} alt="악보 미리보기" />
                    <span className="preview-a4-tag">A4 자동 맞춤 미리보기</span>
                  </div>
                ) : (
                  <div className="import-empty-placeholder">
                    <ImageIcon size={28} />
                    <p>
                      가지고 계신 악보 이미지를 업로드하거나 <strong>Ctrl+V (⌘+V)</strong>로 붙여넣으세요.
                    </p>
                  </div>
                )}
              </div>

              <div className="import-meta-grid">
                <label>
                  <span>곡 제목 *</span>
                  <input
                    type="text"
                    required
                    value={importTitle}
                    onChange={(e) => setImportTitle(e.target.value)}
                    placeholder="예: 주 은혜임을"
                  />
                </label>
                <label>
                  <span>조성 (Key)</span>
                  <select value={importKey} onChange={(e) => setImportKey(e.target.value)}>
                    {MUSICAL_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {k} Key
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>템포 (BPM)</span>
                  <input
                    type="number"
                    min={40}
                    max={200}
                    value={importBpm}
                    onChange={(e) => setImportBpm(Number(e.target.value) || 76)}
                  />
                </label>
                <label>
                  <span>아티스트 / 출처</span>
                  <input
                    type="text"
                    value={importArtist}
                    onChange={(e) => setImportArtist(e.target.value)}
                    placeholder="예: 마커스워십"
                  />
                </label>
                <label className="import-span-2">
                  <span>유튜브 레퍼런스 링크 (선택)</span>
                  <input
                    type="text"
                    value={importYoutubeUrl}
                    onChange={(e) => setImportYoutubeUrl(e.target.value)}
                    placeholder="https://youtu.be/... (팀원들이 악보 보면서 바로 재생 가능)"
                  />
                </label>
              </div>

              <label className="full-width-field">
                <span>인도자 메모 (선택)</span>
                <input
                  type="text"
                  value={importNote}
                  onChange={(e) => setImportNote(e.target.value)}
                  placeholder="예: 후렴 2회 반복 후 다음 곡으로 전조 연결"
                />
              </label>

              <div className="modal-footer-actions">
                <button type="button" className="btn-ghost" onClick={onClose}>
                  취소
                </button>
                <button type="submit" className="btn-primary">
                  <Check size={16} />
                  <span>악보 추가</span>
                </button>
              </div>
            </form>
          )}

          {activeTab === 'chord' && (
            <div className="catalog-and-chord-wrap">
              <div className="search-results-section">
                <div className="section-label-row">
                  <h3>이조(Key 변경) 지원 기본 A4 벡터 악보</h3>
                  <input
                    type="text"
                    className="mini-filter-input"
                    value={catalogFilter}
                    onChange={(e) => setCatalogFilter(e.target.value)}
                    placeholder="기본 악보 필터..."
                  />
                </div>
                <div className="catalog-grid">
                  {filteredCatalog.map((item) => (
                    <div key={item.catalogId} className="catalog-card">
                      <div className="catalog-card-head">
                        <div>
                          <h4>{item.title}</h4>
                          <p>{item.subtitle}</p>
                        </div>
                        <span className="catalog-key-badge">{item.originalKey} Key</span>
                      </div>
                      <button
                        type="button"
                        className="btn-catalog-add"
                        onClick={() => handleAddCatalogSong(item)}
                      >
                        <Plus size={15} />
                        <span>콘티에 추가</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <hr className="section-hr" />

              <form className="import-form" onSubmit={handleConfirmChordChart}>
                <div className="section-label-row">
                  <h3>A4 코드 악보 직접 만들기</h3>
                  <span>[코드] 형식으로 입력하면 자동 이조 지원</span>
                </div>
                <div className="import-meta-grid">
                  <label>
                    <span>곡 제목 *</span>
                    <input
                      type="text"
                      required
                      value={chartTitle}
                      onChange={(e) => setChartTitle(e.target.value)}
                      placeholder="예: 주 은혜임을"
                    />
                  </label>
                  <label>
                    <span>원키 (Key)</span>
                    <select value={chartKey} onChange={(e) => setChartKey(e.target.value)}>
                      {MUSICAL_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {k} Key
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>템포 (BPM)</span>
                    <input
                      type="number"
                      min={40}
                      max={200}
                      value={chartBpm}
                      onChange={(e) => setChartBpm(Number(e.target.value) || 74)}
                    />
                  </label>
                </div>
                <label className="full-width-field">
                  <span>코드 & 가사</span>
                  <textarea
                    rows={6}
                    className="chord-textarea"
                    value={chartText}
                    onChange={(e) => setChartText(e.target.value)}
                  />
                </label>
                <div className="modal-footer-actions">
                  <button type="button" className="btn-ghost" onClick={onClose}>
                    취소
                  </button>
                  <button type="submit" className="btn-primary">
                    <Check size={16} />
                    <span>A4 코드악보로 추가</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* Full-Resolution Lightbox Preview Before Inserting */}
        {lightboxImage && (
          <div className="lightbox-backdrop" onClick={() => setLightboxImage(null)}>
            <div className="lightbox-card" onClick={(e) => e.stopPropagation()}>
              <div className="lightbox-header">
                <strong>악보 크게 보기 ({lightboxImage.width}×{lightboxImage.height})</strong>
                <button
                  type="button"
                  className="icon-btn-subtle"
                  onClick={() => setLightboxImage(null)}
                  aria-label="미리보기 닫기"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="lightbox-img-wrap">
                <img src={lightboxImage.imageUrl} alt={lightboxImage.title} />
              </div>
              <div className="lightbox-footer">
                <button type="button" className="btn-ghost" onClick={() => setLightboxImage(null)}>
                  닫기
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => handleInsertSingleImage(lightboxImage)}
                >
                  <Plus size={16} />
                  <span>이 악보 콘티에 바로 넣기</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Full-Size A4 Sheet Preview for Team Library Tab */}
        {libraryPreviewSong && (
          <div
            className="library-preview-backdrop"
            onClick={() => setLibraryPreviewSong(null)}
            role="dialog"
            aria-modal="true"
            aria-label={`${libraryPreviewSong.title} 악보 크게 보기`}
          >
            <div className="library-preview-dialog" onClick={(e) => e.stopPropagation()}>
              <div className="library-preview-head">
                <div className="library-preview-title">
                  <h3>{libraryPreviewSong.title}</h3>
                  <span className="library-key-badge">{libraryPreviewSong.key} Key</span>
                  <span className="library-preview-bpm">{libraryPreviewSong.bpm || 76} BPM</span>
                </div>
                <button
                  type="button"
                  className="icon-btn-subtle"
                  onClick={() => setLibraryPreviewSong(null)}
                  aria-label="미리보기 닫기"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="library-preview-stage">
                <div className="library-preview-a4-wrap" style={{ width: 'min(100%, 660px)' }}>
                  <div className="a4-paper-frame">
                    <SheetMusicRenderer
                      song={libraryPreviewSong}
                      songIndex={0}
                      totalSongs={1}
                      contiTitle="내 악보 보관함"
                      contiDate={libraryPreviewSong.lastUsedDate || ''}
                    />
                  </div>
                </div>
              </div>
              <div className="library-preview-foot">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setLibraryPreviewSong(null)}
                >
                  닫기
                </button>
                <button
                  type="button"
                  className="btn-primary-sm"
                  onClick={() => {
                    onAddSong(cloneLibrarySongForConti(libraryPreviewSong))
                    setLibraryPreviewSong(null)
                    onClose()
                  }}
                >
                  <Plus size={14} />
                  <span>이 악보 콘티에 바로 추가</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

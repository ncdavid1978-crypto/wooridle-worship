import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Check,
  CheckSquare,
  ClipboardPaste,
  FileMusic,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Upload,
  Wand2,
  Wifi,
  X,
  ZoomIn,
} from 'lucide-react'
import { createBlankSong, WORSHIP_CATALOG } from '../data/worshipCatalog'
import { convertSheetImageToDigital } from '../utils/aiSheetApi'
import { buildApiUrl } from '../utils/supabaseClient'
import { MUSICAL_KEYS } from '../utils/transpose'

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

export default function SearchAddSongModal({ isOpen, onClose, onAddSong, onAddSongs }) {
  const [activeTab, setActiveTab] = useState('search')
  const [query, setQuery] = useState('')
  const [selectedKey, setSelectedKey] = useState('')
  const [searchStyle, setSearchStyle] = useState('악보')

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
  const [imageUrlInput, setImageUrlInput] = useState('')
  const [previewDataUrl, setPreviewDataUrl] = useState('')
  const [importStatus, setImportStatus] = useState('')
  const [convertingImport, setConvertingImport] = useState(false)
  const [autoAnalyzeOnAttach, setAutoAnalyzeOnAttach] = useState(true)

  // Built-in Catalog + Chord Chart Tab
  const [catalogFilter, setCatalogFilter] = useState('')
  const [chartTitle, setChartTitle] = useState('')
  const [chartKey, setChartKey] = useState('G')
  const [chartBpm, setChartBpm] = useState(74)
  const [chartText, setChartText] = useState(SAMPLE_CHORD_CHART)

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
            reader.onload = () => {
              setPreviewDataUrl(String(reader.result || ''))
              setActiveTab('import')
              if (!importTitle && query.trim()) setImportTitle(query.trim())
              setImportStatus('클립보드에서 악보 이미지를 붙여넣었습니다! 아래 [콘티에 추가]를 누르세요.')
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
    onAddSong(song, { autoAnalyze: autoAnalyzeOnAttach })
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
      arrangement: item.arrangement,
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
    reader.onload = () => {
      setPreviewDataUrl(String(reader.result || ''))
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
          reader.onload = () => {
            setPreviewDataUrl(String(reader.result || ''))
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
    })
    onAddSong(song, { autoAnalyze: autoAnalyzeOnAttach })
    setPreviewDataUrl('')
    setImportTitle('')
    setImageUrlInput('')
    setImportStatus('')
    onClose()
  }

  const handleImportConvertDigital = async () => {
    if (!previewDataUrl) {
      setImportStatus('먼저 악보 이미지를 업로드하거나 붙여넣어 주세요.')
      return
    }
    setConvertingImport(true)
    setImportStatus('AI가 악보 코드·가사·오선을 분석해 디지털 악보로 변환하는 중입니다...')
    try {
      const converted = await convertSheetImageToDigital({
        imageDataUrl: previewDataUrl.startsWith('data:') ? previewDataUrl : '',
        imageUrl: previewDataUrl.startsWith('data:') ? '' : previewDataUrl,
        titleHint: importTitle.trim() || query.trim(),
        keyHint: importKey,
      })
      const newSong = {
        id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...converted,
        title: importTitle.trim() || converted.title,
        artist: importArtist.trim() || converted.artist,
        leaderNote: importNote.trim(),
        imageUrl: previewDataUrl,
        originalImageUrl: previewDataUrl,
        annotations: {
          shared: { strokes: [], stamps: [], texts: [] },
          personal: { strokes: [], stamps: [], texts: [] },
        },
      }
      onAddSong(newSong)
      setPreviewDataUrl('')
      setImportTitle('')
      setImageUrlInput('')
      setImportStatus('')
      onClose()
    } catch (err) {
      setImportStatus(err.message || '디지털 악보 변환에 실패했습니다.')
    } finally {
      setConvertingImport(false)
    }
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
      arrangement: 'Intro → Verse → Chorus → Outro',
      leaderNote: '',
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
              곡명을 검색하면 악보 이미지만 바로 불러옵니다. 원하는 악보를 클릭하면 즉시 A4 콘티 페이지로 붙여넣어집니다.
            </p>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        {/* Tabs */}
        <div className="modal-tabs" role="tablist">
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

              <label className="auto-analyze-checkbox">
                <input
                  type="checkbox"
                  checked={autoAnalyzeOnAttach}
                  onChange={(e) => setAutoAnalyzeOnAttach(e.target.checked)}
                />
                <span>
                  <strong>첨부 즉시 AI 자동 분석</strong> — Verse · Pre-Chorus · Chorus · Bridge 구간과 코드·송폼을
                  악보에 바로 표시합니다.
                </span>
              </label>

              <div className="modal-footer-actions">
                <button type="button" className="btn-ghost" onClick={onClose} disabled={convertingImport}>
                  취소
                </button>
                <button
                  id="btn-import-convert-digital"
                  type="button"
                  className="btn-secondary btn-ai-convert"
                  disabled={convertingImport || !previewDataUrl}
                  onClick={handleImportConvertDigital}
                  title="AI가 악보의 구간(Verse·Chorus·Bridge)과 코드를 분석해 디지털 악보로 변환합니다"
                >
                  {convertingImport ? <Loader2 size={15} className="spin" /> : <Wand2 size={15} />}
                  <span>{convertingImport ? 'AI 분석 중...' : '변환 완료 후 추가'}</span>
                </button>
                <button type="submit" className="btn-primary" disabled={convertingImport}>
                  <Check size={16} />
                  <span>{autoAnalyzeOnAttach ? '첨부 & 바로 AI 분석' : '이미지 악보로 추가'}</span>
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
      </div>
    </div>
  )
}

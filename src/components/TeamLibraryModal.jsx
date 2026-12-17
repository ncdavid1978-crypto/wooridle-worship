import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpDown,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePlay,
  ExternalLink,
  FileText,
  FolderHeart,
  Layers,
  ListMusic,
  Maximize2,
  Music2,
  Plus,
  Search,
  Star,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import SheetMusicRenderer from './SheetMusicRenderer'
import YoutubeReferenceBar from './YoutubeReferenceBar'
import {
  cloneLibrarySongForConti,
  formatLastUsedLabel,
  getKoreanInitialGroup,
  getTempoCategory,
  LIBRARY_SORT_OPTIONS,
  loadFavoriteLibraryKeys,
  saveFavoriteLibraryKeys,
  sortLibrarySongs,
} from '../utils/songLibrary'
import { MUSICAL_KEYS } from '../utils/transpose'
import { buildYoutubeWatchUrl } from '../utils/youtube'

const QUICK_FILTERS = [
  { id: 'all', label: '전체' },
  { id: 'favorite', label: '즐겨찾기' },
  { id: 'fast', label: '빠른 찬양' },
  { id: 'slow', label: '느린 경배' },
  { id: 'lyrics', label: '가사 있음' },
  { id: 'youtube', label: '유튜브 있음' },
]

export default function TeamLibraryModal({
  isOpen,
  onClose,
  librarySongs = [],
  teams = [],
  editableContis = [],
  activeConti,
  canAddToActiveConti = true,
  onAddSongToConti,
  onAddSongToTargetConti,
  onCreateContiWithSong,
  onOpenTargetConti,
  onRemoveArchivedSong,
}) {
  const [query, setQuery] = useState('')
  const [quickFilter, setQuickFilter] = useState('all') // 'all' | 'favorite' | 'fast' | 'slow' | 'lyrics' | 'youtube'
  const [teamFilter, setTeamFilter] = useState('')
  const [keyFilter, setKeyFilter] = useState('')
  const [groupBy, setGroupBy] = useState('none') // 'none' | 'key' | 'tempo' | 'initial'
  const [sortBy, setSortBy] = useState('recent')
  const [favoriteKeys, setFavoriteKeys] = useState(() => new Set(loadFavoriteLibraryKeys()))
  const [justAddedKey, setJustAddedKey] = useState('')
  const [addedToast, setAddedToast] = useState('')
  const [sessionAddedCount, setSessionAddedCount] = useState(0)

  // Target Conti Selector state ('__NEW__' or an editable conti ID)
  const defaultTargetId = useMemo(() => {
    if (canAddToActiveConti && activeConti?.id) return activeConti.id
    if (editableContis.length > 0) return editableContis[0].id
    return '__NEW__'
  }, [canAddToActiveConti, activeConti?.id, editableContis])

  const [selectedTargetContiId, setSelectedTargetContiId] = useState(defaultTargetId)
  const wasOpenRef = useRef(false)

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setSelectedTargetContiId(defaultTargetId)
      setAddedToast('')
      setSessionAddedCount(0)
    }
    wasOpenRef.current = isOpen
  }, [isOpen, defaultTargetId])

  const effectiveTargetId = useMemo(() => {
    if (selectedTargetContiId === '__NEW__') return '__NEW__'
    if (editableContis.some((c) => c.id === selectedTargetContiId)) return selectedTargetContiId
    return defaultTargetId
  }, [selectedTargetContiId, editableContis, defaultTargetId])

  const selectedTargetConti = useMemo(
    () =>
      effectiveTargetId === '__NEW__'
        ? null
        : editableContis.find((c) => c.id === effectiveTargetId) || null,
    [effectiveTargetId, editableContis]
  )

  // Large Sheet Preview Modal state
  const [previewKey, setPreviewKey] = useState('')
  const [previewZoom, setPreviewZoom] = useState(1)
  const [previewShowYt, setPreviewShowYt] = useState(false)
  const [previewShowLyrics, setPreviewShowLyrics] = useState(false)

  const toggleFavorite = (libraryKey, e) => {
    if (e) e.stopPropagation()
    setFavoriteKeys((prev) => {
      const next = new Set(prev)
      if (next.has(libraryKey)) next.delete(libraryKey)
      else next.add(libraryKey)
      saveFavoriteLibraryKeys(Array.from(next))
      return next
    })
  }

  const quickCounts = useMemo(() => {
    let favorite = 0
    let fast = 0
    let slow = 0
    let lyrics = 0
    let youtube = 0
    for (const item of librarySongs) {
      if (favoriteKeys.has(item.libraryKey)) favorite += 1
      const tempo = getTempoCategory(item.bpm)
      if (tempo.id === 'fast') fast += 1
      if (tempo.id === 'slow') slow += 1
      if (typeof item.lyricsText === 'string' && item.lyricsText.trim()) lyrics += 1
      if (item.youtubeUrl) youtube += 1
    }
    return {
      all: librarySongs.length,
      favorite,
      fast,
      slow,
      lyrics,
      youtube,
    }
  }, [librarySongs, favoriteKeys])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = librarySongs.filter((item) => {
      if (teamFilter && String(item.teamId || '') !== teamFilter) return false
      if (keyFilter && String(item.key || '').toUpperCase() !== keyFilter.toUpperCase()) return false
      if (quickFilter === 'favorite' && !favoriteKeys.has(item.libraryKey)) return false
      if (quickFilter === 'fast' && getTempoCategory(item.bpm).id !== 'fast') return false
      if (quickFilter === 'slow' && getTempoCategory(item.bpm).id !== 'slow') return false
      if (quickFilter === 'lyrics' && !(typeof item.lyricsText === 'string' && item.lyricsText.trim())) {
        return false
      }
      if (quickFilter === 'youtube' && !item.youtubeUrl) return false
      if (!q) return true
      const hay = [
        item.title,
        item.artist,
        item.subtitle,
        item.key,
        item.leaderNote,
        item.arrangement,
        item.teamName,
        item.lyricsText,
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })

    return sortLibrarySongs(list, sortBy, {
      favoriteKeys,
      pinFavorites: groupBy === 'none',
    })
  }, [librarySongs, query, quickFilter, teamFilter, keyFilter, groupBy, sortBy, favoriteKeys])

  const groupedSections = useMemo(() => {
    if (groupBy === 'none') {
      return [{ id: 'all', title: '', items: filtered }]
    }
    const buckets = new Map()
    for (const item of filtered) {
      let bucketId = ''
      let bucketTitle = ''
      if (groupBy === 'key') {
        const k = String(item.key || 'G').trim().toUpperCase()
        bucketId = k
        bucketTitle = `${k} Key`
      } else if (groupBy === 'tempo') {
        const t = getTempoCategory(item.bpm)
        bucketId = t.id
        bucketTitle = t.label
      } else if (groupBy === 'initial') {
        const g = getKoreanInitialGroup(item.title)
        bucketId = g
        bucketTitle = g === 'A-Z' ? '영문 (A-Z)' : `${g}`
      }
      if (!buckets.has(bucketId)) {
        buckets.set(bucketId, { id: bucketId, title: bucketTitle, items: [] })
      }
      buckets.get(bucketId).items.push(item)
    }

    const sections = Array.from(buckets.values())
    if (groupBy === 'key') {
      const order = MUSICAL_KEYS.map((k) => k.toUpperCase())
      sections.sort((a, b) => {
        const ia = order.indexOf(a.id)
        const ib = order.indexOf(b.id)
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
      })
    } else if (groupBy === 'tempo') {
      const order = ['fast', 'medium', 'slow']
      sections.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
    } else if (groupBy === 'initial') {
      sections.sort((a, b) => a.id.localeCompare(b.id, 'ko'))
    }
    return sections
  }, [filtered, groupBy])

  const previewIndex = useMemo(
    () => (previewKey ? filtered.findIndex((i) => i.libraryKey === previewKey) : -1),
    [filtered, previewKey]
  )
  const previewItem = previewIndex >= 0 ? filtered[previewIndex] : null

  const openPreview = (item) => {
    setPreviewKey(item.libraryKey)
    setPreviewZoom(1)
    setPreviewShowYt(false)
    setPreviewShowLyrics(false)
  }

  const closePreview = () => {
    setPreviewKey('')
    setPreviewShowYt(false)
    setPreviewShowLyrics(false)
  }

  // Keyboard navigation while large preview lightbox is open
  useEffect(() => {
    if (!isOpen || !previewItem) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        closePreview()
      } else if (e.key === 'ArrowLeft' && previewIndex > 0) {
        setPreviewKey(filtered[previewIndex - 1].libraryKey)
        setPreviewShowYt(false)
        setPreviewShowLyrics(false)
      } else if (e.key === 'ArrowRight' && previewIndex < filtered.length - 1) {
        setPreviewKey(filtered[previewIndex + 1].libraryKey)
        setPreviewShowYt(false)
        setPreviewShowLyrics(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, previewItem, previewIndex, filtered])

  if (!isOpen) return null

  const addActionLabel = selectedTargetConti
    ? `「${selectedTargetConti.title.slice(0, 11)}」에 추가`
    : '새 콘티 만들어 추가'

  const handleReuse = (item, e) => {
    if (e) e.stopPropagation()
    const freshSong = cloneLibrarySongForConti(item)
    if (onAddSongToTargetConti) {
      const resolvedId = onAddSongToTargetConti(effectiveTargetId, freshSong)
      if (resolvedId) {
        if (effectiveTargetId === '__NEW__') {
          setSelectedTargetContiId(resolvedId)
          setAddedToast(`새 콘티를 만들고 「${item.title}」 악보를 추가했습니다! 계속 곡을 더 넣을 수 있어요.`)
        } else {
          const targetName = selectedTargetConti?.title || '선택한 콘티'
          setAddedToast(`「${targetName}」에 「${item.title}」 추가됨!`)
        }
        setSessionAddedCount((c) => c + 1)
      }
    } else if (canAddToActiveConti && activeConti) {
      onAddSongToConti?.(freshSong)
    } else {
      onCreateContiWithSong?.(freshSong)
    }
    setJustAddedKey(item.libraryKey)
    setTimeout(() => setJustAddedKey(''), 1500)
  }

  const renderCard = (item) => {
    const ytWatch = buildYoutubeWatchUrl(item.youtubeUrl)
    const isJustAdded = justAddedKey === item.libraryKey
    const isFav = favoriteKeys.has(item.libraryKey)
    const hasLyrics = Boolean(typeof item.lyricsText === 'string' && item.lyricsText.trim())
    const tempo = getTempoCategory(item.bpm)

    return (
      <article key={item.libraryKey} className={`library-card ${isFav ? 'is-fav' : ''}`}>
        <div
          className="library-card-main library-card-clickable"
          role="button"
          tabIndex={0}
          onClick={() => openPreview(item)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              openPreview(item)
            }
          }}
          title="눌러서 A4 악보 크게 미리보기"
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
              <Music2 size={20} />
              <span>{item.sheetType === 'vector' ? '벡터 악보' : '코드 악보'}</span>
              <span className="library-thumb-zoom-hint" aria-hidden="true">
                <Maximize2 size={11} />
              </span>
            </div>
          )}

          <div className="library-card-info">
            <div className="library-card-top">
              <strong className="library-card-title">{item.title}</strong>
              <div className="library-card-top-right">
                <button
                  type="button"
                  className={`library-fav-btn ${isFav ? 'active' : ''}`}
                  onClick={(e) => toggleFavorite(item.libraryKey, e)}
                  title={isFav ? '즐겨찾기 해제' : '자주 부르는 곡으로 즐겨찾기'}
                  aria-label={isFav ? '즐겨찾기 해제' : '즐겨찾기 추가'}
                >
                  <Star size={13} fill={isFav ? 'currentColor' : 'none'} />
                </button>
                <span className="library-key-badge">{item.key}</span>
              </div>
            </div>
            <div className="library-card-meta">
              <span>{item.artist || '찬양팀 악보'}</span>
              <span>· {item.bpm || 76} BPM</span>
              <span className={`library-tempo-tag is-${tempo.id}`}>{tempo.shortLabel}</span>
              {item.teamName && <span className="library-team-tag">{item.teamName}</span>}
            </div>

            <div className="library-usage-row">
              <span className="library-date-chip">
                <Calendar size={11} />
                <span>{formatLastUsedLabel(item.lastUsedDate)}</span>
              </span>
              {item.usageCount > 0 && (
                <span className="library-count-chip">사용 {item.usageCount}회</span>
              )}
              {hasLyrics && (
                <span className="library-lyrics-chip" title="가사 저장됨 (PPT 즉시 생성 가능)">
                  <FileText size={10} />
                  <span>가사 ✓</span>
                </span>
              )}
              {ytWatch && (
                <a
                  href={ytWatch}
                  target="_blank"
                  rel="noreferrer"
                  className="library-yt-chip"
                  onClick={(e) => e.stopPropagation()}
                  title="연결된 유튜브 레퍼런스 열기"
                >
                  <CirclePlay size={11} />
                  <span>유튜브</span>
                  <ExternalLink size={10} />
                </a>
              )}
            </div>

            {item.leaderNote && <p className="library-note-preview">{item.leaderNote}</p>}
          </div>
        </div>

        <div className="library-card-footer">
          <button
            type="button"
            className="btn-library-preview"
            onClick={() => openPreview(item)}
            title="A4 악보 크게 미리보기"
          >
            <Maximize2 size={13} />
            <span>크게 보기</span>
          </button>

          <button
            type="button"
            className={`btn-library-add ${isJustAdded ? 'added' : ''}`}
            onClick={(e) => handleReuse(item, e)}
          >
            {isJustAdded ? (
              <>
                <Check size={13} />
                <span>추가됨!</span>
              </>
            ) : (
              <>
                <Plus size={13} />
                <span>{addActionLabel}</span>
              </>
            )}
          </button>

          {item.fromArchiveOnly && onRemoveArchivedSong && (
            <button
              type="button"
              className="icon-btn-subtle library-remove-btn"
              onClick={() => onRemoveArchivedSong(item.libraryKey)}
              title="보관함에서 삭제"
              aria-label="보관함에서 삭제"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </article>
    )
  }

  return (
    <div
      className="modal-backdrop no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-library-title"
    >
      <div className="modal-panel modal-xl team-library-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <div className="modal-title-status-row">
              <h2 id="team-library-title">
                <FolderHeart size={19} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                우리 팀 악보 보관함 ({librarySongs.length}곡)
              </h2>
            </div>
            <p className="modal-subtitle">
              원하는 콘티를 선택하고, 제목·코드(음계/5도권)·템포·오래 안 부른 순으로 정렬해 바로 추가하세요.
            </p>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        <div className="modal-body team-library-body">
          {/* Target Conti Picker Bar */}
          <div id="library-target-conti-bar" className="library-target-conti-bar">
            <div className="library-target-conti-left">
              <span className="library-target-label">
                <ListMusic size={14} />
                <span>추가할 콘티</span>
              </span>
              <select
                id="select-library-target-conti"
                className="library-target-select"
                value={effectiveTargetId}
                onChange={(e) => setSelectedTargetContiId(e.target.value)}
                aria-label="악보를 추가할 대상 콘티 선택"
              >
                {editableContis.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.date ? `${c.date} · ` : ''}
                    {c.title} ({c.songs?.length || 0}곡)
                  </option>
                ))}
                <option value="__NEW__">+ 새 콘티 새로 만들어서 추가</option>
              </select>
            </div>

            <div className="library-target-conti-right">
              {sessionAddedCount > 0 && (
                <span className="library-session-count">+{sessionAddedCount}곡 추가됨</span>
              )}
              {selectedTargetConti && onOpenTargetConti && (
                <button
                  id="btn-library-open-target-conti"
                  type="button"
                  className="btn-library-open-conti"
                  onClick={() => onOpenTargetConti(selectedTargetConti.id)}
                >
                  <span>이 콘티 열기</span>
                  <ArrowRight size={13} />
                </button>
              )}
            </div>
          </div>

          {addedToast && (
            <div className="library-added-toast" role="status">
              <Check size={14} />
              <span>{addedToast}</span>
            </div>
          )}

          {/* Quick Category Pills */}
          <div className="library-quick-pills" role="tablist" aria-label="빠른 분류">
            {QUICK_FILTERS.map((f) => (
              <button
                key={f.id}
                id={`library-filter-${f.id}`}
                type="button"
                role="tab"
                aria-selected={quickFilter === f.id}
                className={`library-quick-pill ${quickFilter === f.id ? 'active' : ''}`}
                onClick={() => setQuickFilter(f.id)}
              >
                {f.id === 'favorite' && <Star size={12} />}
                <span>{f.label}</span>
                <em>{quickCounts[f.id]}</em>
              </button>
            ))}
          </div>

          {/* Search, Group & Rich Sort Toolbar */}
          <div className="library-toolbar">
            <div className="library-search-box">
              <Search size={15} />
              <input
                id="input-library-search"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="곡명, 아티스트, 키, 메모, 가사로 검색..."
              />
              {query && (
                <button
                  type="button"
                  className="icon-btn-subtle"
                  onClick={() => setQuery('')}
                  aria-label="검색어 지우기"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="library-filter-row">
              {teams.length > 0 && (
                <select
                  className="library-select"
                  value={teamFilter}
                  onChange={(e) => setTeamFilter(e.target.value)}
                  aria-label="찬양팀 필터"
                >
                  <option value="">전체 팀</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}

              <select
                className="library-select"
                value={keyFilter}
                onChange={(e) => setKeyFilter(e.target.value)}
                aria-label="키 필터"
              >
                <option value="">전체 Key</option>
                {MUSICAL_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {k} Key
                  </option>
                ))}
              </select>

              <select
                id="select-library-group"
                className="library-select"
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value)}
                aria-label="묶어보기 기준"
              >
                <option value="none">기본 목록</option>
                <option value="key">Key별 묶기</option>
                <option value="tempo">템포별 묶기</option>
                <option value="initial">가나다 초성별</option>
              </select>

              <label className="library-sort-wrap">
                <ArrowUpDown size={12} />
                <select
                  id="select-library-sort"
                  className="library-select library-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="정렬 기준"
                >
                  {LIBRARY_SORT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* Grouped or Flat Library Grid */}
          {filtered.length === 0 ? (
            <div className="library-empty">
              <Music2 size={28} />
              <strong>조건에 맞는 보관 악보가 없습니다</strong>
              <p>
                필터를 초기화하거나 콘티에 악보를 추가하면 자동으로 이 보관함에 정리되어 다음 예배 때도 바로 꺼내 쓸 수 있습니다.
              </p>
              {(quickFilter !== 'all' || keyFilter || teamFilter || query) && (
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => {
                    setQuickFilter('all')
                    setKeyFilter('')
                    setTeamFilter('')
                    setQuery('')
                  }}
                >
                  필터 전체 초기화
                </button>
              )}
            </div>
          ) : (
            <div className="library-sections-wrap">
              {groupedSections.map((sec) => (
                <section key={sec.id} className="library-group-section">
                  {sec.title && (
                    <div className="library-group-header">
                      <Layers size={13} />
                      <strong>{sec.title}</strong>
                      <span>{sec.items.length}곡</span>
                    </div>
                  )}
                  <div className="library-grid">{sec.items.map(renderCard)}</div>
                </section>
              ))}
            </div>
          )}
        </div>

        {/* Full-Size A4 Sheet Preview Lightbox */}
        {previewItem && (
          <div
            id="library-preview-lightbox"
            className="library-preview-backdrop"
            onClick={closePreview}
            role="dialog"
            aria-modal="true"
            aria-label={`${previewItem.title} 악보 크게 보기`}
          >
            <div className="library-preview-dialog" onClick={(e) => e.stopPropagation()}>
              <div className="library-preview-head">
                <div className="library-preview-title">
                  <button
                    type="button"
                    className={`library-fav-btn ${favoriteKeys.has(previewItem.libraryKey) ? 'active' : ''}`}
                    onClick={(e) => toggleFavorite(previewItem.libraryKey, e)}
                    aria-label="즐겨찾기 토글"
                  >
                    <Star
                      size={15}
                      fill={favoriteKeys.has(previewItem.libraryKey) ? 'currentColor' : 'none'}
                    />
                  </button>
                  <h3>{previewItem.title}</h3>
                  <span className="library-key-badge">{previewItem.key} Key</span>
                  <span className="library-preview-bpm">{previewItem.bpm || 76} BPM</span>
                </div>

                <div className="library-preview-controls">
                  {previewItem.youtubeUrl && (
                    <button
                      type="button"
                      className={`viewer-yt-btn ${previewShowYt ? 'active' : ''}`}
                      onClick={() => setPreviewShowYt((v) => !v)}
                    >
                      <CirclePlay size={13} />
                      <span>{previewShowYt ? '음원 닫기' : '레퍼런스 듣기'}</span>
                    </button>
                  )}
                  {typeof previewItem.lyricsText === 'string' && previewItem.lyricsText.trim() && (
                    <button
                      type="button"
                      className={`library-preview-pill-btn ${previewShowLyrics ? 'active' : ''}`}
                      onClick={() => setPreviewShowLyrics((v) => !v)}
                    >
                      <FileText size={13} />
                      <span>저장된 가사</span>
                    </button>
                  )}
                  <div className="zoom-cluster">
                    <button
                      type="button"
                      className="icon-btn-subtle"
                      onClick={() => setPreviewZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
                      aria-label="악보 축소"
                    >
                      <ZoomOut size={14} />
                    </button>
                    <button
                      type="button"
                      className="zoom-readout"
                      onClick={() => setPreviewZoom(1)}
                    >
                      {Math.round(previewZoom * 100)}%
                    </button>
                    <button
                      type="button"
                      className="icon-btn-subtle"
                      onClick={() => setPreviewZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                      aria-label="악보 확대"
                    >
                      <ZoomIn size={14} />
                    </button>
                  </div>
                  <button
                    id="btn-close-library-preview"
                    type="button"
                    className="icon-btn-subtle"
                    onClick={closePreview}
                    aria-label="미리보기 닫기"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {previewShowYt && previewItem.youtubeUrl && (
                <div className="library-preview-yt-slot">
                  <YoutubeReferenceBar
                    song={previewItem}
                    canEdit={false}
                    onClose={() => setPreviewShowYt(false)}
                  />
                </div>
              )}

              {previewShowLyrics && previewItem.lyricsText && (
                <div className="library-preview-lyrics-drawer">
                  <strong>저장된 가사 (콘티 추가 시 PPT 즉시 사용 가능)</strong>
                  <pre>{previewItem.lyricsText}</pre>
                </div>
              )}

              <div className="library-preview-stage">
                <div
                  className="library-preview-a4-wrap"
                  style={{ width: `min(100%, ${Math.round(680 * previewZoom)}px)` }}
                >
                  <div className="a4-paper-frame">
                    <SheetMusicRenderer
                      song={previewItem}
                      songIndex={previewIndex}
                      totalSongs={filtered.length}
                      contiTitle="우리 팀 악보 보관함"
                      contiDate={previewItem.lastUsedDate || ''}
                    />
                  </div>
                </div>
              </div>

              <div className="library-preview-foot">
                <div className="library-preview-nav">
                  <button
                    id="btn-library-preview-prev"
                    type="button"
                    className="btn-secondary-sm"
                    disabled={previewIndex <= 0}
                    onClick={() => {
                      setPreviewKey(filtered[previewIndex - 1].libraryKey)
                      setPreviewShowYt(false)
                      setPreviewShowLyrics(false)
                    }}
                  >
                    <ChevronLeft size={14} />
                    <span>이전 악보</span>
                  </button>
                  <span className="library-preview-counter">
                    {previewIndex + 1} / {filtered.length}
                  </span>
                  <button
                    id="btn-library-preview-next"
                    type="button"
                    className="btn-secondary-sm"
                    disabled={previewIndex >= filtered.length - 1}
                    onClick={() => {
                      setPreviewKey(filtered[previewIndex + 1].libraryKey)
                      setPreviewShowYt(false)
                      setPreviewShowLyrics(false)
                    }}
                  >
                    <span>다음 악보</span>
                    <ChevronRight size={14} />
                  </button>
                </div>

                <div className="library-preview-foot-right">
                  <select
                    className="library-preview-conti-select"
                    value={effectiveTargetId}
                    onChange={(e) => setSelectedTargetContiId(e.target.value)}
                    aria-label="미리보기에서 추가할 콘티 선택"
                  >
                    {editableContis.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.songs?.length || 0}곡)
                      </option>
                    ))}
                    <option value="__NEW__">+ 새 콘티에 추가</option>
                  </select>
                  <button
                    id="btn-library-preview-add"
                    type="button"
                    className="btn-primary-sm"
                    onClick={() => handleReuse(previewItem)}
                  >
                    {justAddedKey === previewItem.libraryKey ? (
                      <>
                        <Check size={14} />
                        <span>콘티에 추가됨!</span>
                      </>
                    ) : (
                      <>
                        <Plus size={14} />
                        <span>{addActionLabel}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

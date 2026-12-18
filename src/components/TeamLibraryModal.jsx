import React, { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'
import {
  ArrowRight,
  ArrowUpDown,
  BookMarked,
  Calendar,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CirclePlay,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderHeart,
  Globe,
  ImagePlus,
  KeyRound,
  Layers,
  Link2,
  ListMusic,
  Loader2,
  Lock,
  Maximize2,
  MessageSquareText,
  Music2,
  Plus,
  Search,
  Share2,
  Square,
  Star,
  Trash2,
  Upload,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import QuickSheetBatchUploader from './QuickSheetBatchUploader'
import SheetMusicRenderer from './SheetMusicRenderer'
import YoutubeReferenceBar from './YoutubeReferenceBar'
import {
  buildKakaoLibraryText,
  buildLibrarySharePayload,
  cloneLibrarySongForConti,
  downloadLibraryJson,
  formatLastUsedLabel,
  getKoreanInitialGroup,
  getTempoCategory,
  LIBRARY_SORT_OPTIONS,
  loadFavoriteLibraryKeys,
  parseImportedLibraryPayload,
  saveFavoriteLibraryKeys,
  sortLibrarySongs,
} from '../utils/songLibrary'
import { publishSharedLibrary } from '../utils/storage'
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
  user = null,
  teams = [],
  editableContis = [],
  songbooks = [],
  activeConti,
  canAddToActiveConti = true,
  onAddSongToConti,
  onAddSongToTargetConti,
  onAddSongsToTargetConti,
  onAddSongsToSongbook,
  onCreateContiWithSong,
  onOpenTargetConti,
  onRemoveArchivedSong,
  onImportSongsToMyLibrary,
  onOpenSharedLibraryPreview,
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

  // Direct batch upload & multi-select state
  const [uploadPanelOpen, setUploadPanelOpen] = useState(false)
  const [selectedLibKeys, setSelectedLibKeys] = useState(() => new Set())

  // My Library Share Panel state
  const [sharePanelOpen, setSharePanelOpen] = useState(false)
  const [shareTitle, setShareTitle] = useState('')
  const [shareScope, setShareScope] = useState('all') // 'all' | 'filtered' | 'favorite'
  const [shareAccessMode, setShareAccessMode] = useState('public') // 'public' | 'pin' | 'team'
  const [sharePin, setSharePin] = useState('1225')
  const [shareTeamId, setShareTeamId] = useState('')
  const [shareExpiresDays, setShareExpiresDays] = useState(30)
  const [sharePublishing, setSharePublishing] = useState(false)
  const [shareError, setShareError] = useState('')
  const [shareResult, setShareResult] = useState(null) // { id, url, qrDataUrl, payload, accessMode, pin, teamName, expiresInDays }
  const [shareCopied, setShareCopied] = useState('') // 'url' | 'kakao' | ''
  const importFileInputRef = useRef(null)

  // Target Selector state ('__NEW__', an editable conti ID, or 'songbook:<id>')
  const defaultTargetId = useMemo(() => {
    if (canAddToActiveConti && activeConti?.id) {
      if (editableContis.some((c) => c.id === activeConti.id)) return activeConti.id
      if (songbooks.some((b) => b.id === activeConti.id)) return `songbook:${activeConti.id}`
    }
    if (editableContis.length > 0) return editableContis[0].id
    if (songbooks.length > 0) return `songbook:${songbooks[0].id}`
    return '__NEW__'
  }, [canAddToActiveConti, activeConti?.id, editableContis, songbooks])

  const [selectedTargetContiId, setSelectedTargetContiId] = useState(defaultTargetId)
  const wasOpenRef = useRef(false)

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setSelectedTargetContiId(defaultTargetId)
      setAddedToast('')
      setSessionAddedCount(0)
      setUploadPanelOpen(false)
      setSelectedLibKeys(new Set())
      setSharePanelOpen(false)
      setShareError('')
      setShareResult(null)
      setShareTitle(user?.name ? `${user.name}님의 악보 보관함` : '내 악보 보관함')
      setShareTeamId(teams[0]?.id || '')
    }
    wasOpenRef.current = isOpen
  }, [isOpen, defaultTargetId, user?.name, teams])

  const effectiveTargetId = useMemo(() => {
    if (selectedTargetContiId === '__NEW__') return '__NEW__'
    if (selectedTargetContiId.startsWith('songbook:')) {
      const bookId = selectedTargetContiId.slice('songbook:'.length)
      if (songbooks.some((b) => b.id === bookId)) return selectedTargetContiId
    }
    if (editableContis.some((c) => c.id === selectedTargetContiId)) return selectedTargetContiId
    return defaultTargetId
  }, [selectedTargetContiId, editableContis, songbooks, defaultTargetId])

  const selectedTargetSongbook = useMemo(() => {
    if (!effectiveTargetId.startsWith('songbook:')) return null
    const bookId = effectiveTargetId.slice('songbook:'.length)
    return songbooks.find((b) => b.id === bookId) || null
  }, [effectiveTargetId, songbooks])

  const selectedTargetConti = useMemo(
    () =>
      effectiveTargetId === '__NEW__' || selectedTargetSongbook
        ? null
        : editableContis.find((c) => c.id === effectiveTargetId) || null,
    [effectiveTargetId, editableContis, selectedTargetSongbook]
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

  const songsToShare = useMemo(() => {
    if (shareScope === 'filtered') return filtered
    if (shareScope === 'favorite') {
      return librarySongs.filter((item) => favoriteKeys.has(item.libraryKey))
    }
    return librarySongs
  }, [shareScope, filtered, librarySongs, favoriteKeys])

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

  const shortTargetLabel = (title = '', max = 10) => {
    const t = String(title || '').trim()
    return t.length > max ? `${t.slice(0, max - 1).trim()}…` : t
  }

  const addActionLabel = selectedTargetSongbook
    ? `📖「${shortTargetLabel(selectedTargetSongbook.title, 10)}」에 담기`
    : selectedTargetConti
      ? `「${shortTargetLabel(selectedTargetConti.title, 11)}」에 추가`
      : '새 콘티 만들어 추가'

  const handleReuse = (item, e) => {
    if (e) e.stopPropagation()
    const freshSong = cloneLibrarySongForConti(item)
    if (selectedTargetSongbook && onAddSongsToSongbook) {
      onAddSongsToSongbook(selectedTargetSongbook.id, [freshSong])
      setAddedToast(`📖「${selectedTargetSongbook.title}」 악보집에 「${item.title}」을 담았습니다!`)
      setSessionAddedCount((c) => c + 1)
    } else if (onAddSongToTargetConti) {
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

  const toggleSelectLibSong = (libraryKey, e) => {
    if (e) e.stopPropagation()
    setSelectedLibKeys((prev) => {
      const next = new Set(prev)
      if (next.has(libraryKey)) next.delete(libraryKey)
      else next.add(libraryKey)
      return next
    })
  }

  const handleSelectAllFiltered = () => {
    const visibleKeys = filtered.map((s) => s.libraryKey)
    if (visibleKeys.length === 0) return
    setSelectedLibKeys((prev) => {
      const allChecked = visibleKeys.every((k) => prev.has(k))
      const next = new Set(prev)
      if (allChecked) {
        visibleKeys.forEach((k) => next.delete(k))
      } else {
        visibleKeys.forEach((k) => next.add(k))
      }
      return next
    })
  }

  const handleBatchSendSelected = () => {
    if (selectedLibKeys.size === 0) return
    const pickedSongs = librarySongs
      .filter((s) => selectedLibKeys.has(s.libraryKey))
      .map((s) => cloneLibrarySongForConti(s))
    if (pickedSongs.length === 0) return

    if (selectedTargetSongbook && onAddSongsToSongbook) {
      onAddSongsToSongbook(selectedTargetSongbook.id, pickedSongs)
      setAddedToast(
        `선택한 ${pickedSongs.length}곡을 📖「${selectedTargetSongbook.title}」 악보집에 한꺼번에 담았습니다!`
      )
      setSessionAddedCount((c) => c + pickedSongs.length)
    } else if (onAddSongsToTargetConti) {
      const resolvedId = onAddSongsToTargetConti(effectiveTargetId, pickedSongs)
      if (resolvedId) {
        if (effectiveTargetId === '__NEW__') {
          setSelectedTargetContiId(resolvedId)
          setAddedToast(`새 콘티를 만들고 선택한 ${pickedSongs.length}곡을 한꺼번에 담았습니다!`)
        } else {
          const targetName = selectedTargetConti?.title || '선택한 콘티'
          setAddedToast(`「${targetName}」에 선택한 ${pickedSongs.length}곡을 한꺼번에 담았습니다!`)
        }
        setSessionAddedCount((c) => c + pickedSongs.length)
      }
    } else {
      pickedSongs.forEach((song) => {
        if (onAddSongToTargetConti) onAddSongToTargetConti(effectiveTargetId, song)
        else onAddSongToConti?.(song)
      })
      setSessionAddedCount((c) => c + pickedSongs.length)
    }
    setSelectedLibKeys(new Set())
  }

  const handleCommitDirectLibraryUpload = (songs) => {
    if (!Array.isArray(songs) || songs.length === 0) return
    const saved = onImportSongsToMyLibrary?.(songs, { sourceTitle: '직접 올린 악보' })
    setUploadPanelOpen(false)
    setAddedToast(`악보 ${saved || songs.length}곡을 내 악보 보관함에 한꺼번에 저장했습니다!`)
  }

  const handlePublishMyLibrary = async () => {
    if (songsToShare.length === 0) {
      setShareError('선택한 범위에 공유할 악보가 없습니다.')
      return
    }
    const effectiveMode =
      shareAccessMode === 'team' && !shareTeamId ? 'public' : shareAccessMode
    if (effectiveMode === 'pin' && String(sharePin || '').trim().length < 4) {
      setShareError('비밀번호(PIN)는 4자리 이상으로 입력해 주세요.')
      return
    }

    setSharePublishing(true)
    setShareError('')
    try {
      const payload = buildLibrarySharePayload(songsToShare, {
        title: shareTitle,
        ownerName: user?.name || '워십북 사용자',
      })
      const published = await publishSharedLibrary(payload, {
        accessMode: effectiveMode,
        pin: effectiveMode === 'pin' ? sharePin : '',
        teamId: effectiveMode === 'team' ? shareTeamId : null,
        expiresInDays: shareExpiresDays,
      })
      const qrDataUrl = await QRCode.toDataURL(published.url, {
        width: 196,
        margin: 1,
        color: { dark: '#1C1917', light: '#FFFFFF' },
      })
      const selectedTeam = teams.find((t) => t.id === shareTeamId)
      setShareResult({
        id: published.id,
        url: published.url,
        qrDataUrl,
        payload,
        accessMode: effectiveMode,
        pin: effectiveMode === 'pin' ? sharePin : '',
        teamName: published.teamName || selectedTeam?.name || '',
        expiresInDays: shareExpiresDays,
      })
    } catch (err) {
      setShareError(err?.message || '보관함 공유 링크 생성에 실패했습니다.')
    } finally {
      setSharePublishing(false)
    }
  }

  const handleCopyShareText = async (text, type) => {
    try {
      await navigator.clipboard.writeText(text)
      setShareCopied(type)
      setTimeout(() => setShareCopied(''), 2000)
    } catch {
      setShareError('복사에 실패했습니다. 링크를 직접 선택해 복사해 주세요.')
    }
  }

  const handleDownloadJson = () => {
    if (songsToShare.length === 0) {
      setShareError('내보낼 악보가 없습니다.')
      return
    }
    downloadLibraryJson(songsToShare, {
      title: shareTitle || '내 악보 보관함',
      ownerName: user?.name || '워십북 사용자',
    })
    setAddedToast(`내 악보 보관함 ${songsToShare.length}곡을 파일(.json)로 저장했습니다!`)
  }

  const handleImportFileChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'))
        const normalized = parseImportedLibraryPayload(parsed)
        if (!normalized) {
          setAddedToast('올바른 워십북 악보 보관함(.json) 파일이 아닙니다.')
          return
        }
        const count = onImportSongsToMyLibrary?.(normalized.songs, {
          sourceTitle: normalized.title,
        })
        setAddedToast(
          `「${normalized.title}」에서 ${count || normalized.songs.length}곡을 내 악보 보관함으로 가져왔습니다!`
        )
      } catch {
        setAddedToast('보관함 JSON 파일을 읽는 데 실패했습니다.')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const renderCard = (item) => {
    const ytWatch = buildYoutubeWatchUrl(item.youtubeUrl)
    const isJustAdded = justAddedKey === item.libraryKey
    const isFav = favoriteKeys.has(item.libraryKey)
    const isSelected = selectedLibKeys.has(item.libraryKey)
    const hasLyrics = Boolean(typeof item.lyricsText === 'string' && item.lyricsText.trim())
    const tempo = getTempoCategory(item.bpm)

    return (
      <article
        key={item.libraryKey}
        className={`library-card ${isFav ? 'is-fav' : ''} ${isSelected ? 'is-selected' : ''}`}
      >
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
              <div className="library-card-title-row">
                <button
                  type="button"
                  className={`batch-check-btn library-card-check ${isSelected ? 'checked' : ''}`}
                  onClick={(e) => toggleSelectLibSong(item.libraryKey, e)}
                  aria-pressed={isSelected}
                  aria-label={`${item.title} 일괄 선택`}
                  title={isSelected ? '선택 해제' : '여러 곡 한꺼번에 담기 선택'}
                >
                  {isSelected ? <CheckSquare size={15} /> : <Square size={15} />}
                </button>
                <strong className="library-card-title">{item.title}</strong>
              </div>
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
              <span>{item.artist || '내 악보'}</span>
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
                내 악보 보관함 ({librarySongs.length}곡)
              </h2>
            </div>
            <p className="modal-subtitle">
              악보 사진 여러 장을 한꺼번에 올리고, 코드·제목별로 정리해 예배 콘티나 나만의 악보집에 바로 담으세요.
            </p>
          </div>
          <div className="library-header-actions">
            {user && onImportSongsToMyLibrary && (
              <button
                id="btn-open-library-upload"
                type="button"
                className={`btn-primary-sm btn-library-upload-toggle ${uploadPanelOpen ? 'active' : ''}`}
                onClick={() => {
                  setUploadPanelOpen((v) => !v)
                  setSharePanelOpen(false)
                }}
                title="악보 이미지 여러 장을 선택·드래그·붙여넣기로 한꺼번에 보관함에 저장합니다"
              >
                <ImagePlus size={14} />
                <span>{uploadPanelOpen ? '추가 닫기' : '+ 악보 바로 추가'}</span>
              </button>
            )}
            <button
              id="btn-open-library-share"
              type="button"
              className={`btn-library-share-toggle ${sharePanelOpen ? 'active' : ''}`}
              onClick={() => {
                setSharePanelOpen((v) => !v)
                setUploadPanelOpen(false)
                setShareError('')
              }}
              title="내 악보 보관함을 링크·QR·카카오톡·파일로 공유합니다"
            >
              <Share2 size={14} />
              <span>{sharePanelOpen ? '공유 닫기' : '내 보관함 공유'}</span>
            </button>
            {onImportSongsToMyLibrary && (
              <>
                <input
                  ref={importFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={handleImportFileChange}
                />
                <button
                  id="btn-import-library-file"
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => importFileInputRef.current?.click()}
                  title="공유받은 보관함 파일(.json)을 내 악보 보관함으로 가져옵니다"
                >
                  <Upload size={13} />
                  <span>파일 가져오기</span>
                </button>
              </>
            )}
            <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
              <X size={20} />
            </button>
          </div>
        </header>

        <div className="modal-body team-library-body">
          {/* Direct Multi-Image Sheet Uploader */}
          {uploadPanelOpen && user && onImportSongsToMyLibrary && (
            <QuickSheetBatchUploader
              targetLabel="내 악보 보관함"
              onCommitSongs={handleCommitDirectLibraryUpload}
              onClose={() => setUploadPanelOpen(false)}
            />
          )}
          {/* Expandable My Library Share Panel */}
          {sharePanelOpen && (
            <section id="library-share-panel" className="library-share-panel" aria-label="내 악보 보관함 공유">
              <div className="library-share-head">
                <div>
                  <h3>
                    <Share2 size={15} />
                    <span>내 악보 보관함 공유하기</span>
                  </h3>
                  <p>
                    공유 링크를 받은 사람은 내 악보를 크게 보고, 버튼 한 번으로 자기 악보 보관함에 저장할 수 있습니다.
                  </p>
                </div>
                <button
                  id="btn-download-library-json"
                  type="button"
                  className="btn-secondary-sm"
                  disabled={songsToShare.length === 0}
                  onClick={handleDownloadJson}
                  title="보관함을 JSON 파일로 저장해 카톡·이메일로 직접 보낼 수 있습니다"
                >
                  <Download size={13} />
                  <span>파일 백업 (.json)</span>
                </button>
              </div>

              <div className="library-share-controls">
                <div className="library-share-field">
                  <label htmlFor="input-library-share-title">공유 보관함 이름</label>
                  <input
                    id="input-library-share-title"
                    type="text"
                    value={shareTitle}
                    onChange={(e) => {
                      setShareTitle(e.target.value)
                      setShareResult(null)
                    }}
                    placeholder="예: 김은혜 인도자 주일 찬양 보관함"
                  />
                </div>

                <div className="library-share-field">
                  <label>공유할 악보 범위</label>
                  <div className="library-share-pills" role="group">
                    <button
                      type="button"
                      className={`library-share-pill ${shareScope === 'all' ? 'active' : ''}`}
                      onClick={() => {
                        setShareScope('all')
                        setShareResult(null)
                      }}
                    >
                      전체 보관함 ({librarySongs.length}곡)
                    </button>
                    <button
                      type="button"
                      className={`library-share-pill ${shareScope === 'filtered' ? 'active' : ''}`}
                      onClick={() => {
                        setShareScope('filtered')
                        setShareResult(null)
                      }}
                    >
                      현재 필터 결과 ({filtered.length}곡)
                    </button>
                    <button
                      type="button"
                      className={`library-share-pill ${shareScope === 'favorite' ? 'active' : ''}`}
                      onClick={() => {
                        setShareScope('favorite')
                        setShareResult(null)
                      }}
                    >
                      ★ 즐겨찾기만 ({quickCounts.favorite}곡)
                    </button>
                  </div>
                </div>

                <div className="library-share-row">
                  <div className="library-share-field">
                    <label>열람 권한</label>
                    <div className="library-share-pills" role="group">
                      <button
                        id="library-share-mode-public"
                        type="button"
                        className={`library-share-pill ${shareAccessMode === 'public' ? 'active' : ''}`}
                        onClick={() => {
                          setShareAccessMode('public')
                          setShareResult(null)
                        }}
                      >
                        <Globe size={12} />
                        <span>링크로 바로 열람</span>
                      </button>
                      <button
                        id="library-share-mode-pin"
                        type="button"
                        className={`library-share-pill ${shareAccessMode === 'pin' ? 'active' : ''}`}
                        onClick={() => {
                          setShareAccessMode('pin')
                          setShareResult(null)
                        }}
                      >
                        <KeyRound size={12} />
                        <span>PIN 비밀번호</span>
                      </button>
                      {teams.length > 0 && (
                        <button
                          id="library-share-mode-team"
                          type="button"
                          className={`library-share-pill ${shareAccessMode === 'team' ? 'active' : ''}`}
                          onClick={() => {
                            setShareAccessMode('team')
                            setShareResult(null)
                          }}
                        >
                          <Users size={12} />
                          <span>찬양팀 전용</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {shareAccessMode === 'pin' && (
                    <div className="library-share-field is-compact">
                      <label htmlFor="input-library-share-pin">
                        <Lock size={11} /> PIN (4~6자리)
                      </label>
                      <input
                        id="input-library-share-pin"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={sharePin}
                        onChange={(e) => {
                          setSharePin(e.target.value.replace(/\s+/g, ''))
                          setShareResult(null)
                        }}
                        placeholder="1225"
                      />
                    </div>
                  )}

                  {shareAccessMode === 'team' && teams.length > 0 && (
                    <div className="library-share-field is-compact">
                      <label htmlFor="select-library-share-team">공유할 찬양팀</label>
                      <select
                        id="select-library-share-team"
                        className="library-select"
                        value={shareTeamId}
                        onChange={(e) => {
                          setShareTeamId(e.target.value)
                          setShareResult(null)
                        }}
                      >
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="library-share-field is-compact">
                    <label htmlFor="select-library-share-expiry">유효기간</label>
                    <select
                      id="select-library-share-expiry"
                      className="library-select"
                      value={shareExpiresDays}
                      onChange={(e) => {
                        setShareExpiresDays(Number(e.target.value))
                        setShareResult(null)
                      }}
                    >
                      <option value={7}>7일</option>
                      <option value={30}>30일</option>
                      <option value={0}>무제한</option>
                    </select>
                  </div>

                  <div className="library-share-submit-wrap">
                    <button
                      id="btn-publish-library-share"
                      type="button"
                      className="btn-primary-sm"
                      disabled={sharePublishing || songsToShare.length === 0}
                      onClick={handlePublishMyLibrary}
                    >
                      {sharePublishing ? (
                        <>
                          <Loader2 size={13} className="spin-icon" />
                          <span>링크 생성 중...</span>
                        </>
                      ) : (
                        <>
                          <Link2 size={13} />
                          <span>{songsToShare.length}곡 공유 링크 만들기</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {shareError && (
                <div className="library-share-error" role="alert">
                  {shareError}
                </div>
              )}

              {shareResult && (
                <div id="library-share-result" className="library-share-result">
                  <div className="library-share-qr">
                    <img src={shareResult.qrDataUrl} alt="내 악보 보관함 공유 QR 코드" />
                    <span>QR 스캔으로 바로 받기</span>
                  </div>
                  <div className="library-share-result-info">
                    <div className="library-share-result-badge">
                      <Check size={13} />
                      <span>
                        공유 링크 발급 완료 ({shareResult.payload.songs.length}곡
                        {shareResult.accessMode === 'pin' ? ` · PIN ${shareResult.pin}` : ''}
                        {shareResult.accessMode === 'team' ? ` · ${shareResult.teamName} 전용` : ''})
                      </span>
                    </div>
                    <div className="library-share-url-row">
                      <input
                        id="input-library-share-url"
                        type="text"
                        readOnly
                        value={shareResult.url}
                        onFocus={(e) => e.target.select()}
                      />
                      <button
                        id="btn-copy-library-share-url"
                        type="button"
                        className="btn-primary-sm"
                        onClick={() => handleCopyShareText(shareResult.url, 'url')}
                      >
                        {shareCopied === 'url' ? <Check size={13} /> : <Copy size={13} />}
                        <span>{shareCopied === 'url' ? '복사됨!' : '링크 복사'}</span>
                      </button>
                    </div>
                    <div className="library-share-result-actions">
                      <button
                        id="btn-copy-library-kakao"
                        type="button"
                        className="btn-secondary-sm"
                        onClick={() =>
                          handleCopyShareText(
                            buildKakaoLibraryText(shareResult.payload, shareResult.url, {
                              accessMode: shareResult.accessMode,
                              pin: shareResult.pin,
                              teamName: shareResult.teamName,
                              expiresInDays: shareResult.expiresInDays,
                            }),
                            'kakao'
                          )
                        }
                      >
                        {shareCopied === 'kakao' ? <Check size={13} /> : <MessageSquareText size={13} />}
                        <span>{shareCopied === 'kakao' ? '카톡 문구 복사됨!' : '카카오톡 안내문 복사'}</span>
                      </button>
                      {onOpenSharedLibraryPreview && (
                        <button
                          id="btn-preview-shared-library"
                          type="button"
                          className="btn-secondary-sm"
                          onClick={() => onOpenSharedLibraryPreview(shareResult.id)}
                        >
                          <Eye size={13} />
                          <span>받는 사람 화면 미리보기</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Target Conti / Songbook Picker Bar */}
          <div id="library-target-conti-bar" className="library-target-conti-bar">
            <div className="library-target-conti-left">
              <span className="library-target-label">
                {selectedTargetSongbook ? <BookMarked size={14} /> : <ListMusic size={14} />}
                <span>담을 곳</span>
              </span>
              <select
                id="select-library-target-conti"
                className="library-target-select"
                value={effectiveTargetId}
                onChange={(e) => setSelectedTargetContiId(e.target.value)}
                aria-label="악보를 담을 대상 콘티 또는 악보집 선택"
              >
                <optgroup label="📋 예배 콘티">
                  {editableContis.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.date ? `${c.date} · ` : ''}
                      {c.title} ({c.songs?.length || 0}곡)
                    </option>
                  ))}
                  <option value="__NEW__">+ 새 콘티 새로 만들어서 추가</option>
                </optgroup>
                {songbooks.length > 0 && (
                  <optgroup label="📖 나만의 악보집">
                    {songbooks.map((b) => (
                      <option key={`sb-${b.id}`} value={`songbook:${b.id}`}>
                        📖 {b.title} ({b.songs?.length || 0}곡)
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div className="library-target-conti-right">
              {sessionAddedCount > 0 && (
                <span className="library-session-count">+{sessionAddedCount}곡 담김</span>
              )}
              {(selectedTargetConti || selectedTargetSongbook) && onOpenTargetConti && (
                <button
                  id="btn-library-open-target-conti"
                  type="button"
                  className="btn-library-open-conti"
                  onClick={() =>
                    onOpenTargetConti(
                      selectedTargetSongbook ? selectedTargetSongbook.id : selectedTargetConti.id
                    )
                  }
                >
                  <span>{selectedTargetSongbook ? '이 악보집 열기' : '이 콘티 열기'}</span>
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

          {/* Multi-Select Batch Action Bar */}
          {filtered.length > 0 && (
            <div
              id="library-batch-bar"
              className={`library-batch-bar ${selectedLibKeys.size > 0 ? 'has-selection' : ''}`}
            >
              <div className="library-batch-left">
                <button
                  id="btn-library-select-all"
                  type="button"
                  className="btn-secondary-sm"
                  onClick={handleSelectAllFiltered}
                >
                  <CheckSquare size={13} />
                  <span>표시된 {filtered.length}곡 전체 선택</span>
                </button>
                {selectedLibKeys.size > 0 && (
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => setSelectedLibKeys(new Set())}
                  >
                    선택 해제 ({selectedLibKeys.size})
                  </button>
                )}
                {selectedLibKeys.size === 0 && (
                  <span className="batch-hint-inline">
                    카드 왼쪽 체크박스로 여러 악보를 고르면 콘티나 나만의 악보집에 한꺼번에 담을 수 있습니다
                  </span>
                )}
              </div>
              <button
                id="btn-library-batch-send"
                type="button"
                className="btn-primary-sm"
                disabled={selectedLibKeys.size === 0}
                onClick={handleBatchSendSelected}
              >
                <Plus size={13} />
                <span>
                  {selectedLibKeys.size > 0
                    ? `선택한 ${selectedLibKeys.size}곡 ${
                        selectedTargetSongbook
                          ? `📖「${shortTargetLabel(selectedTargetSongbook.title, 10)}」에 담기`
                          : selectedTargetConti
                            ? `「${shortTargetLabel(selectedTargetConti.title, 10)}」에 담기`
                            : '새 콘티에 담기'
                      }`
                    : '여러 곡 체크 후 한꺼번에 담기'}
                </span>
              </button>
            </div>
          )}

          {/* Grouped or Flat Library Grid */}
          {filtered.length === 0 ? (
            <div className="library-empty">
              {!user ? <Lock size={28} /> : <Music2 size={28} />}
              <strong>
                {!user
                  ? '로그인 후 내 악보 보관함을 확인하세요'
                  : librarySongs.length === 0
                    ? '아직 내 악보 보관함에 저장된 악보가 없습니다'
                    : '조건에 맞는 보관 악보가 없습니다'}
              </strong>
              <p>
                {!user
                  ? '로그인이 되지 않은 상태에서는 이전 작업 악보가 표시되지 않습니다. 로그인하면 저장해 둔 내 악보 보관함이 바로 불러와집니다.'
                  : librarySongs.length === 0
                    ? '악보 사진 여러 장을 한꺼번에 올리면 제목과 원곡 키가 자동 정리되어 언제든 콘티와 악보집에 꺼내 쓸 수 있습니다.'
                    : '필터를 초기화하거나 악보 사진 여러 장을 바로 추가해 보관함을 채워보세요.'}
              </p>
              <div className="songbook-empty-quick-actions">
                {user && onImportSongsToMyLibrary && !uploadPanelOpen && (
                  <button
                    type="button"
                    className="btn-primary-sm"
                    onClick={() => setUploadPanelOpen(true)}
                  >
                    <ImagePlus size={14} />
                    <span>+ 악보 사진 여러 장 바로 올리기</span>
                  </button>
                )}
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
                      contiTitle="내 악보 보관함"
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

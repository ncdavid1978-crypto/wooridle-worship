import React, { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'
import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  Check,
  CirclePlay,
  Copy,
  ExternalLink,
  Headphones,
  Layers,
  List,
  ListMusic,
  Music2,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import {
  getAllPopularTeamSongs,
  getPopularTeamById,
  POPULAR_WORSHIP_TEAMS,
} from '../data/popularWorshipTeams'
import {
  getRecommendedSongById,
  RECOMMENDED_CONTI_SETS,
  RECOMMENDED_WORSHIP_SONGS,
  WORSHIP_THEMES,
} from '../data/recommendedWorshipSongs'
import {
  FULL_WORSHIP_SONG_INDEX,
  INDEX_KEY_NOTES,
  INDEX_KEY_ORDER,
} from '../data/worshipSongIndex'
import { createBlankSong } from '../data/worshipCatalog'
import {
  getKoreanInitialGroup,
  getTempoCategory,
  sortLibrarySongs,
} from '../utils/songLibrary'
import { MUSICAL_KEYS } from '../utils/transpose'
import {
  formatLastSyncedTime,
  formatPublishDateLabel,
  isWithinRecentDays,
} from '../utils/worshipUpdates'
import { buildYoutubeSearchUrl } from '../utils/youtube'
import YoutubeReferenceBar from './YoutubeReferenceBar'

const REC_SORT_OPTIONS = [
  { id: 'key-asc', label: '코드(Key) 음계순 (C→B)' },
  { id: 'key-fifth', label: '코드 5도권순 (C→G→D→A)' },
  { id: 'title-asc', label: '노래 제목순 (ㄱ→ㅎ)' },
  { id: 'bpm-desc', label: '빠른 찬양순 (BPM 높은 순)' },
  { id: 'bpm-asc', label: '느린 경배순 (BPM 낮은 순)' },
  { id: 'artist', label: '아티스트·팀별순' },
]

const KEY_RIBBON_ORDER = ['C', 'D', 'Eb', 'E', 'F', 'G', 'A', 'Bb', 'B', 'Db', 'Ab', 'F#']
const INDEX_KEY_RIBBON = ['A', 'Ab', 'B', 'Bb', 'C', 'D', 'E', 'Eb', 'F', 'G', 'minor']
const INDEX_INITIAL_ORDER = ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ', 'A-Z']

function normalizeSongTitleKey(title = '') {
  return String(title || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9가-힣]/g, '')
}

function isMinorKey(k = '') {
  return /m$/i.test(String(k || '').trim())
}

export default function RecommendedSongsModal({
  isOpen,
  onClose,
  initialDeepLink = null,
  editableContis = [],
  activeConti,
  canAddToActiveConti = true,
  onAddSongsToTargetConti,
  onOpenTargetConti,
  onSearchSheetForSong,
  liveUpdates = null,
  liveLoading = false,
  liveError = '',
  onRefreshLiveUpdates,
}) {
  const [activeTab, setActiveTab] = useState(() => initialDeepLink?.tab || 'teams') // 'teams' | 'index' | 'latest' | 'songs' | 'sets'
  const [selectedTeamId, setSelectedTeamId] = useState(
    () =>
      (initialDeepLink?.team &&
        POPULAR_WORSHIP_TEAMS.some((t) => t.id === initialDeepLink.team) &&
        initialDeepLink.team) ||
      POPULAR_WORSHIP_TEAMS[0].id
  )
  const [latestTeamFilter, setLatestTeamFilter] = useState('all')
  const [playingSong, setPlayingSong] = useState(null)

  // Dedicated Song Title Index ("곡목록만 보기") state
  const [indexViewMode, setIndexViewMode] = useState(() => initialDeepLink?.mode || 'key') // 'key' | 'initial' | 'latest'
  const [indexQuery, setIndexQuery] = useState('')
  const [indexKeyFilter, setIndexKeyFilter] = useState(() => initialDeepLink?.key || '')
  const [indexInitialFilter, setIndexInitialFilter] = useState('')

  // Share Panel state (Link / QR / Native Share / KakaoTalk list copy)
  const [sharePanelOpen, setSharePanelOpen] = useState(false)
  const [shareQrDataUrl, setShareQrDataUrl] = useState('')
  const [copiedShareType, setCopiedShareType] = useState('')

  // Detailed Directory ("가사·주제별 상세") state
  const [query, setQuery] = useState('')
  const [selectedKey, setSelectedKey] = useState('')
  const [selectedTheme, setSelectedTheme] = useState('')
  const [tempoFilter, setTempoFilter] = useState('all') // 'all' | 'fast' | 'medium' | 'slow'
  const [groupBy, setGroupBy] = useState('key') // 'key' | 'theme' | 'initial' | 'none'
  const [sortBy, setSortBy] = useState('key-asc')
  const [justAddedId, setJustAddedId] = useState('')
  const [toastMsg, setToastMsg] = useState('')
  const [sessionAddedCount, setSessionAddedCount] = useState(0)

  const defaultTargetId = useMemo(() => {
    if (canAddToActiveConti && activeConti?.id) return activeConti.id
    if (editableContis.length > 0) return editableContis[0].id
    return '__NEW__'
  }, [canAddToActiveConti, activeConti?.id, editableContis])

  const [selectedTargetContiId, setSelectedTargetContiId] = useState(defaultTargetId)
  const wasOpenRef = useRef(false)
  const playerDockRef = useRef(null)

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setSelectedTargetContiId(defaultTargetId)
      setToastMsg('')
      setSessionAddedCount(0)
      setSharePanelOpen(false)
      setCopiedShareType('')
    }
    if (!isOpen && wasOpenRef.current) {
      setPlayingSong(null)
      setSharePanelOpen(false)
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

  const playableByTitleMap = useMemo(() => {
    const map = new Map()
    for (const s of getAllPopularTeamSongs()) {
      const k = normalizeSongTitleKey(s.title)
      if (k && !map.has(k)) map.set(k, s)
    }
    return map
  }, [])

  // Preserve the exact curated 366-song chord index verbatim, enriching matching titles with live YouTube links if available
  const fullSongIndex = useMemo(() => {
    const liveList = Array.isArray(liveUpdates?.latestSongs) ? liveUpdates.latestSongs : []
    if (liveList.length === 0) return FULL_WORSHIP_SONG_INDEX

    const liveByNorm = new Map()
    for (const live of liveList) {
      if (!live?.youtubeUrl) continue
      const norm = normalizeSongTitleKey(live.title)
      if (norm && !liveByNorm.has(norm)) {
        liveByNorm.set(norm, live)
      }
    }

    return FULL_WORSHIP_SONG_INDEX.map((item) => {
      if (item.youtubeUrl) return item
      const matched = liveByNorm.get(normalizeSongTitleKey(item.title))
      if (!matched) return item
      return {
        ...item,
        youtubeUrl: matched.youtubeUrl,
        artist: item.artist || matched.teamName || '',
      }
    })
  }, [liveUpdates])

  const indexKeyCounts = useMemo(() => {
    const map = { minor: 0 }
    for (const item of fullSongIndex) {
      if (isMinorKey(item.key)) {
        map.minor += 1
      } else if (item.key) {
        map[item.key] = (map[item.key] || 0) + 1
      }
    }
    return map
  }, [fullSongIndex])

  const indexInitialCounts = useMemo(() => {
    const map = {}
    for (const item of fullSongIndex) {
      const g = getKoreanInitialGroup(item.title)
      map[g] = (map[g] || 0) + 1
    }
    return map
  }, [fullSongIndex])

  const indexLatestCount = useMemo(
    () => fullSongIndex.filter((s) => s.isLatest).length,
    [fullSongIndex]
  )

  const filteredIndexSongs = useMemo(() => {
    const q = indexQuery.trim().toLowerCase()
    return fullSongIndex.filter((item) => {
      if (indexViewMode === 'latest' && !item.isLatest) return false
      if (indexKeyFilter) {
        if (indexKeyFilter === 'minor') {
          if (!isMinorKey(item.key)) return false
        } else if (String(item.key || '').toUpperCase() !== indexKeyFilter.toUpperCase()) {
          return false
        }
      }
      if (indexInitialFilter) {
        if (getKoreanInitialGroup(item.title) !== indexInitialFilter) return false
      }
      if (!q) return true
      const hay = [item.title, item.alias, item.artist, item.key].join(' ').toLowerCase()
      return hay.includes(q)
    })
  }, [fullSongIndex, indexViewMode, indexKeyFilter, indexInitialFilter, indexQuery])

  const groupedIndexSections = useMemo(() => {
    const buckets = new Map()
    if (indexViewMode === 'key' || indexViewMode === 'latest') {
      for (const item of filteredIndexSongs) {
        const k = item.key || '기타'
        if (!buckets.has(k)) {
          buckets.set(k, {
            id: k,
            title: k === '기타' ? '키 미지정' : `${k}코드`,
            note: indexViewMode === 'key' ? INDEX_KEY_NOTES[k] || '' : '',
            items: [],
          })
        }
        buckets.get(k).items.push(item)
      }
      return Array.from(buckets.values()).sort((a, b) => {
        const ia = INDEX_KEY_ORDER.indexOf(a.id)
        const ib = INDEX_KEY_ORDER.indexOf(b.id)
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
      })
    }

    // 가나다 초성별 (ㄱ. ㄴ. ㄷ. ... A-Z)
    const sortedAlpha = [...filteredIndexSongs].sort((a, b) => a.title.localeCompare(b.title, 'ko'))
    for (const item of sortedAlpha) {
      const g = getKoreanInitialGroup(item.title)
      const label = g === 'A-Z' ? 'A ~ Z' : `${g}.`
      if (!buckets.has(g)) buckets.set(g, { id: g, title: label, note: '', items: [] })
      buckets.get(g).items.push(item)
    }
    return Array.from(buckets.values()).sort((a, b) => {
      const ia = INDEX_INITIAL_ORDER.indexOf(a.id)
      const ib = INDEX_INITIAL_ORDER.indexOf(b.id)
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
    })
  }, [filteredIndexSongs, indexViewMode])

  const selectedTeam = useMemo(() => getPopularTeamById(selectedTeamId), [selectedTeamId])

  const selectedTeamLiveSongs = useMemo(() => {
    const list = liveUpdates?.byTeam?.[selectedTeam.id]
    return Array.isArray(list) ? list : []
  }, [liveUpdates, selectedTeam.id])

  const latestFeedItems = useMemo(() => {
    const raw = Array.isArray(liveUpdates?.latestSongs) ? liveUpdates.latestSongs : []
    if (latestTeamFilter === 'all') return raw
    return raw.filter((item) => item.teamId === latestTeamFilter)
  }, [liveUpdates, latestTeamFilter])

  const recentNewCount = useMemo(() => {
    const raw = Array.isArray(liveUpdates?.latestSongs) ? liveUpdates.latestSongs : []
    return raw.filter((item) => isWithinRecentDays(item.publishedAt, 14)).length
  }, [liveUpdates])

  const fallbackCuratedShowcase = useMemo(() => {
    const all = getAllPopularTeamSongs()
    if (latestTeamFilter === 'all') return all
    return all.filter((item) => item.teamId === latestTeamFilter)
  }, [latestTeamFilter])

  const keyCounts = useMemo(() => {
    const map = {}
    for (const s of RECOMMENDED_WORSHIP_SONGS) {
      map[s.key] = (map[s.key] || 0) + 1
    }
    return map
  }, [])

  const filteredSongs = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = RECOMMENDED_WORSHIP_SONGS.filter((item) => {
      if (selectedKey && item.key.toUpperCase() !== selectedKey.toUpperCase()) return false
      if (selectedTheme && !(item.themes || []).includes(selectedTheme)) return false
      if (tempoFilter !== 'all' && getTempoCategory(item.bpm).id !== tempoFilter) return false
      if (!q) return true
      const hay = [item.title, item.key, item.lyricHook, item.artist, ...(item.themes || [])]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
    return sortLibrarySongs(list, sortBy)
  }, [query, selectedKey, selectedTheme, tempoFilter, sortBy])

  const groupedSections = useMemo(() => {
    if (groupBy === 'none') {
      return [{ id: 'all', title: '', items: filteredSongs }]
    }
    const buckets = new Map()
    for (const item of filteredSongs) {
      let bucketId = ''
      let bucketTitle = ''
      if (groupBy === 'key') {
        bucketId = item.key.toUpperCase()
        bucketTitle = `${item.key} Key`
      } else if (groupBy === 'theme') {
        const primary = item.themes?.[0] || '기타'
        bucketId = primary
        bucketTitle = primary
      } else if (groupBy === 'initial') {
        const g = getKoreanInitialGroup(item.title)
        bucketId = g
        bucketTitle = g === 'A-Z' ? '영문 (A-Z)' : g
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
    } else if (groupBy === 'theme') {
      sections.sort((a, b) => {
        const ia = WORSHIP_THEMES.indexOf(a.id)
        const ib = WORSHIP_THEMES.indexOf(b.id)
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
      })
    } else if (groupBy === 'initial') {
      sections.sort((a, b) => a.id.localeCompare(b.id, 'ko'))
    }
    return sections
  }, [filteredSongs, groupBy])

  const shareContext = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}${window.location.pathname || '/'}`
        : 'https://wooridle-worship-ukjf.vercel.app/'
    const params = new URLSearchParams()
    params.set('recommended', '1')
    params.set('tab', activeTab)

    let viewTitle = `워십북 추천 찬양 선곡집 (${fullSongIndex.length}곡)`
    let viewLabel = `전체 ${fullSongIndex.length}곡`
    let songLines = []

    if (activeTab === 'index') {
      params.set('mode', indexViewMode)
      if (indexKeyFilter) params.set('key', indexKeyFilter)
      const keyName = indexKeyFilter
        ? indexKeyFilter === 'minor'
          ? '단조(Am·Bm·Dm·Em)'
          : `${indexKeyFilter}코드`
        : ''
      if (indexViewMode === 'latest') {
        viewLabel = `★ 최신 CCM·워십${keyName ? ` · ${keyName}` : ''} (${filteredIndexSongs.length}곡)`
      } else if (keyName) {
        viewLabel = `코드별 곡목록 · ${keyName} (${filteredIndexSongs.length}곡)`
      } else {
        viewLabel = `코드별 전체 곡목록 (${filteredIndexSongs.length}곡)`
      }
      if (filteredIndexSongs.length <= 120) {
        songLines = filteredIndexSongs.map(
          (s) => `• [${s.key}] ${s.title}${s.alias ? ` (${s.alias})` : ''}${s.isLatest ? ' ★' : ''}`
        )
      } else {
        const preview = filteredIndexSongs.slice(0, 40)
        songLines = [
          ...preview.map(
            (s) => `• [${s.key}] ${s.title}${s.alias ? ` (${s.alias})` : ''}${s.isLatest ? ' ★' : ''}`
          ),
          `... 외 ${filteredIndexSongs.length - preview.length}곡 더 보기 (아래 링크에서 전체 ${filteredIndexSongs.length}곡 확인)`,
        ]
      }
    } else if (activeTab === 'teams') {
      params.set('team', selectedTeam.id)
      const teamSongs = [...selectedTeamLiveSongs.slice(0, 5), ...selectedTeam.songs]
      viewLabel = `인기 예배팀 · ${selectedTeam.name} (${teamSongs.length}곡)`
      songLines = teamSongs.map((s) => `• ${s.key ? `[${s.key}] ` : ''}${s.title}`)
    } else if (activeTab === 'latest') {
      const items = latestFeedItems.length > 0 ? latestFeedItems : fallbackCuratedShowcase
      viewLabel = `실시간 최신 신곡 (${items.length}곡)`
      songLines = items.slice(0, 30).map((s) => `• ${s.teamName ? `[${s.teamName}] ` : ''}${s.title}`)
    } else if (activeTab === 'songs') {
      viewLabel = `가사·주제별 추천 찬양 (${filteredSongs.length}곡)`
      songLines = filteredSongs.slice(0, 50).map((s) => `• [${s.key}] ${s.title} - ${s.artist}`)
    } else if (activeTab === 'sets') {
      viewLabel = `4곡 추천 콘티 세트 (${RECOMMENDED_CONTI_SETS.length}종)`
      songLines = RECOMMENDED_CONTI_SETS.map((set) => `• ${set.title} (${set.keyFlow})`)
    }

    const shareUrl = `${origin}?${params.toString()}`
    const shareText = [
      `📖 ${viewTitle}`,
      `📌 ${viewLabel}`,
      '',
      ...songLines,
      '',
      `👉 바로 열기: ${shareUrl}`,
    ].join('\n')

    return {
      shareUrl,
      viewTitle,
      viewLabel,
      shareText,
    }
  }, [
    activeTab,
    fullSongIndex.length,
    indexViewMode,
    indexKeyFilter,
    filteredIndexSongs,
    selectedTeam,
    selectedTeamLiveSongs,
    latestFeedItems,
    fallbackCuratedShowcase,
    filteredSongs,
  ])

  useEffect(() => {
    if (!isOpen || !sharePanelOpen || !shareContext.shareUrl) return
    let cancelled = false
    QRCode.toDataURL(shareContext.shareUrl, { width: 180, margin: 1 })
      .then((url) => {
        if (!cancelled) setShareQrDataUrl(url)
      })
      .catch(() => {
        if (!cancelled) setShareQrDataUrl('')
      })
    return () => {
      cancelled = true
    }
  }, [isOpen, sharePanelOpen, shareContext.shareUrl])

  if (!isOpen) return null

  const copyTextSafe = async (text) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        return true
      }
    } catch {
      // fall back to textarea copy
    }
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return ok
    } catch {
      return false
    }
  }

  const handleCopyShareLink = async () => {
    const ok = await copyTextSafe(shareContext.shareUrl)
    if (ok) {
      setCopiedShareType('link')
      setToastMsg('선곡집 바로가기 링크를 복사했습니다! 카톡방에 붙여넣어 공유하세요.')
      setTimeout(() => setCopiedShareType(''), 1800)
    }
  }

  const handleCopyShareListText = async () => {
    const ok = await copyTextSafe(shareContext.shareText)
    if (ok) {
      setCopiedShareType('text')
      setToastMsg('현재 선곡집 목록과 링크를 복사했습니다! 카톡·메모장에 붙여넣으세요.')
      setTimeout(() => setCopiedShareType(''), 1800)
    }
  }

  const handleNativeShareSongbook = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareContext.viewTitle,
          text: `${shareContext.viewTitle} · ${shareContext.viewLabel}`,
          url: shareContext.shareUrl,
        })
        setCopiedShareType('native')
        setToastMsg('찬양 선곡집을 공유했습니다!')
        setTimeout(() => setCopiedShareType(''), 1800)
        return
      } catch (err) {
        if (err?.name === 'AbortError') return
      }
    }
    await handleCopyShareListText()
  }

  const handlePlayInApp = (item) => {
    if (!item?.youtubeUrl) return
    if (playingSong?.youtubeUrl === item.youtubeUrl) {
      setPlayingSong(null)
      return
    }
    setPlayingSong({
      id: item.id || `play-${item.videoId || Date.now()}`,
      title: item.title,
      key: item.key || '',
      artist: item.artist || item.teamName || '',
      youtubeUrl: item.youtubeUrl,
    })
    if (activeTab === 'index' || activeTab === 'songs') {
      window.requestAnimationFrame(() => {
        playerDockRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      })
    }
  }

  const buildDraftSongFromRec = (item) => {
    const safeKey = item.key || 'G'
    const safeBpm = item.bpm || 74
    const artist = item.artist || item.teamName || ''
    const hook = item.lyricHook
      ? `[${item.themes?.[0] || 'Verse'}]\n${item.lyricHook}\n\n`
      : item.alias
        ? `[메모]\n${item.alias}\n\n`
        : ''
    return createBlankSong({
      title: item.title,
      key: safeKey,
      bpm: safeBpm,
      artist,
      youtubeUrl: item.youtubeUrl || '',
      sheetType: 'chordchart',
      chordChartText: `${hook}(※ 스튜디오에서 [악보 추가]로 악보 이미지를 연결하거나 코드를 입력해 주세요)`,
      leaderNote: item.themes?.length
        ? item.themes.join(' · ')
        : item.alias
          ? item.alias
          : item.publishedDate
            ? `${artist} (${item.publishedDate} 공개)`
            : artist,
    })
  }

  const handleAddSingleRec = (item) => {
    const newSong = buildDraftSongFromRec(item)
    const resolvedId = onAddSongsToTargetConti?.(effectiveTargetId, [newSong])
    if (resolvedId) {
      const keyLabel = item.key ? ` (${item.key})` : ''
      const ytHint = item.youtubeUrl ? ' · 유튜브 레퍼런스 자동 연결' : ''
      if (effectiveTargetId === '__NEW__') {
        setSelectedTargetContiId(resolvedId)
        setToastMsg(`새 콘티를 만들고 「${item.title}${keyLabel}」을 담았습니다${ytHint}!`)
      } else {
        const targetName = selectedTargetConti?.title || '선택한 콘티'
        setToastMsg(`「${targetName}」에 「${item.title}${keyLabel}」 추가됨${ytHint}!`)
      }
      setSessionAddedCount((c) => c + 1)
      setJustAddedId(item.id)
      setTimeout(() => setJustAddedId(''), 1400)
    }
  }

  const handleAddSet = (setItem) => {
    const recSongs = setItem.songIds.map(getRecommendedSongById).filter(Boolean)
    if (recSongs.length === 0) return
    const draftSongs = recSongs.map((s) => {
      const matched = playableByTitleMap.get(normalizeSongTitleKey(s.title))
      return buildDraftSongFromRec(matched ? { ...s, youtubeUrl: matched.youtubeUrl } : s)
    })
    const resolvedId = onAddSongsToTargetConti?.(effectiveTargetId, draftSongs, {
      newContiTitle: setItem.title,
    })
    if (resolvedId) {
      if (effectiveTargetId === '__NEW__') {
        setSelectedTargetContiId(resolvedId)
      }
      setSessionAddedCount((c) => c + draftSongs.length)
      setJustAddedId(setItem.id)
      setToastMsg(`「${setItem.title}」 ${draftSongs.length}곡을 콘티에 한꺼번에 담았습니다!`)
      setTimeout(() => setJustAddedId(''), 1600)
    }
  }

  const renderTitleOnlySongRow = (item, { showTeamTag = false, showDate = false, showNewBadge = false } = {}) => {
    const isPlayingThis = Boolean(item.youtubeUrl && playingSong?.youtubeUrl === item.youtubeUrl)
    const isAdded = justAddedId === item.id
    const isNew = showNewBadge && isWithinRecentDays(item.publishedAt, 14)
    const dateLabel = showDate ? formatPublishDateLabel(item.publishedAt || item.publishedDate) : ''

    return (
      <li
        key={item.id}
        className={`rec-title-row ${isPlayingThis ? 'is-playing' : ''} ${isAdded ? 'is-added' : ''}`}
      >
        <div className="rec-title-row-top">
          <button
            type="button"
            className="rec-title-row-hit"
            onClick={() => handlePlayInApp(item)}
            title={isPlayingThis ? '유튜브 플레이어 닫기' : '누르면 유튜브 화면이 열려 노래만 듣기 / 영상 보기로 들을 수 있습니다'}
          >
            {item.key && <span className="rec-index-key">{item.key}</span>}
            <span className="rec-title-row-main">
              <strong>{item.title}</strong>
              {showTeamTag && item.teamName && <span className="rec-video-team-tag">{item.teamName}</span>}
              {isNew && <span className="rec-index-new-tag">NEW</span>}
              {dateLabel && <span className="rec-title-row-date">{dateLabel}</span>}
            </span>
          </button>

          <div className="rec-title-row-actions">
            <button
              type="button"
              className={`rec-play-btn ${isPlayingThis ? 'playing' : ''}`}
              onClick={() => handlePlayInApp(item)}
              title={isPlayingThis ? '플레이어 닫기' : '누르면 유튜브 화면이 열려 노래만 듣기 / 영상 보기를 선택할 수 있습니다'}
            >
              {isPlayingThis ? <Headphones size={12} /> : <Play size={12} />}
              <span>{isPlayingThis ? '닫기' : '듣기'}</span>
            </button>
            <button
              type="button"
              className={`rec-act-add ${isAdded ? 'added' : ''}`}
              onClick={() => handleAddSingleRec(item)}
              title="곡 정보와 유튜브 레퍼런스를 함께 콘티에 담습니다"
            >
              {isAdded ? <Check size={12} /> : <Plus size={12} />}
              <span>{isAdded ? '담김!' : '담기'}</span>
            </button>
            {onSearchSheetForSong && (
              <button
                type="button"
                className="rec-act-btn"
                onClick={() => onSearchSheetForSong(item.title, item.key)}
                title="악보 검색창 열기"
              >
                <Search size={12} />
                <span>악보</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline YouTube Player opens right underneath the clicked song (영상 보기 / 노래만 듣기 선택) */}
        {isPlayingThis && playingSong && (
          <div className="rec-inline-player-slot">
            <YoutubeReferenceBar
              song={playingSong}
              canEdit={false}
              initialMode="video"
              persistMode={false}
              onClose={() => setPlayingSong(null)}
            />
          </div>
        )}
      </li>
    )
  }

  return (
    <div
      className="modal-backdrop no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="recommended-songs-title"
    >
      <div className="modal-panel modal-xl recommended-songs-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <div className="modal-title-status-row">
              <h2 id="recommended-songs-title">
                <BookOpen size={19} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                추천 찬양 선곡집 ({fullSongIndex.length}곡)
              </h2>
            </div>
            <p className="modal-subtitle">
              인기 예배팀 대표 찬양 바로 듣기, 가나다·코드별 전체 곡목록만 보기, 실시간 최신 신곡까지 한곳에서 선곡하세요.
            </p>
          </div>
          <div className="library-header-actions">
            <button
              id="btn-open-rec-share"
              type="button"
              className={`btn-library-share-toggle ${sharePanelOpen ? 'active' : ''}`}
              onClick={() => setSharePanelOpen((v) => !v)}
              title="현재 보고 있는 찬양 선곡집을 링크·QR·카카오톡으로 공유합니다"
            >
              <Share2 size={14} />
              <span>{sharePanelOpen ? '공유 닫기' : '선곡집 공유'}</span>
            </button>
            <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
              <X size={20} />
            </button>
          </div>
        </header>

        <div className="modal-body rec-modal-body">
          {/* Expandable Songbook Share Panel (Deep Link + QR + Native Share + KakaoTalk List Copy) */}
          {sharePanelOpen && (
            <section id="rec-share-panel" className="library-share-panel" aria-label="찬양 선곡집 공유">
              <div className="library-share-head">
                <div>
                  <h3>
                    <Share2 size={15} />
                    <span>찬양 선곡집 공유하기</span>
                  </h3>
                  <p>
                    지금 보고 있는 <strong>{shareContext.viewLabel}</strong> 화면을 링크·QR 코드·카톡 메시지로 바로 보낼 수 있습니다.
                  </p>
                </div>
              </div>

              <div className="library-share-result">
                {shareQrDataUrl && (
                  <div className="library-share-qr">
                    <img src={shareQrDataUrl} alt="추천 찬양 선곡집 공유 QR 코드" />
                    <span>QR 스캔으로 열기</span>
                  </div>
                )}
                <div className="library-share-result-info">
                  <span className="library-share-result-badge">
                    <BookOpen size={13} />
                    <span>{shareContext.viewLabel}</span>
                  </span>
                  <div className="library-share-url-row">
                    <input
                      id="input-rec-share-url"
                      type="text"
                      readOnly
                      value={shareContext.shareUrl}
                      onFocus={(e) => e.target.select()}
                      aria-label="찬양 선곡집 공유 주소"
                    />
                    <button
                      id="btn-rec-copy-link"
                      type="button"
                      className="btn-secondary-sm"
                      onClick={handleCopyShareLink}
                    >
                      {copiedShareType === 'link' ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedShareType === 'link' ? '복사됨 ✓' : '링크 복사'}</span>
                    </button>
                  </div>
                  <div className="library-share-result-actions">
                    <button
                      id="btn-rec-native-share"
                      type="button"
                      className="btn-primary-sm"
                      onClick={handleNativeShareSongbook}
                    >
                      {copiedShareType === 'native' ? <Check size={13} /> : <Share2 size={13} />}
                      <span>{copiedShareType === 'native' ? '공유 완료!' : '바로 공유하기'}</span>
                    </button>
                    <button
                      id="btn-rec-copy-text"
                      type="button"
                      className="btn-secondary-sm"
                      onClick={handleCopyShareListText}
                    >
                      {copiedShareType === 'text' ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedShareType === 'text' ? '목록 복사됨 ✓' : '카톡 · 목록 텍스트 복사'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Target Conti Picker Bar */}
          <div id="rec-target-conti-bar" className="library-target-conti-bar">
            <div className="library-target-conti-left">
              <span className="library-target-label">
                <ListMusic size={14} />
                <span>담을 콘티</span>
              </span>
              <select
                id="select-rec-target-conti"
                className="library-target-select"
                value={effectiveTargetId}
                onChange={(e) => setSelectedTargetContiId(e.target.value)}
                aria-label="추천 찬양을 담을 콘티 선택"
              >
                {editableContis.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.date ? `${c.date} · ` : ''}
                    {c.title} ({c.songs?.length || 0}곡)
                  </option>
                ))}
                <option value="__NEW__">+ 새 콘티 새로 만들어서 담기</option>
              </select>
            </div>
            <div className="library-target-conti-right">
              {sessionAddedCount > 0 && (
                <span className="library-session-count">+{sessionAddedCount}곡 담김</span>
              )}
              {selectedTargetConti && onOpenTargetConti && (
                <button
                  id="btn-rec-open-target-conti"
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

          {toastMsg && (
            <div className="library-added-toast" role="status">
              <Check size={14} />
              <span>{toastMsg}</span>
            </div>
          )}

          {/* Top Sticky YouTube Player for 2-Column Grid Tabs (곡목록만 보기 / 가사·주제별) */}
          {playingSong && (activeTab === 'index' || activeTab === 'songs') && (
            <div id="rec-live-player-dock" ref={playerDockRef} className="rec-live-player-dock">
              <YoutubeReferenceBar
                song={playingSong}
                canEdit={false}
                initialMode="video"
                persistMode={false}
                onClose={() => setPlayingSong(null)}
              />
            </div>
          )}

          {/* Mode Tabs */}
          <div className="rec-mode-tabs" role="tablist">
            <button
              id="tab-rec-teams"
              type="button"
              role="tab"
              aria-selected={activeTab === 'teams'}
              className={`rec-mode-tab ${activeTab === 'teams' ? 'active' : ''}`}
              onClick={() => setActiveTab('teams')}
            >
              <Users size={14} />
              <span>인기 예배팀별 ({POPULAR_WORSHIP_TEAMS.length}팀)</span>
            </button>
            <button
              id="tab-rec-index"
              type="button"
              role="tab"
              aria-selected={activeTab === 'index'}
              className={`rec-mode-tab ${activeTab === 'index' ? 'active' : ''}`}
              onClick={() => setActiveTab('index')}
            >
              <List size={14} />
              <span>곡목록만 보기 ({fullSongIndex.length}곡)</span>
            </button>
            <button
              id="tab-rec-latest"
              type="button"
              role="tab"
              aria-selected={activeTab === 'latest'}
              className={`rec-mode-tab ${activeTab === 'latest' ? 'active' : ''}`}
              onClick={() => setActiveTab('latest')}
            >
              <Radio size={14} />
              <span>실시간 최신 신곡</span>
              {recentNewCount > 0 && <em className="rec-tab-new-pill">NEW {recentNewCount}</em>}
            </button>
            <button
              id="tab-rec-songs"
              type="button"
              role="tab"
              aria-selected={activeTab === 'songs'}
              className={`rec-mode-tab ${activeTab === 'songs' ? 'active' : ''}`}
              onClick={() => setActiveTab('songs')}
            >
              <Music2 size={14} />
              <span>가사·주제별 ({RECOMMENDED_WORSHIP_SONGS.length}곡)</span>
            </button>
            <button
              id="tab-rec-sets"
              type="button"
              role="tab"
              aria-selected={activeTab === 'sets'}
              className={`rec-mode-tab ${activeTab === 'sets' ? 'active' : ''}`}
              onClick={() => setActiveTab('sets')}
            >
              <Sparkles size={14} />
              <span>4곡 세트 ({RECOMMENDED_CONTI_SETS.length}종)</span>
            </button>
          </div>

          {/* ============================================================
              TAB 1: POPULAR WORSHIP TEAMS (Click-to-Play + Per-Team Live Feed)
              ============================================================ */}
          {activeTab === 'teams' && (
            <div className="rec-teams-panel">
              {/* 10 Popular Worship Team Selector Pills */}
              <div className="rec-team-pills" role="group" aria-label="인기 예배팀 선택">
                {POPULAR_WORSHIP_TEAMS.map((team) => {
                  const liveCount = liveUpdates?.byTeam?.[team.id]?.length || 0
                  const hasRecent = (liveUpdates?.byTeam?.[team.id] || []).some((v) =>
                    isWithinRecentDays(v.publishedAt, 14)
                  )
                  const isActive = selectedTeam.id === team.id
                  return (
                    <button
                      key={team.id}
                      id={`rec-team-${team.id}`}
                      type="button"
                      className={`rec-team-pill ${isActive ? 'active' : ''}`}
                      style={isActive ? { '--team-accent': team.accent } : undefined}
                      onClick={() => setSelectedTeamId(team.id)}
                    >
                      <strong>{team.name}</strong>
                      <em>{team.songs.length + liveCount}</em>
                      {hasRecent && <span className="rec-team-new-dot" title="최근 신곡 있음" />}
                    </button>
                  )
                })}
              </div>

              {/* Selected Team Banner */}
              <div className="rec-team-banner" style={{ '--team-accent': selectedTeam.accent }}>
                <div className="rec-team-banner-info">
                  <div className="rec-team-banner-title">
                    <h3>{selectedTeam.name}</h3>
                    <span className="rec-team-en">{selectedTeam.englishName}</span>
                  </div>
                  <p>{selectedTeam.tagline}</p>
                </div>
                <div className="rec-team-banner-actions">
                  {onRefreshLiveUpdates && (
                    <button
                      id="btn-rec-refresh-team"
                      type="button"
                      className="rec-refresh-btn"
                      disabled={liveLoading}
                      onClick={() => onRefreshLiveUpdates(true)}
                      title="유튜브 공식 채널에서 최신 업로드 곡을 지금 확인합니다"
                    >
                      <RefreshCw size={13} className={liveLoading ? 'spin-icon' : ''} />
                      <span>{liveLoading ? '확인 중...' : '최신곡 업데이트'}</span>
                    </button>
                  )}
                  <a
                    href={selectedTeam.channelUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rec-channel-link"
                  >
                    <ExternalLink size={12} />
                    <span>공식 유튜브</span>
                  </a>
                </div>
              </div>

              {/* Per-Team Live Auto-Updated Uploads */}
              {selectedTeamLiveSongs.length > 0 && (
                <section className="rec-team-section">
                  <div className="rec-section-subhead">
                    <div className="rec-section-subhead-left">
                      <Radio size={14} className="rec-live-pulse-icon" />
                      <strong>{selectedTeam.name} 실시간 최신 업로드</strong>
                      <span className="rec-subhead-count">
                        자동 업데이트 · {selectedTeamLiveSongs.length}곡
                      </span>
                    </div>
                    {liveUpdates?.updatedAt && (
                      <span className="rec-synced-stamp">
                        최근 확인 {formatLastSyncedTime(liveUpdates.updatedAt)}
                      </span>
                    )}
                  </div>
                  <ul className="rec-title-only-list">
                    {selectedTeamLiveSongs.slice(0, 10).map((item) =>
                      renderTitleOnlySongRow(item, { showDate: true, showNewBadge: true })
                    )}
                  </ul>
                </section>
              )}

              {/* Curated Top Songs of Selected Team */}
              <section className="rec-team-section">
                <div className="rec-section-subhead">
                  <div className="rec-section-subhead-left">
                    <CirclePlay size={14} />
                    <strong>{selectedTeam.name} 대표 인기 찬양</strong>
                    <span className="rec-subhead-count">{selectedTeam.songs.length}곡 · 제목을 누르면 바로 들을 수 있습니다</span>
                  </div>
                </div>
                <ul className="rec-title-only-list">
                  {selectedTeam.songs.map((item) => renderTitleOnlySongRow(item))}
                </ul>
              </section>
            </div>
          )}

          {/* ============================================================
              TAB 2: COMPACT SONG TITLE INDEX ONLY ("곡목록만 보기")
              ============================================================ */}
          {activeTab === 'index' && (
            <div id="rec-index-panel" className="rec-index-panel">
              {/* View Mode Switch + Search Bar */}
              <div className="rec-index-top-bar">
                <div className="rec-index-mode-group" role="group" aria-label="곡목록 분류 기준">
                  <button
                    id="btn-index-mode-key"
                    type="button"
                    className={`rec-index-mode-btn ${indexViewMode === 'key' ? 'active' : ''}`}
                    onClick={() => {
                      setIndexViewMode('key')
                      setIndexInitialFilter('')
                    }}
                  >
                    코드(Key)별
                  </button>
                  <button
                    id="btn-index-mode-initial"
                    type="button"
                    className={`rec-index-mode-btn ${indexViewMode === 'initial' ? 'active' : ''}`}
                    onClick={() => setIndexViewMode('initial')}
                  >
                    가나다순 (ㄱ~ㅎ)
                  </button>
                  <button
                    id="btn-index-mode-latest"
                    type="button"
                    className={`rec-index-mode-btn ${indexViewMode === 'latest' ? 'active' : ''}`}
                    onClick={() => {
                      setIndexViewMode('latest')
                      setIndexInitialFilter('')
                    }}
                  >
                    ★ 최신 찬양만 ({indexLatestCount})
                  </button>
                </div>

                <div className="library-search-box rec-index-search">
                  <Search size={14} />
                  <input
                    id="input-rec-index-search"
                    type="text"
                    value={indexQuery}
                    onChange={(e) => setIndexQuery(e.target.value)}
                    placeholder="제목, 첫소절, 찬송가 번호(예: 찬 252), 영문제목 빠른 찾기..."
                  />
                  {indexQuery && (
                    <button
                      type="button"
                      className="icon-btn-subtle"
                      onClick={() => setIndexQuery('')}
                      aria-label="검색어 지우기"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>

              {/* 1-Tap Key Ribbon for Index */}
              <div className="rec-key-ribbon" role="group" aria-label="곡목록 코드 필터">
                <button
                  type="button"
                  className={`rec-key-pill ${indexKeyFilter === '' ? 'active' : ''}`}
                  onClick={() => setIndexKeyFilter('')}
                >
                  전체 Key <em>{fullSongIndex.length}</em>
                </button>
                {INDEX_KEY_RIBBON.map((k) => (
                  <button
                    key={k}
                    id={`rec-index-key-${k}`}
                    type="button"
                    className={`rec-key-pill ${indexKeyFilter === k ? 'active' : ''}`}
                    onClick={() => setIndexKeyFilter((prev) => (prev === k ? '' : k))}
                  >
                    <strong>{k === 'minor' ? '단조' : k}</strong>
                    <em>{indexKeyCounts[k] || 0}</em>
                  </button>
                ))}
              </div>

              {/* 1-Tap Korean Choseong Jump Ribbon (when in 가나다순 mode) */}
              {indexViewMode === 'initial' && (
                <div className="rec-initial-ribbon" role="group" aria-label="초성별 빠른 선택">
                  <button
                    type="button"
                    className={`rec-initial-pill ${indexInitialFilter === '' ? 'active' : ''}`}
                    onClick={() => setIndexInitialFilter('')}
                  >
                    전체
                  </button>
                  {INDEX_INITIAL_ORDER.filter((g) => (indexInitialCounts[g] || 0) > 0).map((g) => (
                    <button
                      key={g}
                      id={`rec-initial-${g}`}
                      type="button"
                      className={`rec-initial-pill ${indexInitialFilter === g ? 'active' : ''}`}
                      onClick={() => setIndexInitialFilter((prev) => (prev === g ? '' : g))}
                    >
                      <strong>{g}</strong>
                      <em>{indexInitialCounts[g]}</em>
                    </button>
                  ))}
                </div>
              )}

              {/* Compact Summary Line */}
              <div className="rec-index-meta-bar">
                <span>
                  표시 중 <strong>{filteredIndexSongs.length}곡</strong> · 코드별 찬양선곡집 + ★ 최신 CCM·워십 {indexLatestCount}곡
                </span>
                {(indexQuery || indexKeyFilter || indexInitialFilter) && (
                  <button
                    type="button"
                    className="rec-index-reset-btn"
                    onClick={() => {
                      setIndexQuery('')
                      setIndexKeyFilter('')
                      setIndexInitialFilter('')
                    }}
                  >
                    필터 초기화
                  </button>
                )}
              </div>

              {/* Pure Compact Song Title List */}
              {filteredIndexSongs.length === 0 ? (
                <div className="library-empty">
                  <List size={26} />
                  <strong>검색 조건에 맞는 찬양 제목이 없습니다</strong>
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => {
                      setIndexQuery('')
                      setIndexKeyFilter('')
                      setIndexInitialFilter('')
                    }}
                  >
                    전체 곡목록 보기
                  </button>
                </div>
              ) : (
                <div className="rec-index-sections">
                  {groupedIndexSections.map((sec) => (
                    <section key={sec.id} className="rec-index-section">
                      <div className="rec-index-section-head">
                        <strong>{sec.title}</strong>
                        <span>{sec.items.length}곡</span>
                      </div>
                      {sec.note && <p className="rec-index-section-note">{sec.note}</p>}
                      <ul className="rec-index-grid">
                        {sec.items.map((item) => {
                          const isAdded = justAddedId === item.id
                          const isPlayingThis =
                            item.youtubeUrl && playingSong?.youtubeUrl === item.youtubeUrl
                          return (
                            <li
                              key={item.id}
                              className={`rec-index-item ${isAdded ? 'is-added' : ''} ${isPlayingThis ? 'is-playing' : ''}`}
                            >
                              <button
                                type="button"
                                className="rec-index-title-hit"
                                onClick={() => handleAddSingleRec(item)}
                                title="누르면 선택한 콘티에 이 곡을 바로 담습니다"
                              >
                                {item.key && <span className="rec-index-key">{item.key}</span>}
                                <span className="rec-index-text">
                                  <strong>{item.title}</strong>
                                  {item.alias && <em>({item.alias})</em>}
                                </span>
                                {item.isLatest && <span className="rec-index-new-tag">★ 최신</span>}
                              </button>
                              <div className="rec-index-mini-actions">
                                <button
                                  type="button"
                                  className={`rec-idx-icon-btn is-add ${isAdded ? 'added' : ''}`}
                                  onClick={() => handleAddSingleRec(item)}
                                  title="콘티에 담기"
                                  aria-label={`${item.title} 콘티에 담기`}
                                >
                                  {isAdded ? <Check size={12} /> : <Plus size={12} />}
                                </button>
                                {onSearchSheetForSong && (
                                  <button
                                    type="button"
                                    className="rec-idx-icon-btn"
                                    onClick={() => onSearchSheetForSong(item.title, item.key)}
                                    title="악보 검색"
                                    aria-label={`${item.title} 악보 검색`}
                                  >
                                    <Search size={11} />
                                  </button>
                                )}
                                {item.youtubeUrl ? (
                                  <button
                                    type="button"
                                    className={`rec-idx-icon-btn is-yt ${isPlayingThis ? 'playing' : ''}`}
                                    onClick={() => handlePlayInApp(item)}
                                    title="앱 안에서 바로 듣기"
                                    aria-label={`${item.title} 바로 듣기`}
                                  >
                                    <Play size={11} />
                                  </button>
                                ) : (
                                  <a
                                    href={buildYoutubeSearchUrl(item.title, item.key, item.artist)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="rec-idx-icon-btn is-yt"
                                    title="유튜브에서 듣기"
                                    aria-label={`${item.title} 유튜브에서 듣기`}
                                  >
                                    <CirclePlay size={11} />
                                  </a>
                                )}
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ============================================================
              TAB 3: LIVE AUTO-UPDATING NEW RELEASES FEED
              ============================================================ */}
          {activeTab === 'latest' && (
            <div className="rec-latest-panel">
              <div className="rec-live-status-banner">
                <div className="rec-live-status-left">
                  <span className="rec-live-dot-badge">
                    <Radio size={13} />
                    <span>자동 업데이트</span>
                  </span>
                  <div>
                    <strong>10개 인기 예배팀 공식 유튜브 최신 신곡 피드</strong>
                    <p>
                      쇼츠·팟캐스트·설교·공지·예배 풀영상은 자동 제외되고 찬양 제목이 있는 신곡만 업데이트됩니다.
                      {liveUpdates?.updatedAt
                        ? ` (최근 동기화: ${formatLastSyncedTime(liveUpdates.updatedAt)} · ${liveUpdates.totalCount || 0}곡)`
                        : ''}
                    </p>
                  </div>
                </div>
                {onRefreshLiveUpdates && (
                  <button
                    id="btn-rec-refresh-live"
                    type="button"
                    className="rec-refresh-btn is-primary"
                    disabled={liveLoading}
                    onClick={() => onRefreshLiveUpdates(true)}
                  >
                    <RefreshCw size={13} className={liveLoading ? 'spin-icon' : ''} />
                    <span>{liveLoading ? '불러오는 중...' : '지금 업데이트 확인'}</span>
                  </button>
                )}
              </div>

              {/* Filter by team inside Latest Feed */}
              <div className="rec-theme-ribbon" role="group" aria-label="최신곡 팀 필터">
                <button
                  type="button"
                  className={`rec-theme-chip ${latestTeamFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setLatestTeamFilter('all')}
                >
                  전체 10팀
                </button>
                {POPULAR_WORSHIP_TEAMS.map((team) => (
                  <button
                    key={team.id}
                    type="button"
                    className={`rec-theme-chip ${latestTeamFilter === team.id ? 'active' : ''}`}
                    onClick={() => setLatestTeamFilter(team.id)}
                  >
                    {team.name}
                  </button>
                ))}
              </div>

              {liveError && latestFeedItems.length === 0 && (
                <div className="rec-live-fallback-note" role="status">
                  <span>
                    실시간 피드 안내: {liveError} 아래의 엄선된 인기 예배팀 찬양은 지금 바로 재생하고 콘티에 담을 수 있습니다.
                  </span>
                </div>
              )}

              {latestFeedItems.length > 0 ? (
                <ul className="rec-title-only-list">
                  {latestFeedItems.map((item) =>
                    renderTitleOnlySongRow(item, {
                      showTeamTag: true,
                      showDate: true,
                      showNewBadge: true,
                    })
                  )}
                </ul>
              ) : (
                <ul className="rec-title-only-list">
                  {fallbackCuratedShowcase.map((item) =>
                    renderTitleOnlySongRow(item, { showTeamTag: true })
                  )}
                </ul>
              )}
            </div>
          )}

          {/* ============================================================
              TAB 4: CODE / LYRICS THEME DIRECTORY (101 SONGS)
              ============================================================ */}
          {activeTab === 'songs' && (
            <>
              <div className="rec-key-ribbon" role="group" aria-label="코드(Key)별 빠른 선택">
                <button
                  type="button"
                  className={`rec-key-pill ${selectedKey === '' ? 'active' : ''}`}
                  onClick={() => setSelectedKey('')}
                >
                  전체 Key
                </button>
                {KEY_RIBBON_ORDER.map((k) => (
                  <button
                    key={k}
                    id={`rec-key-${k.replace('#', 'sharp')}`}
                    type="button"
                    className={`rec-key-pill ${selectedKey === k ? 'active' : ''}`}
                    onClick={() => setSelectedKey((prev) => (prev === k ? '' : k))}
                  >
                    <strong>{k}</strong>
                    <em>{keyCounts[k] || 0}</em>
                  </button>
                ))}
              </div>

              <div className="rec-theme-ribbon" role="group" aria-label="가사 주제별 필터">
                <button
                  type="button"
                  className={`rec-theme-chip ${selectedTheme === '' ? 'active' : ''}`}
                  onClick={() => setSelectedTheme('')}
                >
                  전체 주제
                </button>
                {WORSHIP_THEMES.map((theme) => (
                  <button
                    key={theme}
                    type="button"
                    className={`rec-theme-chip ${selectedTheme === theme ? 'active' : ''}`}
                    onClick={() => setSelectedTheme((prev) => (prev === theme ? '' : theme))}
                  >
                    {theme}
                  </button>
                ))}
              </div>

              <div className="library-toolbar">
                <div className="library-search-box">
                  <Search size={15} />
                  <input
                    id="input-rec-search"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="곡명, 떠오르는 가사 한 줄(예: 당연한 것, 광야), 찬양팀 검색..."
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
                  <select
                    className="library-select"
                    value={tempoFilter}
                    onChange={(e) => setTempoFilter(e.target.value)}
                    aria-label="템포 필터"
                  >
                    <option value="all">전체 템포</option>
                    <option value="fast">빠른 찬양 (105+)</option>
                    <option value="medium">미디엄 (90~104)</option>
                    <option value="slow">느린 경배 (~89)</option>
                  </select>

                  <select
                    id="select-rec-group"
                    className="library-select"
                    value={groupBy}
                    onChange={(e) => setGroupBy(e.target.value)}
                    aria-label="묶어보기 기준"
                  >
                    <option value="key">코드(Key)별 묶기</option>
                    <option value="theme">가사 주제별 묶기</option>
                    <option value="initial">가나다 초성별</option>
                    <option value="none">기본 목록</option>
                  </select>

                  <label className="library-sort-wrap">
                    <ArrowUpDown size={12} />
                    <select
                      id="select-rec-sort"
                      className="library-select library-sort-select"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                      aria-label="정렬 기준"
                    >
                      {REC_SORT_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {filteredSongs.length === 0 ? (
                <div className="library-empty">
                  <Music2 size={26} />
                  <strong>조건에 맞는 추천 찬양이 없습니다</strong>
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => {
                      setQuery('')
                      setSelectedKey('')
                      setSelectedTheme('')
                      setTempoFilter('all')
                    }}
                  >
                    필터 초기화
                  </button>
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
                      <div className="rec-song-grid">
                        {sec.items.map((item) => {
                          const tempo = getTempoCategory(item.bpm)
                          const isAdded = justAddedId === item.id
                          const matchedPlayable = playableByTitleMap.get(
                            normalizeSongTitleKey(item.title)
                          )
                          const isPlayingThis =
                            matchedPlayable && playingSong?.youtubeUrl === matchedPlayable.youtubeUrl
                          return (
                            <article key={item.id} className="rec-song-row">
                              <div className="rec-song-main">
                                <span className="rec-song-key-badge">{item.key}</span>
                                <div className="rec-song-info">
                                  <div className="rec-song-title-line">
                                    <strong>{item.title}</strong>
                                    <span className="rec-song-artist">{item.artist}</span>
                                    <span className={`library-tempo-tag is-${tempo.id}`}>
                                      {item.bpm} BPM
                                    </span>
                                  </div>
                                  <p className="rec-song-lyric">&ldquo;{item.lyricHook}&rdquo;</p>
                                  <div className="rec-song-tags">
                                    {(item.themes || []).map((t) => (
                                      <span key={t} className="rec-mini-theme-tag">
                                        {t}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              </div>

                              <div className="rec-song-actions">
                                <button
                                  type="button"
                                  className={`rec-act-add ${isAdded ? 'added' : ''}`}
                                  onClick={() =>
                                    handleAddSingleRec(
                                      matchedPlayable
                                        ? { ...item, youtubeUrl: matchedPlayable.youtubeUrl }
                                        : item
                                    )
                                  }
                                  title="제목·키·템포를 콘티에 먼저 담습니다"
                                >
                                  {isAdded ? <Check size={12} /> : <Plus size={12} />}
                                  <span>{isAdded ? '담김!' : '콘티 담기'}</span>
                                </button>
                                {onSearchSheetForSong && (
                                  <button
                                    type="button"
                                    className="rec-act-btn"
                                    onClick={() => onSearchSheetForSong(item.title, item.key)}
                                    title="악보 검색창을 이 곡명으로 바로 엽니다"
                                  >
                                    <Search size={12} />
                                    <span>악보 찾기</span>
                                  </button>
                                )}
                                {matchedPlayable ? (
                                  <button
                                    type="button"
                                    className={`rec-act-btn is-yt ${isPlayingThis ? 'is-playing' : ''}`}
                                    onClick={() =>
                                      handlePlayInApp({
                                        ...item,
                                        youtubeUrl: matchedPlayable.youtubeUrl,
                                      })
                                    }
                                    title="앱 안에서 바로 듣기"
                                  >
                                    <CirclePlay size={12} />
                                    <span>{isPlayingThis ? '재생 중' : '바로 듣기'}</span>
                                  </button>
                                ) : (
                                  <a
                                    href={buildYoutubeSearchUrl(item.title, item.key, item.artist)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="rec-act-btn is-yt"
                                    title="유튜브에서 이 찬양 들어보기"
                                  >
                                    <CirclePlay size={12} />
                                    <span>듣기</span>
                                  </a>
                                )}
                              </div>
                            </article>
                          )
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </>
          )}

          {/* ============================================================
              TAB 5: CURATED 4-SONG WORSHIP CONTI SETS
              ============================================================ */}
          {activeTab === 'sets' && (
            <div className="rec-sets-grid">
              {RECOMMENDED_CONTI_SETS.map((setItem) => {
                const setSongs = setItem.songIds.map(getRecommendedSongById).filter(Boolean)
                const isAdded = justAddedId === setItem.id
                return (
                  <article key={setItem.id} className="rec-set-card">
                    <div className="rec-set-head">
                      <div>
                        <h3>{setItem.title}</h3>
                        <p>{setItem.subtitle}</p>
                      </div>
                      <span className="rec-set-keyflow">{setItem.keyFlow}</span>
                    </div>

                    <div className="rec-set-meta-row">
                      <span className="rec-set-arc">{setItem.tempoArc}</span>
                    </div>

                    <ol className="rec-set-song-list">
                      {setSongs.map((s, idx) => (
                        <li key={s.id}>
                          <span className="rec-set-num">{idx + 1}</span>
                          <span className="rec-set-key">{s.key}</span>
                          <div className="rec-set-song-text">
                            <strong>{s.title}</strong>
                            <span>&ldquo;{s.lyricHook}&rdquo;</span>
                          </div>
                          <span className="rec-set-bpm">{s.bpm}</span>
                        </li>
                      ))}
                    </ol>

                    <div className="rec-set-footer">
                      <button
                        type="button"
                        className={`btn-library-add ${isAdded ? 'added' : ''}`}
                        onClick={() => handleAddSet(setItem)}
                      >
                        {isAdded ? (
                          <>
                            <Check size={14} />
                            <span>4곡 모두 담겼습니다!</span>
                          </>
                        ) : (
                          <>
                            <Plus size={14} />
                            <span>이 4곡 통째로 콘티에 담기</span>
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

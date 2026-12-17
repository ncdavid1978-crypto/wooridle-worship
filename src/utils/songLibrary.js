// Worship Team Sheet Library — Auto-archives & indexes team songs for 1-tap reuse across contis

const LIBRARY_STORAGE_KEY = 'wooridle_song_library_v1'
const FAVORITES_STORAGE_KEY = 'wooridle_library_favorites_v1'

const HANGUL_CHOSEONG = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ',
  'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
]

const CHROMATIC_KEY_ORDER = ['C', 'DB', 'D', 'EB', 'E', 'F', 'F#', 'G', 'AB', 'A', 'BB', 'B']
const FIFTHS_KEY_ORDER = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'DB', 'AB', 'EB', 'BB', 'F']
const KEY_ALIASES = {
  'C#': 'DB',
  'D#': 'EB',
  GB: 'F#',
  'G#': 'AB',
  'A#': 'BB',
}

export const LIBRARY_SORT_OPTIONS = [
  { id: 'recent', label: '최근 사용순' },
  { id: 'oldest', label: '오래 안 부른 순' },
  { id: 'popular', label: '자주 부른 순' },
  { id: 'title-asc', label: '노래 제목순 (ㄱ→ㅎ)' },
  { id: 'title-desc', label: '노래 제목 역순 (ㅎ→ㄱ)' },
  { id: 'key-asc', label: '코드(Key) 음계순 (C→B)' },
  { id: 'key-fifth', label: '코드 5도권순 (C→G→D→A)' },
  { id: 'bpm-desc', label: '빠른 찬양순 (BPM 높은 순)' },
  { id: 'bpm-asc', label: '느린 경배순 (BPM 낮은 순)' },
  { id: 'artist', label: '아티스트·팀별순' },
]

function normalizeKeyForSort(rawKey = '') {
  const cleaned = String(rawKey || '')
    .trim()
    .toUpperCase()
    .replace(/♯/g, '#')
    .replace(/♭/g, 'B')
    .replace(/M$/, '')
  return KEY_ALIASES[cleaned] || cleaned
}

function getKeyOrderRank(rawKey, orderList) {
  const norm = normalizeKeyForSort(rawKey)
  const idx = orderList.indexOf(norm)
  return idx === -1 ? 99 : idx
}

export function sortLibrarySongs(items = [], sortBy = 'recent', { favoriteKeys = null, pinFavorites = false } = {}) {
  const list = Array.isArray(items) ? [...items] : []
  const byTitleKo = (a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'ko')

  return list.sort((a, b) => {
    // Only pin favorites on top when explicitly requested (e.g., default 'recent' browse)
    // so explicit sorts like Key order or Title order always stay strictly accurate.
    if (pinFavorites && favoriteKeys && sortBy === 'recent') {
      const favA = favoriteKeys.has(a.libraryKey) ? 1 : 0
      const favB = favoriteKeys.has(b.libraryKey) ? 1 : 0
      if (favA !== favB) return favB - favA
    }

    switch (sortBy) {
      case 'oldest': {
        const dA = String(a.lastUsedDate || a.archivedAt || '9999-99-99')
        const dB = String(b.lastUsedDate || b.archivedAt || '9999-99-99')
        const cmp = dA.localeCompare(dB)
        return cmp !== 0 ? cmp : byTitleKo(a, b)
      }
      case 'popular': {
        const cmp = (b.usageCount || 0) - (a.usageCount || 0)
        return cmp !== 0 ? cmp : byTitleKo(a, b)
      }
      case 'title-asc':
      case 'title':
        return byTitleKo(a, b)
      case 'title-desc':
        return byTitleKo(b, a)
      case 'key-asc': {
        const cmp = getKeyOrderRank(a.key, CHROMATIC_KEY_ORDER) - getKeyOrderRank(b.key, CHROMATIC_KEY_ORDER)
        return cmp !== 0 ? cmp : byTitleKo(a, b)
      }
      case 'key-fifth': {
        const cmp = getKeyOrderRank(a.key, FIFTHS_KEY_ORDER) - getKeyOrderRank(b.key, FIFTHS_KEY_ORDER)
        return cmp !== 0 ? cmp : byTitleKo(a, b)
      }
      case 'bpm-desc': {
        const cmp = (Number(b.bpm) || 76) - (Number(a.bpm) || 76)
        return cmp !== 0 ? cmp : byTitleKo(a, b)
      }
      case 'bpm-asc': {
        const cmp = (Number(a.bpm) || 76) - (Number(b.bpm) || 76)
        return cmp !== 0 ? cmp : byTitleKo(a, b)
      }
      case 'artist': {
        const cmp = String(a.artist || 'ㅎ').localeCompare(String(b.artist || 'ㅎ'), 'ko')
        return cmp !== 0 ? cmp : byTitleKo(a, b)
      }
      case 'recent':
      default: {
        const dCmp = String(b.lastUsedDate || b.archivedAt || '').localeCompare(
          String(a.lastUsedDate || a.archivedAt || '')
        )
        return dCmp !== 0 ? dCmp : (b.usageCount || 0) - (a.usageCount || 0)
      }
    }
  })
}

function emptyAnnotations() {
  return {
    shared: { strokes: [], stamps: [], texts: [] },
    personal: { strokes: [], stamps: [], texts: [] },
  }
}

export function buildSongLibraryKey(song) {
  const cleanTitle = String(song?.title || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
  const cleanKey = String(song?.key || song?.originalKey || '')
    .trim()
    .toUpperCase()
  const type = song?.catalogId ? `cat:${song.catalogId}` : song?.sheetType || 'image'
  return `${cleanTitle}::${cleanKey}::${type}`
}

export function normalizeSongTitleKey(title = '') {
  return String(title || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
}

export function getTempoCategory(bpm = 76) {
  const n = Number(bpm) || 76
  if (n >= 105) return { id: 'fast', label: '빠른 찬양 (105+)', shortLabel: '빠른 곡' }
  if (n >= 90) return { id: 'medium', label: '미디엄 템포 (90~104)', shortLabel: '미디엄' }
  return { id: 'slow', label: '느린 경배 (~89)', shortLabel: '느린 곡' }
}

export function getKoreanInitialGroup(title = '') {
  const first = String(title || '').trim().charAt(0)
  if (!first) return '#'
  const code = first.charCodeAt(0)
  if (code >= 0xac00 && code <= 0xd7a3) {
    const idx = Math.floor((code - 0xac00) / 588)
    const ch = HANGUL_CHOSEONG[idx] || '#'
    // Merge double consonants into primary consonant bucket for cleaner binder tabs
    const mergeMap = { 'ㄲ': 'ㄱ', 'ㄸ': 'ㄷ', 'ㅃ': 'ㅂ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' }
    return mergeMap[ch] || ch
  }
  if (/[a-zA-Z]/.test(first)) return 'A-Z'
  return '#'
}

export function loadFavoriteLibraryKeys() {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveFavoriteLibraryKeys(keys) {
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(Array.isArray(keys) ? keys : []))
  } catch {
    // Ignore storage errors
  }
}

function getScopedLibraryKey(userId = '') {
  const uid = String(userId || '').trim()
  return uid ? `${LIBRARY_STORAGE_KEY}__${uid}` : ''
}

export function loadSavedLibrarySongs(userId = '') {
  const scopedKey = getScopedLibraryKey(userId)
  if (!scopedKey) return []
  try {
    const rawScoped = localStorage.getItem(scopedKey)
    if (rawScoped) {
      const parsed = JSON.parse(rawScoped)
      return Array.isArray(parsed) ? parsed : []
    }
    const rawLegacy = localStorage.getItem(LIBRARY_STORAGE_KEY)
    if (rawLegacy) {
      const parsedLegacy = JSON.parse(rawLegacy)
      if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
        localStorage.setItem(scopedKey, JSON.stringify(parsedLegacy.slice(0, 140)))
        return parsedLegacy.slice(0, 140)
      }
    }
    return []
  } catch {
    return []
  }
}

export function saveSavedLibrarySongs(items, userId = '') {
  const scopedKey = getScopedLibraryKey(userId)
  if (!scopedKey) return
  try {
    // Cap archived items cleanly to prevent exceeding localStorage quota
    const safeList = Array.isArray(items) ? items.slice(0, 140) : []
    localStorage.setItem(scopedKey, JSON.stringify(safeList))
  } catch {
    // Ignore quota errors
  }
}

function toLibrarySnapshot(song, { teamId = null, lastUsedDate = '', sourceContiTitle = '' } = {}) {
  return {
    libraryKey: buildSongLibraryKey(song),
    catalogId: song.catalogId || null,
    title: song.title || '새 찬양곡',
    subtitle: song.subtitle || '',
    artist: song.artist || '찬양팀 악보',
    originalKey: song.originalKey || song.key || 'G',
    key: song.key || song.originalKey || 'G',
    bpm: Number(song.bpm) || 76,
    timeSignature: song.timeSignature || '4/4',
    sheetType: song.sheetType || 'image',
    imageUrl: song.imageUrl || null,
    fallbackImageUrl: song.fallbackImageUrl || null,
    sections: song.sections || null,
    chordChartText: song.chordChartText || '',
    lyricsText: typeof song.lyricsText === 'string' ? song.lyricsText : '',
    arrangement: song.arrangement || '',
    leaderNote: song.leaderNote || '',
    youtubeUrl: song.youtubeUrl || '',
    remaster: song.remaster || null,
    teamId: teamId || null,
    lastUsedDate: lastUsedDate || new Date().toISOString().slice(0, 10),
    sourceContiTitle: sourceContiTitle || '',
    archivedAt: new Date().toISOString(),
  }
}

export function archiveSongsIntoLibrary(existingLibrary, songs, meta = {}) {
  const list = Array.isArray(existingLibrary) ? [...existingLibrary] : []
  if (!Array.isArray(songs) || songs.length === 0) return list

  const byKey = new Map(list.map((item) => [item.libraryKey || buildSongLibraryKey(item), item]))
  for (const song of songs) {
    if (!song?.title) continue
    const snap = toLibrarySnapshot(song, meta)
    const prev = byKey.get(snap.libraryKey)
    byKey.set(snap.libraryKey, {
      ...prev,
      ...snap,
      // Keep the most recent non-empty YouTube URL / arrangement / lyricsText if new snapshot left it empty
      youtubeUrl: snap.youtubeUrl || prev?.youtubeUrl || '',
      arrangement: snap.arrangement || prev?.arrangement || '',
      lyricsText: (snap.lyricsText && snap.lyricsText.trim()) ? snap.lyricsText : prev?.lyricsText || '',
      lastUsedDate:
        snap.lastUsedDate && (!prev?.lastUsedDate || snap.lastUsedDate >= prev.lastUsedDate)
          ? snap.lastUsedDate
          : prev?.lastUsedDate || snap.lastUsedDate,
    })
  }
  return Array.from(byKey.values()).sort((a, b) =>
    String(b.lastUsedDate || b.archivedAt || '').localeCompare(String(a.lastUsedDate || a.archivedAt || ''))
  )
}

export function removeLibraryItem(existingLibrary, libraryKey) {
  return (Array.isArray(existingLibrary) ? existingLibrary : []).filter(
    (item) => (item.libraryKey || buildSongLibraryKey(item)) !== libraryKey
  )
}

export function findCachedLyricsInLibrary(song, librarySongs = []) {
  if (!song || !Array.isArray(librarySongs) || librarySongs.length === 0) return ''
  const exactKey = buildSongLibraryKey(song)
  const exactMatch = librarySongs.find(
    (item) => item.libraryKey === exactKey && typeof item.lyricsText === 'string' && item.lyricsText.trim()
  )
  if (exactMatch) return exactMatch.lyricsText.trim()

  const normTitle = normalizeSongTitleKey(song.title)
  if (!normTitle) return ''
  const titleMatch = librarySongs.find(
    (item) =>
      normalizeSongTitleKey(item.title) === normTitle &&
      typeof item.lyricsText === 'string' &&
      item.lyricsText.trim()
  )
  return titleMatch ? titleMatch.lyricsText.trim() : ''
}

// Combines ALL songs across live synced contis + persisted archive so team members & leaders
// automatically get an up-to-date Team Sheet Library with exact usage history & last-used dates!
export function buildTeamSongLibrary(contis = [], savedLibrary = [], teams = []) {
  const teamNameById = new Map((teams || []).map((t) => [t.id, t.name]))
  const byKey = new Map()

  // 1) Seed from persisted archive first (retains songs even if an old conti was deleted)
  for (const item of Array.isArray(savedLibrary) ? savedLibrary : []) {
    if (!item?.title) continue
    const key = item.libraryKey || buildSongLibraryKey(item)
    byKey.set(key, {
      ...item,
      libraryKey: key,
      lyricsText: typeof item.lyricsText === 'string' ? item.lyricsText : '',
      usageCount: 0,
      usedInContis: [],
      teamName: item.teamId ? teamNameById.get(item.teamId) || '' : '',
      fromArchiveOnly: true,
    })
  }

  // 2) Merge every song from all active & team-shared contis (newest contis win on metadata)
  const sortedContis = [...(Array.isArray(contis) ? contis : [])].sort((a, b) => {
    const dA = String(a?.date || a?.updatedAt || '')
    const dB = String(b?.date || b?.updatedAt || '')
    return dB.localeCompare(dA)
  })

  for (const conti of sortedContis) {
    const contiDate = conti?.date || (conti?.updatedAt ? String(conti.updatedAt).slice(0, 10) : '')
    const contiTitle = conti?.title || '예배 콘티'
    const contiTeamId = conti?.teamId || null
    const contiTeamName = contiTeamId ? teamNameById.get(contiTeamId) || '' : ''

    for (const song of Array.isArray(conti?.songs) ? conti.songs : []) {
      if (!song?.title) continue
      const key = buildSongLibraryKey(song)
      const existing = byKey.get(key)
      const usageEntry = { contiId: conti.id, title: contiTitle, date: contiDate }

      if (!existing) {
        const snap = toLibrarySnapshot(song, {
          teamId: contiTeamId,
          lastUsedDate: contiDate,
          sourceContiTitle: contiTitle,
        })
        byKey.set(key, {
          ...snap,
          usageCount: 1,
          usedInContis: [usageEntry],
          teamName: contiTeamName,
          fromArchiveOnly: false,
        })
      } else {
        const isFirstFromLiveConti = existing.fromArchiveOnly
        const nextDate =
          contiDate && (!existing.lastUsedDate || contiDate > existing.lastUsedDate)
            ? contiDate
            : existing.lastUsedDate || contiDate

        byKey.set(key, {
          ...existing,
          ...(isFirstFromLiveConti
            ? toLibrarySnapshot(song, {
                teamId: contiTeamId || existing.teamId,
                lastUsedDate: nextDate,
                sourceContiTitle: contiTitle,
              })
            : {}),
          // Always pick up non-empty YouTube URL / imageUrl / arrangement / lyricsText if present on any copy
          youtubeUrl: existing.youtubeUrl || song.youtubeUrl || '',
          imageUrl: existing.imageUrl || song.imageUrl || null,
          arrangement: existing.arrangement || song.arrangement || '',
          leaderNote: existing.leaderNote || song.leaderNote || '',
          lyricsText:
            (existing.lyricsText && existing.lyricsText.trim())
              ? existing.lyricsText
              : typeof song.lyricsText === 'string' && song.lyricsText.trim()
                ? song.lyricsText
                : '',
          teamId: existing.teamId || contiTeamId,
          teamName: existing.teamName || contiTeamName,
          lastUsedDate: nextDate,
          usageCount: (existing.usageCount || 0) + 1,
          usedInContis: existing.usedInContis.some((u) => u.contiId === conti.id)
            ? existing.usedInContis
            : [...existing.usedInContis, usageEntry].slice(0, 6),
          fromArchiveOnly: false,
        })
      }
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    const dCmp = String(b.lastUsedDate || '').localeCompare(String(a.lastUsedDate || ''))
    if (dCmp !== 0) return dCmp
    return (b.usageCount || 0) - (a.usageCount || 0)
  })
}

export function cloneLibrarySongForConti(librarySong) {
  return {
    id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    catalogId: librarySong.catalogId || undefined,
    title: librarySong.title || '새 찬양곡',
    subtitle: librarySong.subtitle || librarySong.artist || '내 보관함 악보',
    artist: librarySong.artist || '찬양팀 악보',
    originalKey: librarySong.originalKey || librarySong.key || 'G',
    key: librarySong.key || librarySong.originalKey || 'G',
    bpm: Number(librarySong.bpm) || 76,
    timeSignature: librarySong.timeSignature || '4/4',
    sheetType: librarySong.sheetType || 'image',
    imageUrl: librarySong.imageUrl || null,
    fallbackImageUrl: librarySong.fallbackImageUrl || null,
    sections: librarySong.sections || null,
    chordChartText: librarySong.chordChartText || undefined,
    lyricsText: librarySong.lyricsText || '',
    arrangement: librarySong.arrangement || '',
    leaderNote: librarySong.leaderNote || '',
    youtubeUrl: librarySong.youtubeUrl || '',
    remaster:
      librarySong.remaster ||
      (librarySong.sheetType === 'image' ? { mode: 'clean', autoCrop: true, strength: 0 } : null),
    annotations: emptyAnnotations(),
  }
}

export function buildLibrarySharePayload(songs = [], { title = '', ownerName = '' } = {}) {
  const cleanList = (Array.isArray(songs) ? songs : [])
    .filter((s) => s && s.title)
    .slice(0, 120)
    .map((s) => ({
      id: s.libraryKey || buildSongLibraryKey(s),
      libraryKey: s.libraryKey || buildSongLibraryKey(s),
      catalogId: s.catalogId || null,
      title: s.title,
      subtitle: s.subtitle || '',
      artist: s.artist || '찬양팀 악보',
      originalKey: s.originalKey || s.key || 'G',
      key: s.key || s.originalKey || 'G',
      bpm: Number(s.bpm) || 76,
      timeSignature: s.timeSignature || '4/4',
      sheetType: s.sheetType || 'image',
      imageUrl: s.imageUrl || null,
      fallbackImageUrl: s.fallbackImageUrl || null,
      sections: s.sections || null,
      chordChartText: s.chordChartText || '',
      lyricsText: typeof s.lyricsText === 'string' ? s.lyricsText : '',
      arrangement: s.arrangement || '',
      leaderNote: s.leaderNote || '',
      youtubeUrl: s.youtubeUrl || '',
      remaster: s.remaster || null,
      lastUsedDate: s.lastUsedDate || new Date().toISOString().slice(0, 10),
      annotations: emptyAnnotations(),
    }))

  const safeOwner = String(ownerName || '').trim()
  const safeTitle =
    String(title || '').trim() || (safeOwner ? `${safeOwner}님의 악보 보관함` : '내 악보 보관함')

  return {
    kind: 'library',
    id: `lib-${Date.now().toString(36)}`,
    title: safeTitle,
    leader: safeOwner || '워십북 사용자',
    ownerName: safeOwner || '워십북 사용자',
    date: new Date().toISOString().slice(0, 10),
    sharedAt: new Date().toISOString(),
    songs: cleanList,
  }
}

export function buildKakaoLibraryText(
  libraryPayload,
  shareUrl,
  { accessMode = 'public', pin = '', teamName = '', expiresInDays = 30 } = {}
) {
  const songs = Array.isArray(libraryPayload?.songs) ? libraryPayload.songs : []
  const lines = [
    `[워십북 · Worship-Book] ${libraryPayload?.title || '악보 보관함 공유'}`,
    `공유자: ${libraryPayload?.ownerName || libraryPayload?.leader || '워십북 사용자'}  |  총 ${songs.length}곡`,
    '──────────────────',
  ]

  songs.slice(0, 20).forEach((song, idx) => {
    const keyTag = song.key ? `[${song.key}]` : ''
    const bpmTag = song.bpm ? ` (${song.bpm} BPM)` : ''
    lines.push(`${idx + 1}. ${song.title} ${keyTag}${bpmTag}`)
  })
  if (songs.length > 20) {
    lines.push(`... 외 ${songs.length - 20}곡 더 포함`)
  }

  if (shareUrl) {
    lines.push('──────────────────')
    lines.push(`📂 내 악보 보관함으로 바로 가져오기:\n${shareUrl}`)
    if (accessMode === 'pin' && pin) {
      lines.push(`🔐 열람 비밀번호(PIN): ${pin}`)
    } else if (accessMode === 'team') {
      lines.push(`👥 열람 권한: ${teamName || '승인된 찬양팀'} 멤버 전용`)
    }
    if (expiresInDays > 0) {
      lines.push(`⏰ 링크 유효기간: ${expiresInDays}일간 열람 가능`)
    }
  }
  return lines.join('\n')
}

export function downloadLibraryJson(songs = [], { title = '', ownerName = '' } = {}) {
  const payload = buildLibrarySharePayload(songs, { title, ownerName })
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const safeName = (payload.title || 'my-library').replace(/[^\w가-힣-]+/g, '_')
  a.href = url
  a.download = `${safeName}_${payload.date}.worshipbook-library.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function parseImportedLibraryPayload(parsed) {
  if (!parsed || typeof parsed !== 'object') return null
  const rawSongs = Array.isArray(parsed.songs)
    ? parsed.songs
    : Array.isArray(parsed)
      ? parsed
      : null
  if (!rawSongs || rawSongs.length === 0) return null
  const validSongs = rawSongs.filter((s) => s && typeof s.title === 'string' && s.title.trim())
  if (validSongs.length === 0) return null
  return {
    title: String(parsed.title || '공유받은 악보 보관함').trim(),
    ownerName: String(parsed.ownerName || parsed.leader || '공유자').trim(),
    songs: validSongs,
  }
}

export function formatLastUsedLabel(dateStr) {
  if (!dateStr) return '보관됨'
  const clean = String(dateStr).slice(0, 10)
  const parsed = Date.parse(`${clean}T00:00:00`)
  if (!Number.isFinite(parsed)) return clean
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const diffDays = Math.round((today.getTime() - parsed) / (24 * 60 * 60 * 1000))
  if (diffDays === 0) return `오늘 (${clean})`
  if (diffDays > 0 && diffDays <= 14) return `${diffDays}일 전 (${clean})`
  if (diffDays > 14 && diffDays <= 60) return `${Math.round(diffDays / 7)}주 전 (${clean})`
  return clean
}

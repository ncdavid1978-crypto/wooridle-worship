// Worship Team Sheet Library — Auto-archives & indexes team songs for 1-tap reuse across contis

const LIBRARY_STORAGE_KEY = 'wooridle_song_library_v1'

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

export function loadSavedLibrarySongs() {
  try {
    const raw = localStorage.getItem(LIBRARY_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveSavedLibrarySongs(items) {
  try {
    // Cap archived items cleanly to prevent exceeding localStorage quota
    const safeList = Array.isArray(items) ? items.slice(0, 120) : []
    localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(safeList))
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
      // Keep the most recent non-empty YouTube URL / arrangement if the new snapshot left it empty
      youtubeUrl: snap.youtubeUrl || prev?.youtubeUrl || '',
      arrangement: snap.arrangement || prev?.arrangement || '',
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
          // Always pick up non-empty YouTube URL / imageUrl / arrangement if present on any copy
          youtubeUrl: existing.youtubeUrl || song.youtubeUrl || '',
          imageUrl: existing.imageUrl || song.imageUrl || null,
          arrangement: existing.arrangement || song.arrangement || '',
          leaderNote: existing.leaderNote || song.leaderNote || '',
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
    subtitle: librarySong.subtitle || librarySong.artist || '팀 보관함 악보',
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
    arrangement: librarySong.arrangement || '',
    leaderNote: librarySong.leaderNote || '',
    youtubeUrl: librarySong.youtubeUrl || '',
    remaster:
      librarySong.remaster ||
      (librarySong.sheetType === 'image' ? { mode: 'clean', autoCrop: true, strength: 0 } : null),
    annotations: emptyAnnotations(),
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

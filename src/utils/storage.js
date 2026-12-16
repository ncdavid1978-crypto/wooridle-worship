import { createInitialContis, WORSHIP_CATALOG } from '../data/worshipCatalog'
import { getSavedToken, readLocalHybridDb, writeLocalHybridDb } from './authApi'
import { buildApiUrl, isSupabaseConfigured, supabase } from './supabaseClient'

const STORAGE_KEY = 'selah_conti_store_v1'
const LOCAL_SHARES_KEY = 'selah_local_shares_v1'

export function loadContisFromLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createInitialContis()
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed
  } catch {
    // Fallback
  }
  return createInitialContis()
}

export function saveContisToLocal(contis) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(contis))
  } catch {
    // Ignore quota errors
  }
}

export const CONTIS_STORAGE_KEY = STORAGE_KEY

// ==================== SUPABASE CLOUD CONTI SYNC ====================
let contisHasTeamIdColumn = true

function mapCloudContiRow(row) {
  return {
    id: row.id,
    ownerId: row.owner_id || null,
    teamId: row.team_id || null,
    title: row.title,
    date: row.date || '',
    leader: row.leader || '',
    theme: row.theme || '',
    notes: row.notes || '',
    songs: Array.isArray(row.songs) ? row.songs : [],
    updatedAt: row.updated_at || '',
  }
}

export async function loadContisFromCloud(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) return null

  if (contisHasTeamIdColumn) {
    const { data, error } = await supabase
      .from('contis')
      .select('id, owner_id, team_id, title, date, leader, theme, notes, songs, updated_at')
      .order('updated_at', { ascending: false })

    if (!error && Array.isArray(data)) {
      return data.map(mapCloudContiRow)
    }

    const msg = String(error?.message || '')
    if (error?.code === '42703' || /team_id|column/i.test(msg)) {
      contisHasTeamIdColumn = false
    } else {
      return null
    }
  }

  const { data, error } = await supabase
    .from('contis')
    .select('id, owner_id, title, date, leader, theme, notes, songs, updated_at')
    .eq('owner_id', userId)
    .order('updated_at', { ascending: false })

  if (error || !Array.isArray(data)) return null
  return data.map(mapCloudContiRow)
}

async function syncPublishedSharesForContis(userId, ownedContis) {
  if (!isSupabaseConfigured || !supabase || !userId || !Array.isArray(ownedContis) || ownedContis.length === 0) {
    return
  }
  try {
    const { data: shareRows, error } = await supabase
      .from('shared_contis')
      .select('id, conti')
      .eq('owner_id', userId)
      .order('created_at', { ascending: false })
      .limit(15)

    if (error || !Array.isArray(shareRows) || shareRows.length === 0) return

    const byId = new Map(ownedContis.map((c) => [c.id, c]))
    for (const row of shareRows) {
      const contiId = row?.conti?.id
      if (!contiId || !byId.has(contiId)) continue
      const latest = byId.get(contiId)
      const sanitized = {
        ...latest,
        songs: (latest.songs || []).map((song) => ({
          ...song,
          annotations: {
            shared: song.annotations?.shared || { strokes: [], stamps: [], texts: [] },
            personal: { strokes: [], stamps: [], texts: [] },
          },
        })),
      }
      await supabase
        .from('shared_contis')
        .update({ conti: sanitized })
        .eq('id', row.id)
        .eq('owner_id', userId)
    }
  } catch {
    // Non-fatal if update policy is not enabled yet
  }
}

export async function saveContisToCloud(userId, contis, activeTeamId = null) {
  if (!isSupabaseConfigured || !supabase || !userId || !Array.isArray(contis)) {
    return { ok: false, skipped: true }
  }

  // Only upsert contis owned by this user (avoid RLS errors on read-only team contis from other leaders)
  const ownedContis = contis.filter((c) => !c.ownerId || c.ownerId === userId)
  if (ownedContis.length === 0) {
    return { ok: true, syncedAt: Date.now() }
  }

  const nowIso = new Date().toISOString()
  const buildRows = (includeTeamId) =>
    ownedContis.map((c) => {
      const base = {
        id: c.id,
        owner_id: userId,
        title: c.title || '새 예배 찬양 콘티',
        date: c.date || '',
        leader: c.leader || '',
        theme: c.theme || '',
        notes: c.notes || '',
        songs: c.songs || [],
        updated_at: c.updatedAt || nowIso,
      }
      if (includeTeamId) {
        base.team_id = c.teamId || activeTeamId || null
      }
      return base
    })

  let result = await supabase
    .from('contis')
    .upsert(buildRows(contisHasTeamIdColumn), { onConflict: 'id' })

  if (result.error && contisHasTeamIdColumn) {
    const msg = String(result.error.message || '')
    if (result.error.code === '42703' || /team_id|column/i.test(msg)) {
      contisHasTeamIdColumn = false
      result = await supabase.from('contis').upsert(buildRows(false), { onConflict: 'id' })
    }
  }

  if (result.error) {
    return { ok: false, error: result.error.message || '클라우드 저장에 실패했습니다.' }
  }

  // Keep any active published shared viewer links automatically in sync with latest edits
  syncPublishedSharesForContis(userId, ownedContis).catch(() => {})
  return { ok: true, syncedAt: Date.now() }
}

export async function deleteContiFromCloud(userId, contiId) {
  if (!isSupabaseConfigured || !supabase || !userId || !contiId) return
  await supabase.from('contis').delete().eq('id', contiId).eq('owner_id', userId)
}

export function subscribeContisUpdates(userId, onRemoteContis) {
  if (typeof onRemoteContis !== 'function') return () => {}
  let disposed = false
  let inFlight = false

  const triggerCloudPull = () => {
    if (disposed || inFlight || !isSupabaseConfigured || !supabase || !userId) return
    inFlight = true
    loadContisFromCloud(userId)
      .then((cloudContis) => {
        if (!disposed && Array.isArray(cloudContis)) {
          onRemoteContis(cloudContis, 'cloud')
        }
      })
      .catch(() => {})
      .finally(() => {
        inFlight = false
      })
  }

  // Cross-tab instant localStorage sync (same browser/device)
  const onStorage = (e) => {
    if (e.key !== STORAGE_KEY || !e.newValue || disposed) return
    try {
      const parsed = JSON.parse(e.newValue)
      if (Array.isArray(parsed)) {
        onRemoteContis(parsed, 'local-tab')
      }
    } catch {
      // ignore
    }
  }
  window.addEventListener('storage', onStorage)

  // Immediate refresh when returning to the app/tab on iPad, Phone, or PC
  const onFocusOrVisible = () => {
    if (document.visibilityState === 'visible') {
      triggerCloudPull()
    }
  }
  window.addEventListener('focus', onFocusOrVisible)
  document.addEventListener('visibilitychange', onFocusOrVisible)

  // Foreground sync poll every 8 seconds so edits appear automatically across all devices
  const pollTimer = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      triggerCloudPull()
    }
  }, 8000)

  // Supabase Realtime instant push on contis changes
  let channel = null
  if (isSupabaseConfigured && supabase && userId && typeof supabase.channel === 'function') {
    try {
      channel = supabase
        .channel(`contis-live-${userId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'contis' },
          () => {
            triggerCloudPull()
          }
        )
        .subscribe()
    } catch {
      channel = null
    }
  }

  return () => {
    disposed = true
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('focus', onFocusOrVisible)
    document.removeEventListener('visibilitychange', onFocusOrVisible)
    window.clearInterval(pollTimer)
    if (channel && supabase && typeof supabase.removeChannel === 'function') {
      try {
        supabase.removeChannel(channel)
      } catch {
        // ignore
      }
    }
  }
}

export function decodeCompactPayload(encoded) {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4)
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  const json = new TextDecoder().decode(bytes)
  const compact = JSON.parse(json)

  const songs = (compact.songs || []).map((s) => {
    if (s.catalogId && !s.sections) {
      const base = WORSHIP_CATALOG.find((c) => c.catalogId === s.catalogId)
      if (base) {
        return { ...base, ...s, sections: base.sections, sheetType: 'vector' }
      }
    }
    return s
  })
  return { ...compact, songs }
}

export async function publishSharedConti(
  conti,
  { includePersonal = false, accessMode = 'pin', pin = '', teamId = null, expiresInDays = 7 } = {}
) {
  const sanitized = {
    ...conti,
    songs: conti.songs.map((song) => ({
      ...song,
      annotations: {
        shared: song.annotations?.shared || { strokes: [], stamps: [], texts: [] },
        personal: includePersonal
          ? song.annotations?.personal || { strokes: [], stamps: [], texts: [] }
          : { strokes: [], stamps: [], texts: [] },
      },
    })),
  }

  if ((accessMode === 'pin' || accessMode === 'hybrid') && String(pin || '').trim().length < 4) {
    throw new Error('공유 비밀번호(PIN)는 4자리 이상으로 설정해 주세요.')
  }

  const expiresAt =
    Number(expiresInDays) > 0
      ? new Date(Date.now() + Number(expiresInDays) * 24 * 60 * 60 * 1000).toISOString()
      : null

  // 1) Supabase Cloud Share (works across all phones, iPads, and PCs!)
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser()
    const ownerId = userData?.user?.id || null
    let resolvedTeamName = ''
    if (teamId) {
      const { data: teamRow } = await supabase
        .from('teams')
        .select('name')
        .eq('id', teamId)
        .maybeSingle()
      resolvedTeamName = teamRow?.name || ''
    }

    const shareId = `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    const { error } = await supabase.from('shared_contis').insert({
      id: shareId,
      owner_id: ownerId,
      team_id: teamId || null,
      team_name: resolvedTeamName,
      access_mode: accessMode,
      pin: String(pin || '').trim() || null,
      expires_at: expiresAt,
      conti: sanitized,
    })

    if (error) {
      throw new Error(error.message || '클라우드 공유 링크 생성에 실패했습니다.')
    }

    const url = `${window.location.origin}${window.location.pathname}?view=${encodeURIComponent(shareId)}`
    return {
      id: shareId,
      url,
      accessMode,
      teamName: resolvedTeamName,
      expiresAt,
    }
  }

  // 2) Self-hosted / Vercel API backend
  const token = getSavedToken()
  try {
    const res = await fetch(buildApiUrl('/api/shares'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        conti: sanitized,
        accessMode,
        pin,
        teamId,
        expiresInDays,
      }),
    })

    const ct = (res.headers.get('content-type') || '').toLowerCase()
    if (ct.includes('application/json')) {
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || '공유 링크 생성에 실패했습니다.')
      }
      const url = `${window.location.origin}${window.location.pathname}?view=${encodeURIComponent(data.id)}`
      return {
        id: data.id,
        url,
        accessMode: data.accessMode,
        teamName: data.teamName || '',
        expiresAt: data.expiresAt || null,
      }
    }
  } catch (err) {
    if (err?.message && !err.message.includes('Failed to fetch')) {
      throw err
    }
  }

  // 3) Fallback to local hybrid DB
  const db = readLocalHybridDb()
  const ownerId = token ? db.sessions[token] || null : null
  const team = teamId ? db.teams[teamId] || null : null
  const localId = `loc-${Date.now().toString(36)}`

  db.shares[localId] = {
    id: localId,
    createdAt: new Date().toISOString(),
    ownerId,
    accessMode,
    pin: String(pin || '').trim() || null,
    teamId: team?.id || null,
    teamName: team?.name || '',
    expiresAt,
    conti: sanitized,
  }
  writeLocalHybridDb(db)

  const url = `${window.location.origin}${window.location.pathname}?view=${encodeURIComponent(localId)}`
  return {
    id: localId,
    url,
    accessMode,
    teamName: team?.name || '',
    expiresAt,
  }
}

export async function fetchSharedConti(shareId) {
  if (isSupabaseConfigured && supabase && !shareId.startsWith('loc-')) {
    const { data, error } = await supabase.rpc('get_shared_conti', {
      p_share_id: shareId,
      p_pin: '',
    })
    if (!error && data?.conti) return data.conti
  }

  if (shareId.startsWith('loc-')) {
    const db = readLocalHybridDb()
    if (db.shares[shareId]) return db.shares[shareId].conti
    const existing = JSON.parse(localStorage.getItem(LOCAL_SHARES_KEY) || '{}')
    if (existing[shareId]) return existing[shareId]
  }
  const token = getSavedToken()
  const res = await fetch(buildApiUrl(`/api/shares/${encodeURIComponent(shareId)}`), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) {
    throw new Error('공유된 콘티를 불러올 수 없습니다.')
  }
  const data = await res.json()
  return data.conti
}

export function buildKakaoContiText(conti, shareUrl, { accessMode, pin, teamName, expiresInDays } = {}) {
  const lines = [
    `[Wooridle Worship] ${conti.title}`,
    `일시: ${conti.date || '미정'}  |  인도: ${conti.leader || '찬양팀'}`,
  ]
  if (conti.theme) lines.push(`주제: ${conti.theme}`)
  lines.push('──────────────────')

  conti.songs.forEach((song, idx) => {
    const keyTag = song.key ? `[${song.key}]` : ''
    const bpmTag = song.bpm ? ` (${song.bpm} BPM)` : ''
    lines.push(`${idx + 1}. ${song.title} ${keyTag}${bpmTag}`)
    if (song.leaderNote) {
      lines.push(`   ↳ ${song.leaderNote}`)
    }
  })

  if (conti.notes) {
    lines.push('──────────────────')
    lines.push(`전체 메모: ${conti.notes}`)
  }

  if (shareUrl) {
    lines.push('──────────────────')
    lines.push(`📱 전용 콘티 뷰어 (패드·핸드폰 최적화 · A4 출력):`)
    lines.push(shareUrl)
    if (accessMode === 'pin' && pin) {
      lines.push(`🔒 열람 비밀번호(PIN): ${pin}`)
    } else if (accessMode === 'hybrid' && pin) {
      lines.push(`👥 ${teamName || '우리 팀'} 멤버는 로그인으로 바로 열람`)
      lines.push(`🔑 객원/게스트 비밀번호(PIN): ${pin}`)
    } else if (accessMode === 'team') {
      lines.push(`🛡️ ${teamName || '승인된 팀'} 멤버 전용 (로그인 필요)`)
    }
    if (expiresInDays > 0) {
      lines.push(`⏱️ 링크 유효기간: ${expiresInDays}일`)
    }
  }
  return lines.join('\n')
}

export function downloadContiJson(conti) {
  const blob = new Blob([JSON.stringify(conti, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${(conti.title || 'conti').replace(/\s+/g, '_')}_${conti.date || 'export'}.conti.json`
  a.click()
  URL.revokeObjectURL(url)
}

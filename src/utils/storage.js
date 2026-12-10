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

// ==================== SUPABASE CLOUD CONTI SYNC ====================
export async function loadContisFromCloud(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) return null
  const { data, error } = await supabase
    .from('contis')
    .select('id, title, date, leader, theme, notes, songs, updated_at')
    .eq('owner_id', userId)
    .order('updated_at', { ascending: false })

  if (error || !Array.isArray(data)) return null
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    date: row.date || '',
    leader: row.leader || '',
    theme: row.theme || '',
    notes: row.notes || '',
    songs: Array.isArray(row.songs) ? row.songs : [],
  }))
}

export async function saveContisToCloud(userId, contis) {
  if (!isSupabaseConfigured || !supabase || !userId || !Array.isArray(contis) || contis.length === 0) {
    return
  }
  const rows = contis.map((c) => ({
    id: c.id,
    owner_id: userId,
    title: c.title || '새 예배 찬양 콘티',
    date: c.date || '',
    leader: c.leader || '',
    theme: c.theme || '',
    notes: c.notes || '',
    songs: c.songs || [],
    updated_at: new Date().toISOString(),
  }))
  await supabase.from('contis').upsert(rows, { onConflict: 'id' })
}

export async function deleteContiFromCloud(userId, contiId) {
  if (!isSupabaseConfigured || !supabase || !userId || !contiId) return
  await supabase.from('contis').delete().eq('id', contiId).eq('owner_id', userId)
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

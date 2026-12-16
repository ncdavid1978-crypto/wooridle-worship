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
const CONTI_TEAMS_LOCAL_KEY = 'wooridle_conti_teams_v1'

export const TEAM_SYNC_MIGRATION_SQL = `alter table public.contis
  add column if not exists team_id uuid references public.teams(id) on delete set null;

create or replace function public.is_approved_team_member(p_team_id uuid)
returns boolean language sql security definer set search_path = public as $$
  select exists (
    select 1 from public.team_members
    where team_id = p_team_id and user_id = auth.uid() and status = 'approved'
  );
$$;

drop policy if exists "Approved team members can view team contis" on public.contis;
create policy "Approved team members can view team contis"
  on public.contis for select
  using (
    auth.uid() = owner_id
    or (team_id is not null and public.is_approved_team_member(team_id))
  );

drop policy if exists "Owners can update own shares" on public.shared_contis;
create policy "Owners can update own shares"
  on public.shared_contis for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

do $$
begin
  begin alter publication supabase_realtime add table public.contis; exception when others then null; end;
  begin alter publication supabase_realtime add table public.team_members; exception when others then null; end;
end $$;`

const DEFAULT_SAMPLE_CONTI_IDS = new Set(['conti-sunday-main', 'conti-friday-prayer'])

export function isDefaultSampleContiId(contiId) {
  return DEFAULT_SAMPLE_CONTI_IDS.has(String(contiId || ''))
}

function readLocalContiTeamMap() {
  try {
    const raw = localStorage.getItem(CONTI_TEAMS_LOCAL_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeLocalContiTeamMap(map) {
  try {
    localStorage.setItem(CONTI_TEAMS_LOCAL_KEY, JSON.stringify(map || {}))
  } catch {
    // ignore quota
  }
}

export function rememberContiTeamId(contiId, teamId) {
  if (!contiId) return
  const map = readLocalContiTeamMap()
  map[contiId] = teamId || null
  writeLocalContiTeamMap(map)
}

// ==================== SUPABASE CLOUD CONTI SYNC ====================
let contisHasTeamIdColumn = true
let lastCloudSyncError = ''
let lastCloudSyncAt = 0

export function getCloudSyncDiagnostics() {
  return {
    hasTeamIdColumn: contisHasTeamIdColumn,
    lastError: lastCloudSyncError,
    lastSyncedAt: lastCloudSyncAt,
  }
}

export function reprobeTeamIdColumn() {
  contisHasTeamIdColumn = true
}

export function resetCloudSyncTestState() {
  contisHasTeamIdColumn = true
  lastCloudSyncError = ''
  lastCloudSyncAt = 0
}

function isMissingTeamIdColumnError(error) {
  const msg = String(error?.message || '')
  return error?.code === '42703' || error?.code === 'PGRST204' || /team_id/i.test(msg)
}

function isRlsOrConflictError(error) {
  const msg = String(error?.message || '')
  return (
    error?.code === '42501' ||
    error?.code === '23505' ||
    /row-level security|violates row-level|duplicate key|permission denied/i.test(msg)
  )
}

async function getActiveSupabaseUserId(expectedUserId = '') {
  if (!isSupabaseConfigured || !supabase) return null
  try {
    const { data, error } = await supabase.auth.getSession()
    if (error) return null
    const sessionUid = data?.session?.user?.id || null
    if (!sessionUid) return null
    if (expectedUserId && sessionUid !== expectedUserId) return sessionUid
    return sessionUid
  } catch {
    return null
  }
}

function mapCloudContiRow(row, fallbackTeamMap = null) {
  const resolvedTeamId =
    row.team_id !== undefined
      ? row.team_id || null
      : fallbackTeamMap && Object.prototype.hasOwnProperty.call(fallbackTeamMap, row.id)
        ? fallbackTeamMap[row.id]
        : null
  return {
    id: row.id,
    ownerId: row.owner_id || null,
    teamId: resolvedTeamId,
    title: row.title,
    date: row.date || '',
    leader: row.leader || '',
    theme: row.theme || '',
    notes: row.notes || '',
    songs: Array.isArray(row.songs) ? row.songs : [],
    updatedAt: row.updated_at || '',
  }
}

function toTimestampMs(isoOrMs) {
  if (!isoOrMs) return 0
  if (typeof isoOrMs === 'number') return Number.isFinite(isoOrMs) ? isoOrMs : 0
  const parsed = Date.parse(isoOrMs)
  return Number.isFinite(parsed) ? parsed : 0
}

export function mergeRemoteAndLocalContis(
  localContis,
  remoteContis,
  { preferLocalDirty = false, userId = '', preserveLocalTeamId = false } = {}
) {
  const localList = Array.isArray(localContis) ? localContis : []
  const remoteList = Array.isArray(remoteContis) ? remoteContis : []
  const localById = new Map(localList.filter((l) => l?.id).map((l) => [l.id, l]))

  // Start from remote list, never allowing an OLDER stale remote row to clobber a NEWER local owned edit,
  // and preserving local teamId whenever the cloud table does not yet have a team_id column!
  const byId = new Map()
  for (const r of remoteList) {
    if (!r?.id) continue
    const localMatch = localById.get(r.id)
    const isLocalOwned =
      localMatch && (!localMatch.ownerId || (userId && localMatch.ownerId === userId))
    const localTs = localMatch ? toTimestampMs(localMatch.updatedAt) : 0
    const remoteTs = toTimestampMs(r.updatedAt)

    if (isLocalOwned && localTs > remoteTs) {
      byId.set(r.id, localMatch)
    } else if (preserveLocalTeamId && localMatch && localMatch.teamId !== undefined) {
      byId.set(r.id, { ...r, teamId: localMatch.teamId })
    } else {
      byId.set(r.id, r)
    }
  }

  if (preferLocalDirty) {
    for (const l of localList) {
      if (!l?.id) continue
      const isOwned = !l.ownerId || (userId && l.ownerId === userId)
      if (!isOwned) continue
      const existing = byId.get(l.id)
      if (!existing) {
        byId.set(l.id, l)
      } else if (toTimestampMs(l.updatedAt) >= toTimestampMs(existing.updatedAt)) {
        byId.set(l.id, l)
      }
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => toTimestampMs(b.updatedAt) - toTimestampMs(a.updatedAt)
  )
}

export async function loadContisFromCloud(userId, { reprobe = false } = {}) {
  if (!isSupabaseConfigured || !supabase || !userId) return null

  const activeUid = await getActiveSupabaseUserId(userId)
  if (!activeUid) return null

  if (reprobe) {
    contisHasTeamIdColumn = true
  }

  if (contisHasTeamIdColumn) {
    const { data, error } = await supabase
      .from('contis')
      .select('id, owner_id, team_id, title, date, leader, theme, notes, songs, updated_at')
      .order('updated_at', { ascending: false })

    if (!error && Array.isArray(data)) {
      lastCloudSyncError = ''
      lastCloudSyncAt = Date.now()
      const mapped = data.map((row) => mapCloudContiRow(row))
      // Keep local teamId cache aligned with authoritative cloud team_id values
      const teamMap = readLocalContiTeamMap()
      let changed = false
      for (const c of mapped) {
        if (teamMap[c.id] !== (c.teamId || null)) {
          teamMap[c.id] = c.teamId || null
          changed = true
        }
      }
      if (changed) writeLocalContiTeamMap(teamMap)
      return mapped
    }

    if (isMissingTeamIdColumnError(error)) {
      contisHasTeamIdColumn = false
    } else {
      lastCloudSyncError = error?.message || '클라우드 콘티를 불러오지 못했습니다.'
      return null
    }
  }

  const { data, error } = await supabase
    .from('contis')
    .select('id, owner_id, title, date, leader, theme, notes, songs, updated_at')
    .eq('owner_id', activeUid)
    .order('updated_at', { ascending: false })

  if (error || !Array.isArray(data)) {
    lastCloudSyncError = error?.message || '클라우드 콘티를 불러오지 못했습니다.'
    return null
  }
  lastCloudSyncError = ''
  lastCloudSyncAt = Date.now()
  // Preserve user's locally selected teamId per conti while team_id column is not yet added in Supabase
  const fallbackTeamMap = readLocalContiTeamMap()
  return data.map((row) => mapCloudContiRow(row, fallbackTeamMap))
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

export async function saveContisToCloud(
  userId,
  contis,
  activeTeamId = null,
  { reprobeTeamColumn = false } = {}
) {
  if (!isSupabaseConfigured || !supabase || !userId || !Array.isArray(contis)) {
    return { ok: false, skipped: true }
  }

  const activeUid = await getActiveSupabaseUserId(userId)
  if (!activeUid) {
    return { ok: false, noSession: true, error: '로그인 세션을 확인하는 중입니다.' }
  }

  if (reprobeTeamColumn) {
    contisHasTeamIdColumn = true
  }

  // Only upsert contis owned by this user (avoid RLS errors on read-only team contis from other leaders)
  const ownedContis = contis.filter((c) => !c.ownerId || c.ownerId === activeUid)
  if (ownedContis.length === 0) {
    lastCloudSyncError = ''
    lastCloudSyncAt = Date.now()
    return { ok: true, syncedAt: lastCloudSyncAt, rekeyedIds: {}, hasTeamIdColumn: contisHasTeamIdColumn }
  }

  const uidTag = activeUid.slice(0, 8)
  const nowIso = new Date().toISOString()
  const rekeyedIds = {}

  // Namespace hardcoded default sample conti IDs per user so Account B never collides with Account A's primary key!
  const normalizedOwned = ownedContis.map((c) => {
    let targetId = c.id
    if (isDefaultSampleContiId(targetId)) {
      targetId = `${targetId}-${uidTag}`
      rekeyedIds[c.id] = targetId
    }
    return {
      ...c,
      id: targetId,
      ownerId: activeUid,
      teamId: c.teamId !== undefined ? c.teamId : activeTeamId || null,
      updatedAt: c.updatedAt || nowIso,
    }
  })

  // Persist local teamId assignments immediately so fallback polls never revert them
  const localTeamMap = readLocalContiTeamMap()
  for (const c of normalizedOwned) {
    localTeamMap[c.id] = c.teamId || null
  }
  writeLocalContiTeamMap(localTeamMap)

  const toRow = (c, includeTeamId) => {
    const base = {
      id: c.id,
      owner_id: activeUid,
      title: c.title || '새 예배 찬양 콘티',
      date: c.date || '',
      leader: c.leader || '',
      theme: c.theme || '',
      notes: c.notes || '',
      songs: c.songs || [],
      updated_at: c.updatedAt || nowIso,
    }
    if (includeTeamId) {
      base.team_id = c.teamId !== undefined ? c.teamId : activeTeamId || null
    }
    return base
  }

  const upsertRows = async (rows) =>
    supabase.from('contis').upsert(rows, { onConflict: 'id' })

  let result = await upsertRows(normalizedOwned.map((c) => toRow(c, contisHasTeamIdColumn)))

  if (result.error && contisHasTeamIdColumn && isMissingTeamIdColumnError(result.error)) {
    contisHasTeamIdColumn = false
    result = await upsertRows(normalizedOwned.map((c) => toRow(c, false)))
  }

  // Resilient per-row recovery: if ANY single row hit an RLS/PK collision with another user,
  // upsert rows one by one and automatically re-key any colliding row so other contis ALWAYS save!
  if (result.error && isRlsOrConflictError(result.error)) {
    let failedError = null
    for (let i = 0; i < normalizedOwned.length; i += 1) {
      const item = normalizedOwned[i]
      const originalId = ownedContis[i].id
      let single = await upsertRows([toRow(item, contisHasTeamIdColumn)])

      if (single.error && contisHasTeamIdColumn && isMissingTeamIdColumnError(single.error)) {
        contisHasTeamIdColumn = false
        single = await upsertRows([toRow(item, false)])
      }

      if (single.error && isRlsOrConflictError(single.error)) {
        const freshId = `${item.id.slice(0, 32)}-${uidTag}-${Date.now().toString(36)}`
        const rekeyedItem = { ...item, id: freshId }
        const retry = await upsertRows([toRow(rekeyedItem, contisHasTeamIdColumn)])
        if (!retry.error) {
          normalizedOwned[i] = rekeyedItem
          rekeyedIds[originalId] = freshId
          rememberContiTeamId(freshId, rekeyedItem.teamId)
          continue
        }
        failedError = retry.error
      } else if (single.error) {
        failedError = single.error
      }
    }

    if (failedError) {
      lastCloudSyncError = failedError.message || '클라우드 저장에 실패했습니다.'
      return {
        ok: false,
        error: lastCloudSyncError,
        rekeyedIds,
        hasTeamIdColumn: contisHasTeamIdColumn,
      }
    }
  } else if (result.error) {
    lastCloudSyncError = result.error.message || '클라우드 저장에 실패했습니다.'
    return {
      ok: false,
      error: lastCloudSyncError,
      rekeyedIds,
      hasTeamIdColumn: contisHasTeamIdColumn,
    }
  }

  lastCloudSyncError = ''
  lastCloudSyncAt = Date.now()

  // Keep any active published shared viewer links automatically in sync with latest edits
  syncPublishedSharesForContis(activeUid, normalizedOwned).catch(() => {})
  return {
    ok: true,
    syncedAt: lastCloudSyncAt,
    rekeyedIds,
    hasTeamIdColumn: contisHasTeamIdColumn,
  }
}

export async function deleteContiFromCloud(userId, contiId) {
  if (!isSupabaseConfigured || !supabase || !userId || !contiId) return
  const activeUid = await getActiveSupabaseUserId(userId)
  if (!activeUid) return
  await supabase.from('contis').delete().eq('id', contiId).eq('owner_id', activeUid)
}

export function subscribeContisUpdates(userId, onRemoteContis, { pollIntervalMs = 5000 } = {}) {
  if (typeof onRemoteContis !== 'function') return () => {}
  let disposed = false
  let inFlight = false

  const triggerCloudPull = () => {
    if (disposed || inFlight || !isSupabaseConfigured || !supabase || !userId) return
    inFlight = true
    const pullStartedAt = Date.now()
    loadContisFromCloud(userId)
      .then((cloudContis) => {
        if (!disposed && Array.isArray(cloudContis)) {
          onRemoteContis(cloudContis, 'cloud', pullStartedAt)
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

  // Immediate refresh when returning to the app/tab or regaining network on iPad, Phone, or PC
  const onFocusOrVisible = () => {
    if (document.visibilityState === 'visible') {
      triggerCloudPull()
    }
  }
  window.addEventListener('focus', onFocusOrVisible)
  window.addEventListener('online', onFocusOrVisible)
  document.addEventListener('visibilitychange', onFocusOrVisible)

  // Foreground sync poll every 5 seconds so edits appear automatically across all devices
  const pollTimer = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      triggerCloudPull()
    }
  }, pollIntervalMs)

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
    window.removeEventListener('online', onFocusOrVisible)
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
        return { ...base, ...s, arrangement: s.arrangement || '', sections: base.sections, sheetType: 'vector' }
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

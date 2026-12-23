import { WORSHIP_CATALOG } from '../data/worshipCatalog'
import { getSavedToken, readLocalHybridDb, writeLocalHybridDb } from './authApi'
import { buildApiUrl, isSupabaseConfigured, supabase } from './supabaseClient'

const STORAGE_KEY = 'selah_conti_store_v1'
const LOCAL_SHARES_KEY = 'selah_local_shares_v1'

export function getScopedContisKey(userId = '') {
  const uid = String(userId || '').trim()
  return uid ? `${STORAGE_KEY}__${uid}` : ''
}

export function loadContisFromLocal(userId = '') {
  const scopedKey = getScopedContisKey(userId)
  // When not logged in, NEVER reveal previously saved work from localStorage
  if (!scopedKey) return []

  try {
    const rawScoped = localStorage.getItem(scopedKey)
    if (rawScoped) {
      const parsed = JSON.parse(rawScoped)
      if (Array.isArray(parsed)) return parsed
    }

    // One-time safe migration from legacy shared key for existing signed-in users
    const rawLegacy = localStorage.getItem(STORAGE_KEY)
    if (rawLegacy) {
      const parsedLegacy = JSON.parse(rawLegacy)
      if (Array.isArray(parsedLegacy)) {
        const ownLegacy = parsedLegacy.filter(
          (c) => c && (!c.ownerId || c.ownerId === userId)
        )
        if (ownLegacy.length > 0) {
          localStorage.setItem(scopedKey, JSON.stringify(ownLegacy))
          return ownLegacy
        }
      }
    }
  } catch {
    // Fallback to empty workspace until cloud sync completes
  }
  return []
}

export function saveContisToLocal(contis, userId = '') {
  const scopedKey = getScopedContisKey(userId)
  if (!scopedKey) return
  try {
    localStorage.setItem(scopedKey, JSON.stringify(contis))
  } catch {
    // Ignore quota errors
  }
}

export const CONTIS_STORAGE_KEY = STORAGE_KEY
const CONTI_TEAMS_LOCAL_KEY = 'wooridle_conti_teams_v1'
const PERSONAL_NOTES_LOCAL_KEY = 'wooridle_personal_notes_v1'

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

create or replace function public.save_shared_song_annotations(
  p_conti_id text,
  p_song_id text,
  p_shared_annotations jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_conti public.contis%rowtype;
  v_now timestamptz := now();
  v_clean_shared jsonb := coalesce(p_shared_annotations, '{"strokes":[],"stamps":[],"texts":[]}'::jsonb);
  v_updated_songs jsonb;
  v_found boolean := false;
begin
  if v_uid is null then
    raise exception '공유 노트를 저장하려면 먼저 로그인해 주세요.';
  end if;
  select * into v_conti from public.contis where id = p_conti_id;
  if v_conti.id is null then
    raise exception '대상 콘티를 찾을 수 없습니다.';
  end if;
  if v_conti.owner_id <> v_uid then
    if v_conti.team_id is null or not public.is_approved_team_member(v_conti.team_id) then
      raise exception '승인된 찬양팀 멤버만 이 콘티에 공유 노트를 남길 수 있습니다.';
    end if;
  end if;
  select exists (
    select 1 from jsonb_array_elements(coalesce(v_conti.songs, '[]'::jsonb)) as elem
    where elem->>'id' = p_song_id
  ) into v_found;
  if not v_found then
    raise exception '대상 악보를 찾을 수 없습니다.';
  end if;
  select coalesce(
    jsonb_agg(
      case
        when elem->>'id' = p_song_id then
          jsonb_set(elem, '{annotations}', jsonb_build_object('shared', v_clean_shared, 'personal', '{"strokes":[],"stamps":[],"texts":[]}'::jsonb), true)
        else elem
      end order by ord
    ), '[]'::jsonb
  ) into v_updated_songs
  from jsonb_array_elements(coalesce(v_conti.songs, '[]'::jsonb)) with ordinality as t(elem, ord);
  update public.contis set songs = v_updated_songs, updated_at = v_now where id = p_conti_id;
  update public.shared_contis set conti = jsonb_set(conti, '{songs}', v_updated_songs, true) where conti->>'id' = p_conti_id;
  return jsonb_build_object('ok', true, 'updatedAt', v_now);
end;
$$;

create or replace function public.save_shared_link_annotations(
  p_share_id text,
  p_song_id text,
  p_shared_annotations jsonb,
  p_pin text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_rec public.shared_contis%rowtype;
  v_authorized boolean := false;
  v_clean_shared jsonb := coalesce(p_shared_annotations, '{"strokes":[],"stamps":[],"texts":[]}'::jsonb);
  v_updated_songs jsonb;
  v_updated_conti jsonb;
  v_conti_id text;
  v_now timestamptz := now();
begin
  select * into v_rec from public.shared_contis where id = p_share_id;
  if v_rec.id is null then raise exception '공유된 콘티를 찾을 수 없습니다.'; end if;
  if v_rec.expires_at is not null and v_rec.expires_at < v_now then raise exception '공유 링크 유효기간이 만료되었습니다.'; end if;
  if v_rec.access_mode = 'public' then
    v_authorized := true;
  else
    if v_uid is not null then
      if v_rec.owner_id is not null and v_rec.owner_id = v_uid then v_authorized := true;
      elsif v_rec.team_id is not null and public.is_approved_team_member(v_rec.team_id) then v_authorized := true;
      end if;
    end if;
    if not v_authorized and v_rec.access_mode in ('pin', 'hybrid') and v_rec.pin is not null then
      if trim(coalesce(p_pin, '')) = trim(v_rec.pin) then v_authorized := true; end if;
    end if;
  end if;
  if not v_authorized then raise exception '이 공유 악보에 노트를 공유할 권한이 없습니다.'; end if;
  select coalesce(
    jsonb_agg(
      case
        when elem->>'id' = p_song_id then
          jsonb_set(elem, '{annotations}', jsonb_build_object('shared', v_clean_shared, 'personal', '{"strokes":[],"stamps":[],"texts":[]}'::jsonb), true)
        else elem
      end order by ord
    ), '[]'::jsonb
  ) into v_updated_songs
  from jsonb_array_elements(coalesce(v_rec.conti->'songs', '[]'::jsonb)) with ordinality as t(elem, ord);
  v_updated_conti := jsonb_set(v_rec.conti, '{songs}', v_updated_songs, true);
  update public.shared_contis set conti = v_updated_conti where id = p_share_id;
  v_conti_id := v_rec.conti->>'id';
  if v_conti_id is not null then
    update public.contis set songs = v_updated_songs, updated_at = v_now
    where id = v_conti_id and (
      owner_id = v_uid
      or (team_id is not null and v_uid is not null and public.is_approved_team_member(team_id))
      or (v_rec.owner_id is not null and owner_id = v_rec.owner_id)
    );
  end if;
  return jsonb_build_object('ok', true, 'updatedAt', v_now, 'conti', v_updated_conti);
end;
$$;

grant execute on function public.save_shared_song_annotations(text, text, jsonb) to authenticated;
grant execute on function public.save_shared_link_annotations(text, text, jsonb, text) to anon, authenticated;

do $$
begin
  begin alter publication supabase_realtime add table public.contis; exception when others then null; end;
  begin alter publication supabase_realtime add table public.team_members; exception when others then null; end;
end $$;`

const DEFAULT_SAMPLE_CONTI_IDS = new Set(['conti-sunday-main', 'conti-friday-prayer'])

export function isDefaultSampleContiId(contiId) {
  return DEFAULT_SAMPLE_CONTI_IDS.has(String(contiId || ''))
}

export const SONGBOOK_COVERS = [
  { id: 'teal', label: '딥 틸', accent: '#0f766e', soft: 'rgba(15, 118, 110, 0.12)' },
  { id: 'navy', label: '로얄 네이비', accent: '#1d4ed8', soft: 'rgba(29, 78, 216, 0.12)' },
  { id: 'amber', label: '웜 앰버', accent: '#b45309', soft: 'rgba(180, 83, 9, 0.12)' },
  { id: 'burgundy', label: '버건디', accent: '#9f1239', soft: 'rgba(159, 18, 57, 0.12)' },
  { id: 'forest', label: '포레스트', accent: '#15803d', soft: 'rgba(21, 128, 61, 0.12)' },
  { id: 'slate', label: '차콜 슬레이트', accent: '#334155', soft: 'rgba(51, 65, 85, 0.14)' },
]

export function isSongbookRecord(record) {
  if (!record || typeof record !== 'object') return false
  return record.kind === 'songbook' || String(record.id || '').startsWith('songbook-')
}

export function getSongbookCoverId(record) {
  const m = String(record?.notes || '').match(/__cover:([a-z]+)/i)
  const id = m?.[1]?.toLowerCase() || ''
  return SONGBOOK_COVERS.some((c) => c.id === id) ? id : 'teal'
}

export function getSongbookCover(record) {
  const id = getSongbookCoverId(record)
  return SONGBOOK_COVERS.find((c) => c.id === id) || SONGBOOK_COVERS[0]
}

export function encodeSongbookCoverNote(coverId = 'teal', extraNotes = '') {
  const safeCover = SONGBOOK_COVERS.some((c) => c.id === coverId) ? coverId : 'teal'
  const cleaned = String(extraNotes || '')
    .replace(/__cover:[a-z]+\s*/gi, '')
    .trim()
  return cleaned ? `__cover:${safeCover}\n${cleaned}` : `__cover:${safeCover}`
}

export const TRASH_RETENTION_DAYS = 30
const TRASH_MARK_RE = /__trashed:(\S+)\s*/i

export function getContiDeletedAt(record) {
  const m = String(record?.notes || '').match(TRASH_MARK_RE)
  return m ? m[1] : ''
}

export function isContiTrashed(record) {
  return Boolean(getContiDeletedAt(record))
}

export function markContiTrashed(record, iso = new Date().toISOString()) {
  const cleaned = String(record?.notes || '').replace(TRASH_MARK_RE, '').trim()
  return { ...record, notes: `__trashed:${iso}${cleaned ? `\n${cleaned}` : ''}`, updatedAt: iso }
}

export function restoreContiFromTrash(record) {
  return {
    ...record,
    notes: String(record?.notes || '').replace(TRASH_MARK_RE, '').trim(),
    updatedAt: new Date().toISOString(),
  }
}

export function getTrashDaysLeft(record, now = Date.now()) {
  const t = Date.parse(getContiDeletedAt(record))
  if (!t) return TRASH_RETENTION_DAYS
  return Math.max(0, Math.ceil(TRASH_RETENTION_DAYS - (now - t) / 86400000))
}

const STAGE_META_RE = /__meta:([A-Za-z0-9+/=_-]+)\s*/

export function getCleanContiNotes(record) {
  return String(record?.notes || '')
    .replace(TRASH_MARK_RE, '')
    .replace(/__cover:[a-z]+\s*/gi, '')
    .replace(STAGE_META_RE, '')
    .trim()
}

export function getContiStageMeta(record) {
  const m = String(record?.notes || '').match(STAGE_META_RE)
  if (!m) return { roster: {}, practiced: [] }
  try {
    const json = decodeURIComponent(escape(window.atob(m[1])))
    const parsed = JSON.parse(json)
    return {
      roster: parsed?.roster && typeof parsed.roster === 'object' ? parsed.roster : {},
      practiced: Array.isArray(parsed?.practiced) ? parsed.practiced : [],
    }
  } catch {
    return { roster: {}, practiced: [] }
  }
}

export function setContiStageMeta(record, meta) {
  const cleaned = String(record?.notes || '').replace(STAGE_META_RE, '').trim()
  const payload = {
    roster: meta?.roster && typeof meta.roster === 'object' ? meta.roster : {},
    practiced: Array.isArray(meta?.practiced) ? meta.practiced : [],
  }
  let encoded = ''
  try {
    encoded = window.btoa(unescape(encodeURIComponent(JSON.stringify(payload))))
  } catch {
    return record
  }
  return {
    ...record,
    notes: `${cleaned ? `${cleaned}\n` : ''}__meta:${encoded}`,
    updatedAt: new Date().toISOString(),
  }
}

export function createSongbookRecord({
  title = '나만의 찬양 악보집',
  subtitle = '',
  coverId = 'teal',
  ownerId = null,
  ownerName = '',
  songs = [],
} = {}) {
  const uidTag = ownerId ? String(ownerId).slice(0, 6) : 'u'
  const id = `songbook-${uidTag}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`
  return {
    id,
    kind: 'songbook',
    ownerId: ownerId || null,
    teamId: null,
    title: String(title || '').trim() || '나만의 찬양 악보집',
    date: '나만의 악보집',
    leader: String(ownerName || '').trim() || '나만의 악보집',
    theme: String(subtitle || '').trim(),
    notes: encodeSongbookCoverNote(coverId),
    songs: Array.isArray(songs) ? songs : [],
    updatedAt: new Date().toISOString(),
  }
}

function emptyAnnotationLayer() {
  return { strokes: [], stamps: [], texts: [] }
}

function readLocalPersonalNotesMap() {
  try {
    const raw = localStorage.getItem(PERSONAL_NOTES_LOCAL_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeLocalPersonalNotesMap(map) {
  try {
    localStorage.setItem(PERSONAL_NOTES_LOCAL_KEY, JSON.stringify(map || {}))
  } catch {
    // ignore quota
  }
}

export function savePersonalAnnotationsForSong(contiId, songId, personalLayer) {
  if (!contiId || !songId) return
  const map = readLocalPersonalNotesMap()
  const key = `${contiId}::${songId}`
  const clean = {
    strokes: Array.isArray(personalLayer?.strokes) ? personalLayer.strokes : [],
    stamps: Array.isArray(personalLayer?.stamps) ? personalLayer.stamps : [],
    texts: Array.isArray(personalLayer?.texts) ? personalLayer.texts : [],
  }
  const hasAny = clean.strokes.length > 0 || clean.stamps.length > 0 || clean.texts.length > 0
  if (hasAny) {
    map[key] = clean
  } else {
    delete map[key]
  }
  writeLocalPersonalNotesMap(map)
}

export function hydratePersonalAnnotationsOnContis(contis) {
  if (!Array.isArray(contis)) return []
  const map = readLocalPersonalNotesMap()
  return contis.map((c) => {
    if (!c || !Array.isArray(c.songs)) return c
    let changed = false
    const songs = c.songs.map((s) => {
      if (!s?.id) return s
      const savedPersonal = map[`${c.id}::${s.id}`]
      const currentPersonal = s.annotations?.personal
      if (savedPersonal) {
        changed = true
        return {
          ...s,
          annotations: {
            shared: s.annotations?.shared || emptyAnnotationLayer(),
            personal: savedPersonal,
          },
        }
      }
      if (
        currentPersonal &&
        ((currentPersonal.strokes?.length || 0) > 0 ||
          (currentPersonal.stamps?.length || 0) > 0 ||
          (currentPersonal.texts?.length || 0) > 0)
      ) {
        return s
      }
      return s
    })
    return changed ? { ...c, songs } : c
  })
}

function stripPersonalAnnotationsFromSongs(songs) {
  if (!Array.isArray(songs)) return []
  return songs.map((song) => ({
    ...song,
    annotations: {
      shared: song.annotations?.shared || emptyAnnotationLayer(),
      personal: emptyAnnotationLayer(),
    },
  }))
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
let teamNotesRpcReady = true
let lastCloudSyncError = ''
let lastCloudSyncAt = 0

export function getCloudSyncDiagnostics() {
  return {
    hasTeamIdColumn: contisHasTeamIdColumn,
    hasTeamNotesRpc: teamNotesRpcReady,
    lastError: lastCloudSyncError,
    lastSyncedAt: lastCloudSyncAt,
  }
}

export function reprobeTeamIdColumn() {
  contisHasTeamIdColumn = true
  teamNotesRpcReady = true
}

export function resetCloudSyncTestState() {
  contisHasTeamIdColumn = true
  teamNotesRpcReady = true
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

  // Start from remote list, never allowing an OLDER stale remote row to clobber a NEWER local edit or shared note,
  // and preserving local teamId whenever the cloud table does not yet have a team_id column!
  const byId = new Map()
  for (const r of remoteList) {
    if (!r?.id) continue
    const localMatch = localById.get(r.id)
    const localTs = localMatch ? toTimestampMs(localMatch.updatedAt) : 0
    const remoteTs = toTimestampMs(r.updatedAt)

    if (localMatch && localTs > remoteTs) {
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

  return hydratePersonalAnnotationsOnContis(
    Array.from(byId.values()).sort(
      (a, b) => toTimestampMs(b.updatedAt) - toTimestampMs(a.updatedAt)
    )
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
      return hydratePersonalAnnotationsOnContis(mapped)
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
  return hydratePersonalAnnotationsOnContis(data.map((row) => mapCloudContiRow(row, fallbackTeamMap)))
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
      songs: stripPersonalAnnotationsFromSongs(c.songs || []),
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

function isMissingRpcError(error) {
  const msg = String(error?.message || '')
  return (
    error?.code === '42883' ||
    error?.code === 'PGRST202' ||
    /could not find the function|does not exist/i.test(msg)
  )
}

export async function saveSharedSongAnnotationsToCloud(contiId, songId, sharedLayer) {
  if (!isSupabaseConfigured || !supabase || !contiId || !songId) {
    return { ok: false, skipped: true }
  }
  const activeUid = await getActiveSupabaseUserId()
  if (!activeUid) {
    return { ok: false, noSession: true, error: '로그인 세션을 확인하는 중입니다.' }
  }

  const cleanShared = {
    strokes: Array.isArray(sharedLayer?.strokes) ? sharedLayer.strokes : [],
    stamps: Array.isArray(sharedLayer?.stamps) ? sharedLayer.stamps : [],
    texts: Array.isArray(sharedLayer?.texts) ? sharedLayer.texts : [],
  }

  const { data, error } = await supabase.rpc('save_shared_song_annotations', {
    p_conti_id: contiId,
    p_song_id: songId,
    p_shared_annotations: cleanShared,
  })

  if (error) {
    if (isMissingRpcError(error)) {
      teamNotesRpcReady = false
      return {
        ok: false,
        missingRpc: true,
        error: '팀원 공유 노트를 서버에 저장하려면 Supabase SQL을 한 번 실행해 주세요.',
      }
    }
    return { ok: false, error: error.message || '팀 공유 노트 저장에 실패했습니다.' }
  }

  teamNotesRpcReady = true
  lastCloudSyncError = ''
  lastCloudSyncAt = Date.now()
  return { ok: true, updatedAt: data?.updatedAt || new Date().toISOString() }
}

export async function saveSharedLinkAnnotationsToCloud(shareId, songId, sharedLayer, pin = '') {
  if (!shareId || !songId) return { ok: false, skipped: true }

  const cleanShared = {
    strokes: Array.isArray(sharedLayer?.strokes) ? sharedLayer.strokes : [],
    stamps: Array.isArray(sharedLayer?.stamps) ? sharedLayer.stamps : [],
    texts: Array.isArray(sharedLayer?.texts) ? sharedLayer.texts : [],
  }

  if (isSupabaseConfigured && supabase && !shareId.startsWith('loc-')) {
    const { data, error } = await supabase.rpc('save_shared_link_annotations', {
      p_share_id: shareId,
      p_song_id: songId,
      p_shared_annotations: cleanShared,
      p_pin: String(pin || ''),
    })
    if (error) {
      if (isMissingRpcError(error)) {
        teamNotesRpcReady = false
        return {
          ok: false,
          missingRpc: true,
          error: '공유 링크에서 팀 노트를 저장하려면 Supabase SQL을 한 번 실행해 주세요.',
        }
      }
      return { ok: false, error: error.message || '공유 노트 저장에 실패했습니다.' }
    }
    teamNotesRpcReady = true
    return { ok: true, conti: data?.conti || null, updatedAt: data?.updatedAt || new Date().toISOString() }
  }

  // Local hybrid fallback (for loc- shares)
  if (shareId.startsWith('loc-')) {
    const db = readLocalHybridDb()
    const target = db.shares?.[shareId]
    if (target?.conti?.songs) {
      target.conti = {
        ...target.conti,
        songs: target.conti.songs.map((s) =>
          s.id === songId
            ? {
                ...s,
                annotations: {
                  shared: cleanShared,
                  personal: emptyAnnotationLayer(),
                },
              }
            : s
        ),
      }
      writeLocalHybridDb(db)
      return { ok: true, conti: target.conti }
    }
  }

  return { ok: false, error: '공유 노트를 저장할 수 없습니다.' }
}

export function subscribeContisUpdates(userId, onRemoteContis, { pollIntervalMs = 25000 } = {}) {
  const scopedKey = getScopedContisKey(userId)
  if (typeof onRemoteContis !== 'function' || !scopedKey) return () => {}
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

  // Cross-tab instant localStorage sync (same browser/device & same signed-in account)
  const onStorage = (e) => {
    if (e.key !== scopedKey || !e.newValue || disposed) return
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

export async function publishSharedLibrary(
  libraryPayload,
  { accessMode = 'public', pin = '', teamId = null, expiresInDays = 30 } = {}
) {
  if (!libraryPayload || !Array.isArray(libraryPayload.songs) || libraryPayload.songs.length === 0) {
    throw new Error('공유할 악보가 없습니다. 보관함에 악보를 먼저 추가해 주세요.')
  }
  const result = await publishSharedConti(libraryPayload, {
    includePersonal: false,
    accessMode,
    pin,
    teamId,
    expiresInDays,
  })
  const libraryUrl = `${window.location.origin}${window.location.pathname}?library=${encodeURIComponent(result.id)}`
  return {
    ...result,
    url: libraryUrl,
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
    `[워십북 · Worship-Book] ${conti.title}`,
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
    if (song.youtubeUrl) {
      lines.push(`   ▶ 참고 영상: ${song.youtubeUrl}`)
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

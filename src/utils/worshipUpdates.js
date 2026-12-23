// Client-side fetcher & localStorage cache for auto-updating live YouTube worship releases
import { buildApiUrl } from './supabaseClient'
import { isValidLiveWorshipSong } from './worshipVideoFilter'

const LEGACY_CACHE_KEYS = [
  'wooridle_worship_updates_cache_v1',
  'wooridle_worship_updates_cache_v2',
  'wooridle_worship_updates_cache_v3',
]
const WORSHIP_UPDATES_CACHE_KEY = 'wooridle_worship_updates_cache_v4'
export const WORSHIP_UPDATES_TTL_MS = 15 * 60 * 1000 // 15 minutes

export function buildWorshipChartLists(items = []) {
  const list = Array.isArray(items) ? items : []
  const now = Date.now()
  const dayMs = 24 * 60 * 60 * 1000
  const byViewsDesc = (a, b) =>
    (Number(b?.viewCount) || 0) - (Number(a?.viewCount) || 0) ||
    String(b?.publishedAt || '').localeCompare(String(a?.publishedAt || ''))

  const withinDays = (days) =>
    list.filter((item) => {
      const ts = Date.parse(item?.publishedAt || '')
      return Number.isFinite(ts) && now - ts >= -dayMs && now - ts <= days * dayMs
    })

  const latestSongs = list
    .slice()
    .sort((a, b) => String(b?.publishedAt || '').localeCompare(String(a?.publishedAt || '')))
  const weeklyPool = withinDays(7)
  const monthlyPool = withinDays(30)
  const weeklyBest = (weeklyPool.length >= 3 ? weeklyPool : withinDays(14).length >= 3 ? withinDays(14) : latestSongs)
    .slice()
    .sort(byViewsDesc)
    .slice(0, 30)
  const monthlyBest = (monthlyPool.length >= 3 ? monthlyPool : latestSongs)
    .slice()
    .sort(byViewsDesc)
    .slice(0, 30)

  return { latestSongs, weeklyBest, monthlyBest }
}

export function formatViewCountLabel(viewCount = 0) {
  const n = Number(viewCount) || 0
  if (n <= 0) return ''
  if (n >= 10000) {
    const man = n / 10000
    return `${man >= 10 ? Math.round(man) : man.toFixed(1)}만회`
  }
  return `${n.toLocaleString('ko-KR')}회`
}

export function sanitizeWorshipUpdatesPayload(payload) {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.latestSongs)) {
    return null
  }
  const keepItem = (item) =>
    Boolean(
      item &&
        isValidLiveWorshipSong({
          title: item.title,
          youtubeUrl: item.youtubeUrl,
          linkHref: item.linkHref,
          description: item.description,
        })
    )

  const latestSongs = payload.latestSongs.filter(keepItem)
  const rawByTeam = payload.byTeam && typeof payload.byTeam === 'object' ? payload.byTeam : {}
  const byTeam = {}
  for (const [teamId, list] of Object.entries(rawByTeam)) {
    byTeam[teamId] = Array.isArray(list) ? list.filter(keepItem) : []
  }

  const derived = buildWorshipChartLists(latestSongs)
  const weeklyBest = Array.isArray(payload.weeklyBest)
    ? payload.weeklyBest.filter(keepItem)
    : derived.weeklyBest
  const monthlyBest = Array.isArray(payload.monthlyBest)
    ? payload.monthlyBest.filter(keepItem)
    : derived.monthlyBest

  return {
    ...payload,
    byTeam,
    latestSongs,
    weeklyBest,
    monthlyBest,
    totalCount: latestSongs.length,
  }
}

export function loadCachedWorshipUpdates() {
  try {
    // Purge legacy caches that could contain unfiltered Shorts, Podcasts, or non-song worship service videos
    for (const legacyKey of LEGACY_CACHE_KEYS) {
      window.localStorage.removeItem(legacyKey)
    }
    const raw = window.localStorage.getItem(WORSHIP_UPDATES_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return sanitizeWorshipUpdatesPayload(parsed)
  } catch {
    return null
  }
}

export function saveCachedWorshipUpdates(payload) {
  const clean = sanitizeWorshipUpdatesPayload(payload)
  if (!clean) return
  try {
    window.localStorage.setItem(
      WORSHIP_UPDATES_CACHE_KEY,
      JSON.stringify({
        ...clean,
        cachedAt: Date.now(),
      })
    )
  } catch {
    // ignore storage quota issues
  }
}

export function isWorshipUpdatesCacheFresh(cached, ttlMs = WORSHIP_UPDATES_TTL_MS) {
  if (!cached || !cached.cachedAt || !Array.isArray(cached.latestSongs) || cached.latestSongs.length === 0) {
    return false
  }
  return Date.now() - Number(cached.cachedAt) < ttlMs
}

export function isWithinRecentDays(isoDate, days = 14) {
  if (!isoDate) return false
  const ts = Date.parse(isoDate)
  if (!Number.isFinite(ts)) return false
  const diffMs = Date.now() - ts
  return diffMs >= -86400000 && diffMs <= days * 24 * 60 * 60 * 1000
}

export function countRecentLiveReleases(updates, days = 14) {
  if (!updates || !Array.isArray(updates.latestSongs)) return 0
  return updates.latestSongs.filter((item) => isWithinRecentDays(item.publishedAt, days)).length
}

export function formatPublishDateLabel(isoDate = '') {
  if (!isoDate) return ''
  const ts = Date.parse(isoDate)
  if (!Number.isFinite(ts)) return String(isoDate).slice(0, 10)
  const diffDays = Math.floor((Date.now() - ts) / (24 * 60 * 60 * 1000))
  if (diffDays <= 0) return '오늘'
  if (diffDays === 1) return '어제'
  if (diffDays < 7) return `${diffDays}일 전`
  if (diffDays < 28) return `${Math.floor(diffDays / 7)}주 전`
  return String(isoDate).slice(0, 10)
}

export function formatLastSyncedTime(isoDate = '') {
  if (!isoDate) return ''
  const d = new Date(isoDate)
  if (Number.isNaN(d.getTime())) return ''
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

export async function fetchWorshipUpdates({ forceRefresh = false } = {}) {
  const cached = loadCachedWorshipUpdates()
  if (!forceRefresh && isWorshipUpdatesCacheFresh(cached)) {
    return { data: cached, fromCache: true, error: '' }
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 11000)
  try {
    const endpoint = buildApiUrl(`/api/worship-updates${forceRefresh ? '?refresh=1' : ''}`)
    const res = await fetch(endpoint, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) {
      throw new Error(`서버 응답 오류 (${res.status})`)
    }
    const contentType = res.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      throw new Error('실시간 업데이트 API는 배포 서버(Vercel)에서 자동 동기화됩니다.')
    }
    const rawPayload = await res.json()
    const payload = sanitizeWorshipUpdatesPayload(rawPayload)
    if (!payload) {
      throw new Error('최신 찬양 데이터 형식이 올바르지 않습니다.')
    }
    if (payload.latestSongs.length > 0) {
      saveCachedWorshipUpdates(payload)
    }
    return {
      data: payload.latestSongs.length > 0 ? payload : cached || payload,
      fromCache: false,
      error: '',
    }
  } catch (err) {
    const fallbackMsg =
      err?.name === 'AbortError'
        ? '네트워크 응답이 지연되어 저장된 추천 목록을 표시합니다.'
        : err?.message || '실시간 신곡을 불러오지 못했습니다.'
    return {
      data: cached || null,
      fromCache: Boolean(cached),
      error: fallbackMsg,
    }
  } finally {
    clearTimeout(timeout)
  }
}

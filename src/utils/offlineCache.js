// Offline caching utilities for Worship-Book (워십북)
// Precaches sheet music images into Cache Storage and stores shared conti snapshots for zero-Wi-Fi worship stages

export const SHEET_CACHE_NAME = 'worshipbook-sheets-v2'
const OFFLINE_SHARE_PREFIX = 'wooridle_offline_share_v1_'

export function collectContiRemoteSheetUrls(conti) {
  const songs = Array.isArray(conti?.songs) ? conti.songs : []
  const urls = new Set()
  for (const song of songs) {
    const candidates = [song?.imageUrl, song?.originalImageUrl, song?.fallbackImageUrl]
    for (const raw of candidates) {
      const s = String(raw || '').trim()
      if (!s || s.startsWith('data:') || s.startsWith('blob:')) continue
      if (s.startsWith('/') || /^https?:\/\//i.test(s)) {
        urls.add(s)
        break // primary image URL per song is enough
      }
    }
  }
  return Array.from(urls)
}

export function saveOfflineSharedConti(shareId, payload) {
  if (!shareId || !payload?.conti) return
  try {
    window.localStorage.setItem(
      `${OFFLINE_SHARE_PREFIX}${shareId}`,
      JSON.stringify({
        ...payload,
        offlineSavedAt: new Date().toISOString(),
      })
    )
  } catch {
    // ignore storage quota errors
  }
}

export function loadOfflineSharedConti(shareId) {
  if (!shareId) return null
  try {
    const raw = window.localStorage.getItem(`${OFFLINE_SHARE_PREFIX}${shareId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed?.conti ? parsed : null
  } catch {
    return null
  }
}

export async function cacheContiSheetsOffline(conti, { shareId = '', sharePayload = null } = {}) {
  if (!conti) return { total: 0, cached: 0, ready: false }

  if (shareId && sharePayload?.conti) {
    saveOfflineSharedConti(shareId, sharePayload)
  }

  const songs = Array.isArray(conti.songs) ? conti.songs : []
  const remoteUrls = collectContiRemoteSheetUrls(conti)
  const inlineCount = songs.filter((s) => {
    const src = String(s?.imageUrl || s?.originalImageUrl || '').trim()
    return src.startsWith('data:') || !src
  }).length

  if (remoteUrls.length === 0) {
    return { total: songs.length, cached: songs.length, ready: true }
  }

  let cachedRemote = 0
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(SHEET_CACHE_NAME)
      for (const url of remoteUrls) {
        try {
          const hit = await cache.match(url)
          if (hit) {
            cachedRemote += 1
            continue
          }
          const isSameOrigin = url.startsWith('/') || url.startsWith(window.location.origin)
          const res = await fetch(url, isSameOrigin ? {} : { mode: 'no-cors', credentials: 'omit' })
          if (res && (res.ok || res.type === 'opaque')) {
            await cache.put(url, res.clone())
            cachedRemote += 1
          }
        } catch {
          // continue caching remaining sheets
        }
      }
    } catch {
      // ignore Cache Storage errors in restricted modes
    }
  }

  // Also inform active Service Worker if available
  try {
    navigator.serviceWorker?.controller?.postMessage({
      type: 'CACHE_SHEET_URLS',
      urls: remoteUrls,
    })
  } catch {
    // ignore postMessage errors
  }

  const total = inlineCount + remoteUrls.length
  const cached = inlineCount + cachedRemote
  return {
    total,
    cached,
    ready: cached >= total,
  }
}

export async function checkContiOfflineStatus(conti) {
  if (!conti) return { total: 0, cached: 0, ready: false }
  const songs = Array.isArray(conti.songs) ? conti.songs : []
  const remoteUrls = collectContiRemoteSheetUrls(conti)
  const inlineCount = songs.length - remoteUrls.length
  if (remoteUrls.length === 0) {
    return { total: songs.length, cached: songs.length, ready: songs.length > 0 }
  }
  let cachedRemote = 0
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(SHEET_CACHE_NAME)
      for (const url of remoteUrls) {
        if (await cache.match(url)) cachedRemote += 1
      }
    } catch {
      // ignore
    }
  }
  const cached = Math.max(0, inlineCount) + cachedRemote
  return {
    total: songs.length,
    cached,
    ready: songs.length > 0 && cachedRemote >= remoteUrls.length,
  }
}

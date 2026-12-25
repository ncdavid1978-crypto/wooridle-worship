// Offline-capable Service Worker for Worship-Book (워십북)
// - App shell & JS/CSS chunks: stale-while-revalidate (instant load + offline ready)
// - Navigations: network-first with cached index.html fallback
// - Sheet images (/api/image-proxy & precached sheets): cache-first with network fallback
// - Auth/Supabase/live APIs: network-only

const SHELL_CACHE = 'worshipbook-shell-v11'
const SHEET_CACHE = 'worshipbook-sheets-v2'
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/logo.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  const validCaches = new Set([SHELL_CACHE, SHEET_CACHE])
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !validCaches.has(k)).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('message', (event) => {
  const data = event?.data
  if (!data || typeof data !== 'object') return

  if (data.type === 'CACHE_SHEET_URLS' && Array.isArray(data.urls)) {
    event.waitUntil(
      caches.open(SHEET_CACHE).then(async (cache) => {
        for (const rawUrl of data.urls) {
          if (!rawUrl || typeof rawUrl !== 'string') continue
          try {
            const existing = await cache.match(rawUrl)
            if (existing) continue
            const res = await fetch(rawUrl, { credentials: 'omit' })
            if (res && (res.ok || res.type === 'opaque')) {
              await cache.put(rawUrl, res.clone())
            }
          } catch {
            // ignore unreachable single sheet image
          }
        }
      })
    )
  }
})

function isStaticAsset(url) {
  return (
    url.pathname.startsWith('/assets/') ||
    /\.(?:js|css|png|jpg|jpeg|webp|svg|ico|woff2?|webmanifest)$/i.test(url.pathname)
  )
}

function isFontAsset(url) {
  return url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  const url = new URL(req.url)
  const sameOrigin = url.origin === self.location.origin

  // 1. Sheet image proxy -> cache-first so opened/precached sheets always work offline
  if (sameOrigin && url.pathname.startsWith('/api/image-proxy')) {
    event.respondWith(
      caches.open(SHEET_CACHE).then(async (cache) => {
        const cached = await cache.match(req)
        if (cached) return cached
        const res = await fetch(req)
        if (res && res.ok) {
          cache.put(req, res.clone()).catch(() => {})
        }
        return res
      })
    )
    return
  }

  // 2. Skip all other API calls & Supabase/YouTube traffic (always live network)
  if (sameOrigin && url.pathname.startsWith('/api/')) return
  if (
    !sameOrigin &&
    !isFontAsset(url) &&
    req.destination !== 'image'
  ) {
    return
  }

  // 3. Page navigations -> network-first, fall back to cached app shell offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone()
            caches.open(SHELL_CACHE).then((c) => c.put('/index.html', copy)).catch(() => {})
          }
          return res
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE)
          return (await cache.match('/index.html')) || (await cache.match('/')) || Response.error()
        })
    )
    return
  }

  // 4. App shell assets & Google Fonts -> stale-while-revalidate
  if ((sameOrigin && isStaticAsset(url)) || isFontAsset(url)) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(req)
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              cache.put(req, res.clone()).catch(() => {})
            }
            return res
          })
          .catch(() => cached)
        return cached || networkPromise
      })
    )
    return
  }

  // 5. External sheet images cached in SHEET_CACHE -> cache-first if already saved
  if (!sameOrigin && req.destination === 'image') {
    event.respondWith(
      caches.open(SHEET_CACHE).then(async (cache) => {
        const cached = await cache.match(req)
        if (cached) return cached
        return fetch(req)
      })
    )
  }
})

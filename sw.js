// Minimal network-first Service Worker for PWA installability without stale-cache lock-in
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', () => {
  // Always let the browser fetch the latest live version from the network
})

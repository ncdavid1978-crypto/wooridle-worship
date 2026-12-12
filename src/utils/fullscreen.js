/**
 * Cross-browser Native Fullscreen & Screen Wake Lock utilities.
 * Supports iPadOS Safari (webkitRequestFullscreen), Android/Desktop Chrome & Edge
 * (requestFullscreen with navigationUI: 'hide'), and PWA standalone detection.
 */

export function isStandalonePwa() {
  if (typeof window === 'undefined') return false
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.navigator.standalone === true
    )
  } catch {
    return false
  }
}

export function isNativeFullscreenSupported() {
  if (typeof document === 'undefined') return false
  const el = document.documentElement
  const hasRequest = Boolean(
    el && (typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function')
  )
  if (!hasRequest) return false
  if (document.fullscreenEnabled === false || document.webkitFullscreenEnabled === false) {
    return false
  }
  return true
}

export function isNativeFullscreenActive() {
  if (typeof document === 'undefined') return false
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement)
}

/**
 * MUST be invoked synchronously inside a user click/tap gesture handler so iPadOS Safari
 * and Chrome allow hiding the browser URL bar and entering true OS fullscreen.
 */
export function enterNativeFullscreen(targetEl = null) {
  if (typeof document === 'undefined') {
    return { supported: false, alreadyStandalone: false, promise: Promise.resolve(false) }
  }
  if (isStandalonePwa()) {
    return { supported: true, alreadyStandalone: true, promise: Promise.resolve(true) }
  }
  if (isNativeFullscreenActive()) {
    return { supported: true, alreadyStandalone: false, promise: Promise.resolve(true) }
  }

  const el = targetEl || document.documentElement
  if (!el) {
    return { supported: false, alreadyStandalone: false, promise: Promise.resolve(false) }
  }

  try {
    if (typeof el.requestFullscreen === 'function') {
      const res = el.requestFullscreen({ navigationUI: 'hide' })
      const promise =
        res && typeof res.then === 'function'
          ? res
              .then(() => true)
              .catch(() => {
                // Retry without options object on browsers that reject navigationUI
                try {
                  const retry = el.requestFullscreen()
                  if (retry && typeof retry.then === 'function') {
                    return retry.then(() => true).catch(() => false)
                  }
                  return true
                } catch {
                  return false
                }
              })
          : Promise.resolve(true)
      return { supported: true, alreadyStandalone: false, promise }
    }

    if (typeof el.webkitRequestFullscreen === 'function') {
      const res = el.webkitRequestFullscreen()
      const promise =
        res && typeof res.then === 'function'
          ? res.then(() => true).catch(() => false)
          : Promise.resolve(true)
      return { supported: true, alreadyStandalone: false, promise }
    }
  } catch {
    return { supported: false, alreadyStandalone: false, promise: Promise.resolve(false) }
  }

  return { supported: false, alreadyStandalone: false, promise: Promise.resolve(false) }
}

export function exitNativeFullscreen() {
  if (typeof document === 'undefined') return
  if (!isNativeFullscreenActive()) return
  try {
    if (typeof document.exitFullscreen === 'function') {
      const res = document.exitFullscreen()
      if (res && typeof res.catch === 'function') res.catch(() => {})
      return
    }
    if (typeof document.webkitExitFullscreen === 'function') {
      const res = document.webkitExitFullscreen()
      if (res && typeof res.catch === 'function') res.catch(() => {})
    }
  } catch {
    // ignore
  }
}

export function subscribeFullscreenChange(callback) {
  if (typeof document === 'undefined') return () => {}
  const handler = () => callback(isNativeFullscreenActive())
  document.addEventListener('fullscreenchange', handler)
  document.addEventListener('webkitfullscreenchange', handler)
  return () => {
    document.removeEventListener('fullscreenchange', handler)
    document.removeEventListener('webkitfullscreenchange', handler)
  }
}

/**
 * Keeps the tablet/phone screen awake while performing in Viewer mode.
 * Returns a cleanup function that releases the wake lock.
 */
export function startScreenWakeLock() {
  if (typeof navigator === 'undefined' || !navigator.wakeLock?.request) {
    return () => {}
  }
  let sentinel = null
  let disposed = false

  const acquire = async () => {
    if (disposed || document.visibilityState !== 'visible') return
    try {
      sentinel = await navigator.wakeLock.request('screen')
    } catch {
      // ignore (e.g. low power mode or unsupported context)
    }
  }

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      acquire()
    }
  }

  acquire()
  document.addEventListener('visibilitychange', onVisibilityChange)

  return () => {
    disposed = true
    document.removeEventListener('visibilitychange', onVisibilityChange)
    if (sentinel) {
      sentinel.release().catch(() => {})
      sentinel = null
    }
  }
}

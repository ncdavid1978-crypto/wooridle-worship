// YouTube URL parser, embed builder, and worship reference search helper

const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/

export function extractYoutubeVideoId(input = '') {
  const raw = String(input || '').trim()
  if (!raw) return ''
  if (YT_ID_RE.test(raw)) return raw

  try {
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
    const u = new URL(normalized)
    const host = u.hostname.replace(/^www\./i, '').toLowerCase()

    if (host === 'youtu.be') {
      const seg = u.pathname.replace(/^\/+/, '').split('/')[0]
      if (YT_ID_RE.test(seg)) return seg
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const vParam = u.searchParams.get('v')
      if (vParam && YT_ID_RE.test(vParam)) return vParam

      const parts = u.pathname.replace(/^\/+/, '').split('/')
      if (
        parts.length >= 2 &&
        (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v')
      ) {
        if (YT_ID_RE.test(parts[1])) return parts[1]
      }
    }
  } catch {
    // Fallback regex extraction from pasted text containing a YouTube URL
    const match = raw.match(/(?:v=|youtu\.be\/|\/embed\/|\/shorts\/)([a-zA-Z0-9_-]{11})/)
    if (match && YT_ID_RE.test(match[1])) return match[1]
  }

  return ''
}

export function normalizeYoutubeUrl(input = '') {
  const id = extractYoutubeVideoId(input)
  if (!id) return String(input || '').trim()
  return `https://youtu.be/${id}`
}

export function buildYoutubeWatchUrl(input = '') {
  const id = extractYoutubeVideoId(input)
  if (!id) return ''
  return `https://www.youtube.com/watch?v=${id}`
}

export function buildYoutubeEmbedUrl(input = '', { enableJsApi = false, origin = '' } = {}) {
  const id = extractYoutubeVideoId(input)
  if (!id) return ''
  let url = `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`
  if (enableJsApi) {
    url += '&enablejsapi=1'
    if (origin) {
      url += `&origin=${encodeURIComponent(origin)}`
    }
  }
  return url
}

export function formatMediaTime(seconds = 0) {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
  const hrs = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  const mm = String(mins).padStart(2, '0')
  const ss = String(secs).padStart(2, '0')
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`
}

export function buildYoutubeThumbnailUrl(input = '') {
  const id = extractYoutubeVideoId(input)
  if (!id) return ''
  return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`
}

export function buildYoutubeSearchUrl(title = '', key = '', artist = '') {
  const query = [String(title || '').trim(), key ? `${key}키` : '', String(artist || '').trim(), '찬양']
    .filter(Boolean)
    .join(' ')
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query || '찬양 예배')}`
}

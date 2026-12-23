// Worship Song History Analyzer (calculates last sung date & frequency across saved contis)

export function normalizeHistoryTitle(title = '') {
  return String(title || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9가-힣]/g, '')
}

function parseContiTimestamp(conti) {
  const rawDate = String(conti?.date || '').trim()
  const m = rawDate.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/)
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    if (!Number.isNaN(d.getTime())) return d.getTime()
  }
  const upd = Date.parse(conti?.updatedAt || '')
  return Number.isFinite(upd) ? upd : 0
}

export function formatHistoryAgo(ts) {
  if (!ts) return ''
  const diffDays = Math.floor((Date.now() - ts) / 86400000)
  if (diffDays <= 0) return '오늘'
  if (diffDays === 1) return '어제'
  if (diffDays < 7) return `${diffDays}일 전`
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}주 전`
  if (diffDays < 365) return `${Math.floor(diffDays / 30)}개월 전`
  return `${Math.floor(diffDays / 365)}년 전`
}

/**
 * Builds a Map<normalizedTitle, { count, lastTs, lastDate, agoLabel }> from regular contis.
 */
export function buildSongHistoryMap(contis = []) {
  const map = new Map()
  if (!Array.isArray(contis)) return map

  for (const conti of contis) {
    const songs = Array.isArray(conti?.songs) ? conti.songs : []
    const ts = parseContiTimestamp(conti)
    const dateStr = String(conti?.date || '').trim()
    const seenInConti = new Set()

    for (const song of songs) {
      const key = normalizeHistoryTitle(song?.title)
      if (!key || seenInConti.has(key)) continue
      seenInConti.add(key)

      const prev = map.get(key)
      if (!prev) {
        map.set(key, {
          count: 1,
          lastTs: ts,
          lastDate: dateStr,
          agoLabel: formatHistoryAgo(ts),
        })
      } else {
        const newer = ts >= prev.lastTs
        map.set(key, {
          count: prev.count + 1,
          lastTs: newer ? ts : prev.lastTs,
          lastDate: newer ? dateStr || prev.lastDate : prev.lastDate,
          agoLabel: formatHistoryAgo(newer ? ts : prev.lastTs),
        })
      }
    }
  }

  return map
}

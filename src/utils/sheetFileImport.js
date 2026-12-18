// Smart filename parser & fast image compressor for batch sheet music uploads
import { createBlankSong } from '../data/worshipCatalog.js'
import { FULL_WORSHIP_SONG_INDEX } from '../data/worshipSongIndex.js'
import { MUSICAL_KEYS } from './transpose.js'

const VALID_KEY_SET = new Set(MUSICAL_KEYS.map((k) => k.toUpperCase()))

const INDEX_KEY_BY_NORM = (() => {
  const map = new Map()
  const norm = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/\([^)]*\)/g, '')
      .replace(/[^a-z0-9가-힣]/g, '')
  for (const item of FULL_WORSHIP_SONG_INDEX) {
    const nt = norm(item.title)
    if (nt && item.key && !map.has(nt)) {
      map.set(nt, item.key)
    }
    if (item.alias) {
      const na = norm(item.alias)
      if (na && !na.startsWith('찬') && item.key && !map.has(na)) {
        map.set(na, item.key)
      }
    }
  }
  return map
})()

function normalizeDetectedKey(raw = '') {
  const s = String(raw || '')
    .trim()
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/\s*(key|키|코드|chord)$/i, '')
    .trim()
  if (!s) return ''
  const upper = s.charAt(0).toUpperCase() + s.slice(1)
  if (VALID_KEY_SET.has(upper.toUpperCase())) {
    const matched = MUSICAL_KEYS.find((k) => k.toUpperCase() === upper.toUpperCase())
    return matched || upper
  }
  // Support minor keys like Em, Dm, Am, Bm
  if (/^[A-G][#b]?m$/i.test(upper)) {
    return upper.charAt(0).toUpperCase() + upper.slice(1).toLowerCase()
  }
  return ''
}

export function parseSheetFilename(filename = '') {
  const withoutExt = String(filename || '')
    .replace(/\.[^.]+$/, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  // Strip leading track numbers like "01. ", "02 - ", "12) "
  let cleanTitle = withoutExt.replace(/^\d{1,3}\s*[.)\-_]\s*/, '').trim()
  let detectedKey = ''
  let keySource = '' // 'filename' | 'index' | ''

  // 1) Detect key inside parentheses or brackets: "은혜 (G)", "충만 [A key]", "광야를 지나며 (E키)"
  const bracketMatch = cleanTitle.match(
    /[([【]\s*([A-G][#b♯♭]?m?)\s*(?:key|키|코드)?\s*[)\]】]/i
  )
  if (bracketMatch) {
    const k = normalizeDetectedKey(bracketMatch[1])
    if (k) {
      detectedKey = k
      keySource = 'filename'
      cleanTitle = cleanTitle.replace(bracketMatch[0], ' ').replace(/\s+/g, ' ').trim()
    }
  }

  // 2) Detect trailing key token: "주 은혜임을 - G", "은혜 G키", "광야를 지나며 E key"
  if (!detectedKey) {
    const trailingMatch = cleanTitle.match(
      /(?:^|[\s\-–|·])([A-G][#b♯♭]?m?)\s*(?:key|키|코드)\s*$/i
    ) || cleanTitle.match(/(?:[\-–|·]\s*|\s+)([A-G][#b♯♭]?m?)\s*$/)
    if (trailingMatch) {
      const k = normalizeDetectedKey(trailingMatch[1])
      if (k) {
        detectedKey = k
        keySource = 'filename'
        cleanTitle = cleanTitle.slice(0, trailingMatch.index).replace(/[\-–|·\s]+$/, '').trim()
      }
    }
  }

  // Clean residual noise words like "악보", "코드악보", "찬양악보"
  cleanTitle = cleanTitle
    .replace(/\b(?:악보|코드\s*악보|단선\s*악보|피아노\s*악보|sheet|score)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()

  if (!cleanTitle) {
    cleanTitle = withoutExt || '새 찬양 악보'
  }

  // 3) Auto-match original key from the 1,255-song Worship Songbook Index when filename had no key
  if (!detectedKey) {
    const normTitle = cleanTitle
      .toLowerCase()
      .replace(/\([^)]*\)/g, '')
      .replace(/[^a-z0-9가-힣]/g, '')
    const indexKey = INDEX_KEY_BY_NORM.get(normTitle)
    if (indexKey) {
      detectedKey = indexKey
      keySource = 'index'
    }
  }

  return {
    title: cleanTitle,
    key: detectedKey || 'G',
    keySource,
  }
}

export function compressSheetDataUrl(rawDataUrl, maxDim = 1600, quality = 0.85) {
  return new Promise((resolve) => {
    if (!rawDataUrl || !String(rawDataUrl).startsWith('data:image/')) {
      resolve(rawDataUrl || '')
      return
    }
    const img = new Image()
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width
        const h = img.naturalHeight || img.height
        if (!w || !h) {
          resolve(rawDataUrl)
          return
        }
        if (w <= maxDim && h <= maxDim && rawDataUrl.length < 280000) {
          resolve(rawDataUrl)
          return
        }
        const scale = Math.min(1, maxDim / Math.max(w, h))
        const cw = Math.max(1, Math.round(w * scale))
        const ch = Math.max(1, Math.round(h * scale))
        const canvas = document.createElement('canvas')
        canvas.width = cw
        canvas.height = ch
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(rawDataUrl)
          return
        }
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, cw, ch)
        ctx.drawImage(img, 0, 0, cw, ch)
        resolve(canvas.toDataURL('image/jpeg', quality))
      } catch {
        resolve(rawDataUrl)
      }
    }
    img.onerror = () => resolve(rawDataUrl)
    img.src = rawDataUrl
  })
}

export function readFileAsCompressedSheet(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type?.startsWith('image/')) {
      reject(new Error('이미지 파일(JPG, PNG, WEBP)만 지원합니다.'))
      return
    }
    const reader = new FileReader()
    reader.onload = async () => {
      try {
        const raw = typeof reader.result === 'string' ? reader.result : ''
        const compressed = await compressSheetDataUrl(raw)
        const parsed = parseSheetFilename(file.name)
        resolve({
          draftId: `draft-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: file.name,
          title: parsed.title,
          key: parsed.key,
          keySource: parsed.keySource,
          bpm: 76,
          artist: '',
          dataUrl: compressed,
        })
      } catch (err) {
        reject(err)
      }
    }
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'))
    reader.readAsDataURL(file)
  })
}

export function buildSongFromImageDraft(draft, idx = 0) {
  return createBlankSong({
    id: `song-up-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
    title: String(draft.title || '').trim() || '새 찬양 악보',
    key: draft.key || 'G',
    originalKey: draft.key || 'G',
    bpm: Number(draft.bpm) || 76,
    artist: String(draft.artist || '').trim(),
    sheetType: 'image',
    sheetImageUrl: draft.dataUrl,
    leaderNote: '',
  })
}

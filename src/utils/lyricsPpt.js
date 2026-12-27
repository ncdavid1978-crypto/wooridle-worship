import PptxGenJS from 'pptxgenjs'
import { buildApiUrl } from './supabaseClient'

const SECTION_HEADER_RE =
  /^\[?\s*(?:Intro|Verse(?:\s*\d+)?|Pre[\s-]*Chorus|Chorus(?:\s*\d+)?|Bridge(?:\s*\d+)?|Interlude|Tag|Outro|Ending|Coda|[1-5]\s*절|후렴|코러스|브릿지|브리지|전주|간주|후주)(?:\s*\([^)]*\))?\s*\]?:?$/i

export const PPT_THEMES = [
  {
    id: 'worship-dark',
    label: '예배 다크',
    desc: '방송실 LED·프로젝터 표준 (네이비 다크 + 화이트)',
    bg: '0B1220',
    bgCss: 'linear-gradient(155deg, #0b1220 0%, #111c33 100%)',
    text: 'FFFFFF',
    textCss: '#FFFFFF',
    accent: 'EAB308',
    accentCss: '#EAB308',
    muted: '94A3B8',
    mutedCss: '#94A3B8',
    cardBg: '152238',
    dark: true,
  },
  {
    id: 'pure-black',
    label: '블랙 스크린',
    desc: '순수 검정 배경 (자막·암전·OBS 최적화)',
    bg: '000000',
    bgCss: '#000000',
    text: 'FFFFFF',
    textCss: '#FFFFFF',
    accent: 'D4D4D8',
    accentCss: '#D4D4D8',
    muted: 'A1A1AA',
    mutedCss: '#A1A1AA',
    cardBg: '141414',
    dark: true,
  },
  {
    id: 'deep-blue',
    label: '딥 워십 블루',
    desc: '깊은 블루 배경 + 스카이 포인트',
    bg: '0F254A',
    bgCss: 'linear-gradient(155deg, #0c1f3f 0%, #16376b 100%)',
    text: 'FFFFFF',
    textCss: '#FFFFFF',
    accent: '38BDF8',
    accentCss: '#38BDF8',
    muted: 'BAE6FD',
    mutedCss: '#BAE6FD',
    cardBg: '173565',
    dark: true,
  },
  {
    id: 'warm-ivory',
    label: '웜 아이보리',
    desc: '밝은 예배당·소그룹용 따뜻한 종이 톤',
    bg: 'FAF8F3',
    bgCss: 'linear-gradient(160deg, #faf8f3 0%, #f1ede2 100%)',
    text: '1C1917',
    textCss: '#1C1917',
    accent: '0F766E',
    accentCss: '#0F766E',
    muted: '78716C',
    mutedCss: '#78716C',
    cardBg: 'EFEAE0',
    dark: false,
  },
]

export function getPptTheme(themeId) {
  return PPT_THEMES.find((t) => t.id === themeId) || PPT_THEMES[0]
}

export function isSectionHeaderLine(line = '') {
  const trimmed = String(line || '').trim()
  if (!trimmed) return false
  return SECTION_HEADER_RE.test(trimmed)
}

export function cleanSectionHeaderText(line = '') {
  return String(line || '')
    .trim()
    .replace(/^\[/, '')
    .replace(/\]$/, '')
    .replace(/:$/, '')
    .trim()
}

function normalizeMeasureLyricText(raw = '') {
  const s = String(raw || '').trim()
  if (!s) return ''
  // Built-in vector catalog sheets space Korean syllables ("나 같 은") for note alignment.
  // Collapse internal spaces when every token is a single Hangul syllable.
  const tokens = s.split(/\s+/)
  if (tokens.length >= 2 && tokens.every((t) => /^[가-힣]$/.test(t))) {
    return tokens.join('')
  }
  return s.replace(/\s{2,}/g, ' ')
}

export function extractBuiltInLyricsFromSong(song) {
  if (!song) return ''

  // 1. Saved user-edited or previously extracted lyrics take top priority
  if (typeof song.lyricsText === 'string' && song.lyricsText.trim()) {
    return song.lyricsText.replace(/\r\n/g, '\n').trim()
  }

  // 2. ChordChart text (strip [Chord] brackets cleanly)
  if (typeof song.chordChartText === 'string' && song.chordChartText.trim()) {
    const cleaned = song.chordChartText
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((rawLine) => {
        const trimmed = rawLine.trim()
        if (!trimmed) return ''
        if (isSectionHeaderLine(trimmed)) {
          return `[${cleanSectionHeaderText(trimmed)}]`
        }
        return trimmed
          .replace(/\[[^\]]+\]/g, '')
          .replace(/\s{2,}/g, ' ')
          .trim()
      })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
    if (cleaned) return cleaned
  }

  // 3. Vector 5-line sheet sections
  if (Array.isArray(song.sections) && song.sections.length > 0) {
    const blocks = []
    let currentLabel = ''
    let currentLines = []

    const flush = () => {
      if (currentLines.length === 0) return
      if (currentLabel) {
        blocks.push(`[${currentLabel}]\n${currentLines.join('\n')}`)
      } else {
        blocks.push(currentLines.join('\n'))
      }
      currentLines = []
    }

    for (const sec of song.sections) {
      const rawLabel = String(sec?.label || '').trim()
      const baseLabel = rawLabel.replace(/\s*\(cont\.?\)$/i, '').trim()
      const isCont = /\(cont\.?\)$/i.test(rawLabel) || (baseLabel && baseLabel === currentLabel)

      const measureTexts = (sec?.measures || [])
        .map((m) => normalizeMeasureLyricText(m?.lyrics || ''))
        .filter(Boolean)

      if (measureTexts.length === 0) continue

      if (!isCont && baseLabel && baseLabel !== currentLabel) {
        flush()
        currentLabel = baseLabel
      } else if (!currentLabel && baseLabel) {
        currentLabel = baseLabel
      }

      // Join measures in the staff system into 1~2 crisp broadcast lines
      if (measureTexts.length >= 4) {
        const mid = Math.ceil(measureTexts.length / 2)
        const firstHalf = measureTexts.slice(0, mid).join(' ').replace(/\s{2,}/g, ' ').trim()
        const secondHalf = measureTexts.slice(mid).join(' ').replace(/\s{2,}/g, ' ').trim()
        if (firstHalf) currentLines.push(firstHalf)
        if (secondHalf) currentLines.push(secondHalf)
      } else {
        const line = measureTexts.join(' ').replace(/\s{2,}/g, ' ').trim()
        if (line) currentLines.push(line)
      }
    }
    flush()
    return blocks.join('\n\n').trim()
  }

  return ''
}

export function buildLyricsSearchUrl(title = '', artist = '') {
  const cleanTitle = String(title || '').trim()
  const cleanArtist = String(artist || '')
    .replace(/찬양팀 악보|웹 악보 이미지|팀 보관함 악보|내 보관함 악보/g, '')
    .trim()
  const query = [cleanTitle, cleanArtist, '찬양 가사'].filter(Boolean).join(' ')
  return `https://search.naver.com/search.naver?query=${encodeURIComponent(query || '찬양 가사')}`
}

function splitLongLyricLine(line = '', maxChars = 22) {
  const s = String(line || '').replace(/\s{2,}/g, ' ').trim()
  if (!s || s.length <= maxChars + 4) return s ? [s] : []
  const words = s.split(' ')
  if (words.length <= 1) {
    const mid = Math.ceil(s.length / 2)
    return [s.slice(0, mid), s.slice(mid)]
  }
  const result = []
  let cur = ''
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w
    if (candidate.length > maxChars && cur.length >= Math.floor(maxChars * 0.45)) {
      result.push(cur)
      cur = w
    } else {
      cur = candidate
    }
  }
  if (cur) result.push(cur)
  return result
}

export function autoFormatLyricsForPpt(rawText = '', { maxCharsPerLine = 22, linesPerStanza = 2 } = {}) {
  const normalized = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .trim()
  if (!normalized) return ''

  const chordOnlyRe = /^[A-G][#b♯♭]?(?:maj|min|dim|aug|sus|add|m|M)?[0-9]*(?:[#b♯♭]?[0-9]+)*(?:\/[A-G][#b♯♭]?)?$/
  const rawLines = normalized.split('\n')
  const groups = []
  let curSection = ''
  let curLines = []

  const flushGroup = () => {
    if (curLines.length === 0) return
    const chunks = []
    for (let i = 0; i < curLines.length; i += linesPerStanza) {
      chunks.push(curLines.slice(i, i + linesPerStanza).join('\n'))
    }
    const body = chunks.join('\n\n')
    groups.push(curSection ? `[${curSection}]\n${body}` : body)
    curSection = ''
    curLines = []
  }

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim()
    if (!trimmed) {
      flushGroup()
      continue
    }
    if (isSectionHeaderLine(trimmed)) {
      flushGroup()
      curSection = cleanSectionHeaderText(trimmed)
      continue
    }
    // Strip inline [Chord] brackets and pure chord-only rows
    const withoutChords = trimmed.replace(/\[[^\]]+\]/g, '').replace(/\s{2,}/g, ' ').trim()
    if (!withoutChords) continue
    const tokens = withoutChords.split(/\s+/)
    if (tokens.every((t) => chordOnlyRe.test(t) || t === '|' || t === '/')) continue

    const splitLines = splitLongLyricLine(withoutChords, maxCharsPerLine)
    curLines.push(...splitLines)
  }
  flushGroup()

  return groups.join('\n\n').replace(/\n{3,}/g, '\n\n').trim()
}

function compressImageForLyricsOcr(src, maxDim = 1600, quality = 0.84) {
  return new Promise((resolve) => {
    if (!src) {
      resolve('')
      return
    }
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width
        const h = img.naturalHeight || img.height
        if (!w || !h) {
          resolve(src.startsWith('data:') ? src : '')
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
          resolve(src.startsWith('data:') ? src : '')
          return
        }
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, cw, ch)
        // Preserve original anti-aliased strokes (high contrast filters clip thin Hangul lines)
        ctx.drawImage(img, 0, 0, cw, ch)
        resolve(canvas.toDataURL('image/jpeg', quality))
      } catch {
        resolve(src.startsWith('data:') ? src : '')
      }
    }
    img.onerror = () => resolve(src.startsWith('data:') ? src : '')
    img.src = src
  })
}

export async function extractLyricsFromImageApi(song) {
  const sourceUrl = song?.originalImageUrl || song?.imageUrl || ''
  if (!sourceUrl) {
    throw new Error('가사를 추출할 악보 이미지가 없습니다.')
  }

  const preparedDataUrl = await compressImageForLyricsOcr(sourceUrl, 1600, 0.84)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 36000)

  let res
  try {
    res = await fetch(buildApiUrl('/api/extract-lyrics'), {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageDataUrl: preparedDataUrl,
        imageUrl: preparedDataUrl ? '' : sourceUrl,
        fallbackImageUrl: preparedDataUrl ? '' : song?.fallbackImageUrl || '',
        titleHint: song?.title || '',
      }),
    })
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('가사 추출 응답이 지연되었습니다. 다시 시도하거나 [가사 검색]으로 붙여넣어 주세요.')
    }
    throw new Error('서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요.')
  } finally {
    clearTimeout(timeout)
  }

  const ct = (res.headers.get('content-type') || '').toLowerCase()
  if (!ct.includes('application/json')) {
    if (window.location.hostname.endsWith('github.io') || res.status === 404 || res.status === 405) {
      throw new Error(
        '이미지 자동 가사 추출은 공식 주소(https://worshipbook.app)에서 지원됩니다. [가사 검색] 후 붙여넣기로도 바로 PPT를 만들 수 있습니다.'
      )
    }
    throw new Error(`가사 추출 서버 오류 (${res.status})`)
  }

  const data = await res.json()
  if (!res.ok) {
    const err = new Error(data.error || '악보 이미지에서 가사를 추출하지 못했습니다.')
    err.needsApiKey = Boolean(data.needsApiKey)
    throw err
  }
  return data
}

/**
 * Search public lyrics databases (LRCLIB / lyrics.ovh) automatically by song title & artist
 * BEFORE falling back to slower image OCR.
 */
export async function autoFindLyricsApi(song) {
  const title = String(song?.title || '').trim()
  if (!title) return { found: false, lyrics: '', source: 'none' }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 9000)
  try {
    const res = await fetch(buildApiUrl('/api/find-lyrics'), {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        artist: String(song?.artist || '').trim(),
      }),
    })
    if (!res.ok) return { found: false, lyrics: '', source: 'none' }
    const ct = (res.headers.get('content-type') || '').toLowerCase()
    if (!ct.includes('application/json')) return { found: false, lyrics: '', source: 'none' }
    const data = await res.json().catch(() => ({}))
    return {
      found: Boolean(data?.found && data?.lyrics),
      lyrics: String(data?.lyrics || '').trim(),
      title: String(data?.title || ''),
      artist: String(data?.artist || ''),
      source: String(data?.source || 'none'),
    }
  } catch {
    return { found: false, lyrics: '', source: 'none' }
  } finally {
    clearTimeout(timeout)
  }
}

export function formatContiLyricsText(
  conti,
  lyricsMap = {},
  { includeContiHeader = true, includeSongTitle = true, includeSectionHeaders = false } = {}
) {
  if (!conti) return ''
  const parts = []

  if (includeContiHeader) {
    const headerLines = [conti.title || '예배 찬양 가사']
    const meta = [conti.date, conti.leader].filter(Boolean).join(' · ')
    if (meta) headerLines.push(meta)
    parts.push(headerLines.join('\n'))
  }

  const songs = conti.songs || []
  songs.forEach((song, idx) => {
    const raw = String(lyricsMap[song.id] ?? extractBuiltInLyricsFromSong(song) ?? '')
      .replace(/\r\n/g, '\n')
      .trim()

    const filteredLines = raw
      .split('\n')
      .filter((line) => {
        if (!includeSectionHeaders && isSectionHeaderLine(line)) return false
        return true
      })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()

    const songChunks = []
    if (includeSongTitle) {
      songChunks.push(`${idx + 1}. ${song.title}${song.key ? ` (${song.key})` : ''}`)
    }
    songChunks.push(filteredLines || '(가사 미입력)')
    parts.push(songChunks.join('\n'))
  })

  return parts.join('\n\n====================\n\n').trim()
}

export function splitLyricsIntoSlides(rawLyrics = '', { linesPerSlide = 2 } = {}) {
  const normalized = String(rawLyrics || '')
    .replace(/\r\n/g, '\n')
    .trim()
  if (!normalized) return []

  const rawLines = normalized.split('\n')
  const stanzas = []
  let activeSection = ''
  let buffer = []

  const flushBuffer = () => {
    if (buffer.length === 0) return
    stanzas.push({ section: activeSection, lines: [...buffer] })
    buffer = []
  }

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim()
    if (!trimmed) {
      flushBuffer()
      continue
    }
    if (isSectionHeaderLine(trimmed)) {
      flushBuffer()
      activeSection = cleanSectionHeaderText(trimmed)
      continue
    }
    buffer.push(trimmed)
  }
  flushBuffer()

  const slides = []
  const maxLines = linesPerSlide === 'blank' ? 99 : Math.max(1, Number(linesPerSlide) || 2)

  for (const stanza of stanzas) {
    if (linesPerSlide === 'blank' || stanza.lines.length <= maxLines) {
      slides.push({
        section: stanza.section,
        lines: stanza.lines,
      })
      continue
    }
    for (let i = 0; i < stanza.lines.length; i += maxLines) {
      slides.push({
        section: stanza.section,
        lines: stanza.lines.slice(i, i + maxLines),
      })
    }
  }

  return slides
}

export function buildPresentationDeckModel(conti, lyricsMap = {}, options = {}) {
  const {
    includeCoverSlide = true,
    includeSongTitleSlide = true,
    blankBetweenSongs = true,
    linesPerSlide = 2,
    includeSectionBadge = false,
  } = options

  const slides = []
  const songs = conti?.songs || []

  if (includeCoverSlide) {
    slides.push({
      type: 'cover',
      title: conti?.title || '예배 찬양 콘티',
      date: conti?.date || '',
      leader: conti?.leader || '',
      themeText: conti?.theme || '',
      songTitles: songs.map((s, idx) => `${String(idx + 1).padStart(2, '0')}. ${s.title}`),
    })
  }

  songs.forEach((song, songIdx) => {
    const rawLyrics = String(lyricsMap[song.id] ?? extractBuiltInLyricsFromSong(song) ?? '').trim()
    const lyricSlides = splitLyricsIntoSlides(rawLyrics, { linesPerSlide })

    if (includeSongTitleSlide) {
      slides.push({
        type: 'song-title',
        songIndex: songIdx + 1,
        totalSongs: songs.length,
        title: song.title || `찬양 ${songIdx + 1}`,
        subtitle: song.subtitle || song.artist || '',
        songKey: song.key || '',
      })
    }

    lyricSlides.forEach((chunk, cIdx) => {
      slides.push({
        type: 'lyric',
        songIndex: songIdx + 1,
        songTitle: song.title || '',
        section: includeSectionBadge ? chunk.section : '',
        lines: chunk.lines,
        slideInSong: cIdx + 1,
        totalInSong: lyricSlides.length,
      })
    })

    if (blankBetweenSongs && (lyricSlides.length > 0 || includeSongTitleSlide)) {
      slides.push({
        type: 'blank',
        afterSongTitle: song.title || '',
      })
    }
  })

  return slides
}

function sanitizeFileName(raw = '') {
  return String(raw || 'wooridle-worship')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, '_')
    .trim()
    .slice(0, 64)
}

export function downloadLyricsTextFile(conti, text) {
  const datePrefix = conti?.date ? `${conti.date}_` : ''
  const fileName = `${sanitizeFileName(`${datePrefix}${conti?.title || '예배콘티'}_가사`)}.txt`
  // UTF-8 BOM ensures Korean opens cleanly in Windows Notepad and Mac TextEdit
  const blob = new Blob([`\uFEFF${text}`], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
  return fileName
}

export async function generateLyricsPptxFile(conti, lyricsMap = {}, options = {}) {
  const {
    themeId = 'worship-dark',
    aspectRatio = '16:9',
    fontSize = 40,
    textPosition = 'center', // 'center' | 'bottom' | 'top' | 'custom'
    textXPercent,
    textYPercent,
    boxWidthPercent = 86,
    lineHeight = 1.4,
    textAlign = 'center', // 'left' | 'center' | 'right'
    showLowerThirdBg,
    showFooterMeta = true,
  } = options

  const resolvedX =
    typeof textXPercent === 'number' ? Math.max(10, Math.min(90, textXPercent)) : 50
  const resolvedY =
    typeof textYPercent === 'number'
      ? Math.max(12, Math.min(88, textYPercent))
      : textPosition === 'bottom'
        ? 82
        : textPosition === 'top'
          ? 20
          : 50
  const resolvedW = Math.max(25, Math.min(98, Number(boxWidthPercent) || 86))
  const resolvedLineHeight = Math.max(1.0, Math.min(2.2, Number(lineHeight) || 1.4))
  const resolvedAlign = ['left', 'center', 'right'].includes(textAlign) ? textAlign : 'center'
  const resolvedShowBar =
    typeof showLowerThirdBg === 'boolean' ? showLowerThirdBg : textPosition === 'bottom'

  const deck = buildPresentationDeckModel(conti, lyricsMap, options)
  if (deck.length === 0) {
    throw new Error('PPT로 만들 가사 슬라이드가 없습니다. 가사를 입력하거나 추출해 주세요.')
  }

  const PptxCtor = PptxGenJS?.default || PptxGenJS
  const pptx = new PptxCtor()
  const isWide = aspectRatio !== '4:3'
  pptx.layout = isWide ? 'LAYOUT_WIDE' : 'LAYOUT_4x3'
  pptx.author = conti?.leader || 'Worship-Book (워십북)'
  pptx.subject = '예배 찬양 가사 PPT'
  pptx.title = conti?.title || 'Worship-Book Lyrics'

  const W = isWide ? 13.333 : 10
  const H = 7.5
  const theme = getPptTheme(themeId)
  const fontFace = 'Malgun Gothic'
  const textShadow = theme.dark
    ? { type: 'outer', color: '000000', blur: 6, offset: 2, angle: 45, opacity: 0.65 }
    : undefined

  for (const item of deck) {
    const slide = pptx.addSlide()
    slide.background = { color: theme.bg }

    if (item.type === 'blank') {
      continue
    }

    if (item.type === 'cover') {
      // Subtle top accent bar
      slide.addShape(pptx.ShapeType.rect, {
        x: W * 0.1,
        y: 1.05,
        w: 1.1,
        h: 0.08,
        fill: { color: theme.accent },
        line: { type: 'none' },
      })

      slide.addText(item.title, {
        x: W * 0.1,
        y: 1.35,
        w: W * 0.8,
        h: 1.15,
        fontFace,
        fontSize: 40,
        bold: true,
        color: theme.text,
        align: 'left',
        valign: 'middle',
        shadow: textShadow,
      })

      const metaLine = [item.date, item.leader].filter(Boolean).join('  ·  ')
      if (metaLine) {
        slide.addText(metaLine, {
          x: W * 0.1,
          y: 2.55,
          w: W * 0.8,
          h: 0.5,
          fontFace,
          fontSize: 18,
          color: theme.muted,
          align: 'left',
        })
      }

      if (item.songTitles?.length > 0) {
        const listText = item.songTitles.slice(0, 8).join('\n')
        slide.addText(listText, {
          x: W * 0.1,
          y: 3.35,
          w: W * 0.8,
          h: 3.4,
          fontFace,
          fontSize: 20,
          color: theme.text,
          align: 'left',
          valign: 'top',
          lineSpacingMultiple: 1.45,
        })
      }
      continue
    }

    if (item.type === 'song-title') {
      slide.addText(`WORSHIP  ${String(item.songIndex).padStart(2, '0')} / ${String(item.totalSongs).padStart(2, '0')}`, {
        x: W * 0.1,
        y: 2.15,
        w: W * 0.8,
        h: 0.45,
        fontFace,
        fontSize: 16,
        bold: true,
        color: theme.accent,
        align: 'center',
        charSpacing: 3,
      })

      slide.addText(item.title, {
        x: W * 0.08,
        y: 2.75,
        w: W * 0.84,
        h: 1.5,
        fontFace,
        fontSize: 46,
        bold: true,
        color: theme.text,
        align: 'center',
        valign: 'middle',
        shadow: textShadow,
      })

      slide.addShape(pptx.ShapeType.rect, {
        x: W * 0.5 - 0.65,
        y: 4.45,
        w: 1.3,
        h: 0.06,
        fill: { color: theme.accent },
        line: { type: 'none' },
      })

      const subParts = [item.subtitle, item.songKey ? `Key ${item.songKey}` : ''].filter(Boolean)
      if (subParts.length > 0) {
        slide.addText(subParts.join('  ·  '), {
          x: W * 0.1,
          y: 4.75,
          w: W * 0.8,
          h: 0.5,
          fontFace,
          fontSize: 18,
          color: theme.muted,
          align: 'center',
        })
      }
      continue
    }

    if (item.type === 'lyric') {
      const lyricText = (item.lines || []).join('\n')
      const lineCount = Math.max(1, item.lines?.length || 1)
      const adjustedFontSize =
        lineCount >= 4
          ? Math.max(18, fontSize - 6)
          : lineCount === 3
            ? Math.max(18, fontSize - 3)
            : Math.max(16, Math.min(84, fontSize))

      if (item.section) {
        slide.addText(item.section, {
          x: W * 0.06,
          y: 0.4,
          w: W * 0.4,
          h: 0.4,
          fontFace,
          fontSize: 14,
          bold: true,
          color: theme.accent,
          align: 'left',
        })
      }

      // Compute exact box bounds centered at (resolvedX%, resolvedY%)
      const boxW = (W * resolvedW) / 100
      const estTextH = (adjustedFontSize / 72) * resolvedLineHeight * lineCount + 0.55
      const boxH = Math.min(H * 0.84, Math.max(1.3, estTextH))
      const rawLeft = (W * resolvedX) / 100 - boxW / 2
      const boxX = Math.max(0.15, Math.min(W - boxW - 0.15, rawLeft))
      const rawTop = (H * resolvedY) / 100 - boxH / 2
      const boxY = Math.max(0.15, Math.min(H - boxH - 0.15, rawTop))

      if (resolvedShowBar) {
        const barH = Math.min(H, boxH + 0.35)
        const barY = Math.max(0, Math.min(H - barH, boxY - 0.175))
        slide.addShape(pptx.ShapeType.rect, {
          x: 0,
          y: barY,
          w: W,
          h: barH,
          fill: { color: theme.dark ? '000000' : theme.cardBg, transparency: theme.dark ? 28 : 15 },
          line: { type: 'none' },
        })
      }

      slide.addText(lyricText, {
        x: boxX,
        y: boxY,
        w: boxW,
        h: boxH,
        fontFace,
        fontSize: adjustedFontSize,
        bold: true,
        color: theme.text,
        align: resolvedAlign,
        valign: 'middle',
        lineSpacingMultiple: resolvedLineHeight,
        shadow: textShadow,
      })

      if (showFooterMeta) {
        slide.addText(`${item.songTitle}`, {
          x: W * 0.05,
          y: H - 0.52,
          w: W * 0.6,
          h: 0.35,
          fontFace,
          fontSize: 12,
          color: theme.muted,
          align: 'left',
        })
        slide.addText(`${item.slideInSong} / ${item.totalInSong}`, {
          x: W * 0.72,
          y: H - 0.52,
          w: W * 0.23,
          h: 0.35,
          fontFace,
          fontSize: 12,
          color: theme.muted,
          align: 'right',
        })
      }
    }
  }

  const datePrefix = conti?.date ? `${conti.date}_` : ''
  const fileName = `${sanitizeFileName(`${datePrefix}${conti?.title || '예배콘티'}_가사`)}.pptx`
  await pptx.writeFile({ fileName })
  return { fileName, slideCount: deck.length }
}

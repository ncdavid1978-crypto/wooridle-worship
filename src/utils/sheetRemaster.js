// ============================================================================
// A4 Sheet Music Remaster Engine (Pure Browser Canvas — Zero External API)
// Cleans blurry/yellowed/scanned web sheets into crisp print-ready A4 notation
// ============================================================================

const REMASTER_CACHE = new Map()
const MAX_CACHE_SIZE = 20

export const REMASTER_PRESETS = [
  { id: 'original', label: '원본', desc: '가져온 원본 이미지 그대로 표시' },
  { id: 'clean', label: '깔끔 보정', desc: '배경 순백화 · 여백 자동 정리 · 선명도 강화' },
  { id: 'ink', label: '흑백 잉크', desc: '순백 A4 용지 + 선명한 검정 악보로 다시 정리' },
  { id: 'bold', label: '진하게', desc: '흐린 오선·가사를 두껍고 선명하게 복원 (인쇄/무대용)' },
]

export function getFallbackCssFilter(remaster) {
  const mode = remaster?.mode || 'original'
  const s = Number(remaster?.strength || 0)
  if (mode === 'original') return 'none'
  if (mode === 'clean') {
    const contrast = (1.28 + s * 0.008).toFixed(2)
    const bright = (1.07 + s * 0.002).toFixed(2)
    return `contrast(${contrast}) brightness(${bright})`
  }
  if (mode === 'ink') {
    const contrast = (1.68 + s * 0.012).toFixed(2)
    const bright = (1.1 + s * 0.002).toFixed(2)
    return `grayscale(1) contrast(${contrast}) brightness(${bright})`
  }
  if (mode === 'bold') {
    const contrast = (2.05 + s * 0.015).toFixed(2)
    const bright = (1.04 + s * 0.002).toFixed(2)
    return `grayscale(1) contrast(${contrast}) brightness(${bright})`
  }
  return 'none'
}

function cacheKeyOf(src, remaster) {
  return `${src}::${remaster?.mode || 'original'}::${remaster?.autoCrop !== false ? '1' : '0'}::${Number(remaster?.strength || 0)}`
}

function putCache(key, value) {
  if (REMASTER_CACHE.size >= MAX_CACHE_SIZE) {
    const oldest = REMASTER_CACHE.keys().next().value
    REMASTER_CACHE.delete(oldest)
  }
  REMASTER_CACHE.set(key, value)
}

function estimateBackgroundLuminance(data, w, h) {
  const hist = new Uint32Array(256)
  const stepX = Math.max(1, Math.floor(w / 140))
  const stepY = Math.max(1, Math.floor(h / 180))
  let total = 0

  for (let y = 0; y < h; y += stepY) {
    const rowOff = y * w * 4
    for (let x = 0; x < w; x += stepX) {
      const i = rowOff + x * 4
      const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8
      hist[lum]++
      total++
    }
  }

  // 86th percentile represents paper background reliably even on dense scores
  const target = Math.floor(total * 0.86)
  let acc = 0
  for (let v = 0; v < 256; v++) {
    acc += hist[v]
    if (acc >= target) return Math.max(170, Math.min(252, v))
  }
  return 240
}

function findContentBounds(data, w, h, bgLum) {
  const threshold = bgLum - 28
  // Ignore outer 2% edge to avoid scanner dark border lines trapping crop
  const insetX = Math.floor(w * 0.02)
  const insetY = Math.floor(h * 0.02)
  const minXLimit = insetX
  const maxXLimit = w - 1 - insetX
  const minYLimit = insetY
  const maxYLimit = h - 1 - insetY

  let top = maxYLimit
  let bottom = minYLimit
  let left = maxXLimit
  let right = minXLimit

  const rowInkCounts = new Uint16Array(h)
  const colInkCounts = new Uint16Array(w)

  const step = Math.max(1, Math.floor(Math.min(w, h) / 600))
  for (let y = minYLimit; y <= maxYLimit; y += step) {
    const rowOff = y * w * 4
    for (let x = minXLimit; x <= maxXLimit; x += step) {
      const i = rowOff + x * 4
      const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8
      if (lum < threshold) {
        rowInkCounts[y]++
        colInkCounts[x]++
      }
    }
  }

  // Require at least 2 dark pixels on a row/col to ignore stray dust specks
  for (let y = minYLimit; y <= maxYLimit; y += step) {
    if (rowInkCounts[y] >= 2) {
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  for (let x = minXLimit; x <= maxXLimit; x += step) {
    if (colInkCounts[x] >= 2) {
      if (x < left) left = x
      if (x > right) right = x
    }
  }

  const cropW = right - left + 1
  const cropH = bottom - top + 1
  if (cropW < w * 0.35 || cropH < h * 0.35) {
    return { x: 0, y: 0, w, h }
  }

  const padX = Math.round(cropW * 0.028)
  const padY = Math.round(cropH * 0.024)
  const fx = Math.max(0, left - padX)
  const fy = Math.max(0, top - padY)
  const fw = Math.min(w - fx, cropW + padX * 2)
  const fh = Math.min(h - fy, cropH + padY * 2)
  return { x: fx, y: fy, w: fw, h: fh }
}

function applyUnsharpLuminance(lumBuf, w, h, amount = 0.35) {
  const out = new Uint8ClampedArray(lumBuf.length)
  for (let y = 0; y < h; y++) {
    const yUp = Math.max(0, y - 1) * w
    const yMid = y * w
    const yDn = Math.min(h - 1, y + 1) * w
    for (let x = 0; x < w; x++) {
      const xL = Math.max(0, x - 1)
      const xR = Math.min(w - 1, x + 1)
      const c = lumBuf[yMid + x]
      const avg =
        (lumBuf[yUp + x] + lumBuf[yDn + x] + lumBuf[yMid + xL] + lumBuf[yMid + xR] + c * 2) / 6
      out[yMid + x] = c + (c - avg) * amount
    }
  }
  return out
}

function applyInkThicken(lumBuf, w, h, blend = 0.28) {
  const out = new Uint8ClampedArray(lumBuf.length)
  for (let y = 0; y < h; y++) {
    const yUp = Math.max(0, y - 1) * w
    const yMid = y * w
    const yDn = Math.min(h - 1, y + 1) * w
    for (let x = 0; x < w; x++) {
      const xL = Math.max(0, x - 1)
      const xR = Math.min(w - 1, x + 1)
      const c = lumBuf[yMid + x]
      const minN = Math.min(c, lumBuf[yUp + x], lumBuf[yDn + x], lumBuf[yMid + xL], lumBuf[yMid + xR])
      out[yMid + x] = c * (1 - blend) + minN * blend
    }
  }
  return out
}

export function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = (err) => reject(err)
    img.src = src
  })
}

export async function remasterSheetImageUrl(src, remaster = { mode: 'clean', autoCrop: true, strength: 0 }) {
  const mode = remaster?.mode || 'original'
  if (!src || mode === 'original') {
    return { dataUrl: src, usedCssFallback: false, fallbackFilter: 'none' }
  }

  const key = cacheKeyOf(src, remaster)
  if (REMASTER_CACHE.has(key)) {
    return REMASTER_CACHE.get(key)
  }

  let img
  try {
    img = await loadImageElement(src)
  } catch {
    return {
      dataUrl: src,
      usedCssFallback: true,
      fallbackFilter: getFallbackCssFilter(remaster),
    }
  }

  const naturalW = img.naturalWidth || img.width
  const naturalH = img.naturalHeight || img.height
  if (!naturalW || !naturalH) {
    return { dataUrl: src, usedCssFallback: false, fallbackFilter: 'none' }
  }

  const maxDim = 1750
  const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH))
  const w = Math.max(1, Math.round(naturalW * scale))
  const h = Math.max(1, Math.round(naturalH * scale))

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) {
    return { dataUrl: src, usedCssFallback: true, fallbackFilter: getFallbackCssFilter(remaster) }
  }

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)

  let imgData
  try {
    imgData = ctx.getImageData(0, 0, w, h)
  } catch {
    // Cross-origin image without CORS headers -> smooth CSS filter fallback
    const fallbackRes = {
      dataUrl: src,
      usedCssFallback: true,
      fallbackFilter: getFallbackCssFilter(remaster),
    }
    putCache(key, fallbackRes)
    return fallbackRes
  }

  const data = imgData.data
  const bgLum = estimateBackgroundLuminance(data, w, h)
  const strength = Number(remaster?.strength || 0)

  const bounds =
    remaster?.autoCrop !== false
      ? findContentBounds(data, w, h, bgLum)
      : { x: 0, y: 0, w, h }

  const cw = bounds.w
  const ch = bounds.h
  const outCanvas = document.createElement('canvas')
  outCanvas.width = cw
  outCanvas.height = ch
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true })
  outCtx.drawImage(canvas, bounds.x, bounds.y, cw, ch, 0, 0, cw, ch)

  const outData = outCtx.getImageData(0, 0, cw, ch)
  const px = outData.data
  const pixelCount = cw * ch

  if (mode === 'clean') {
    const whiteCut = Math.min(246, Math.max(175, bgLum - 16 - strength * 0.55))
    const gamma = Math.max(0.85, Math.min(2.1, 1.24 + strength * 0.012))
    const lumArr = new Uint8ClampedArray(pixelCount)

    for (let p = 0; p < pixelCount; p++) {
      const i = p * 4
      lumArr[p] = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8
    }
    const sharpLum = applyUnsharpLuminance(lumArr, cw, ch, 0.32)

    for (let p = 0; p < pixelCount; p++) {
      const i = p * 4
      const r = px[i]
      const g = px[i + 1]
      const b = px[i + 2]
      const maxC = Math.max(r, g, b)
      const minC = Math.min(r, g, b)
      const sat = maxC - minC
      const lum = sharpLum[p]

      if (lum >= whiteCut && sat < 30) {
        px[i] = 255
        px[i + 1] = 255
        px[i + 2] = 255
      } else {
        const norm = Math.max(0, Math.min(1, lum / whiteCut))
        const targetLum = Math.pow(norm, gamma) * 255
        const ratio = lum > 2 ? targetLum / lum : 0
        if (sat < 22) {
          const v = Math.max(14, Math.min(255, Math.round(targetLum)))
          px[i] = v
          px[i + 1] = v
          px[i + 2] = v
        } else {
          px[i] = Math.max(0, Math.min(255, Math.round(r * ratio)))
          px[i + 1] = Math.max(0, Math.min(255, Math.round(g * ratio)))
          px[i + 2] = Math.max(0, Math.min(255, Math.round(b * ratio)))
        }
      }
      px[i + 3] = 255
    }
  } else {
    // 'ink' or 'bold': Studio high-contrast crisp black-and-white engraving look
    let lumArr = new Uint8ClampedArray(pixelCount)
    for (let p = 0; p < pixelCount; p++) {
      const i = p * 4
      lumArr[p] = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8
    }

    lumArr = applyUnsharpLuminance(lumArr, cw, ch, mode === 'bold' ? 0.45 : 0.38)
    if (mode === 'bold') {
      lumArr = applyInkThicken(lumArr, cw, ch, 0.34)
    }

    const whiteCut =
      mode === 'bold'
        ? Math.min(238, Math.max(165, bgLum - 22 - strength * 0.65))
        : Math.min(242, Math.max(168, bgLum - 20 - strength * 0.65))
    const blackCut =
      mode === 'bold'
        ? Math.min(whiteCut - 30, Math.max(70, 146 + strength * 0.9))
        : Math.min(whiteCut - 34, Math.max(55, 114 + strength * 0.85))
    const span = Math.max(1, whiteCut - blackCut)

    for (let p = 0; p < pixelCount; p++) {
      const i = p * 4
      const lum = lumArr[p]
      let outV
      if (lum >= whiteCut) {
        outV = 255
      } else if (lum <= blackCut) {
        outV = 16
      } else {
        // Smooth S-curve for anti-aliased crisp noteheads & Hangul lyrics
        const t = (lum - blackCut) / span
        const smooth = t * t * (3 - 2 * t)
        outV = Math.round(16 + smooth * 239)
      }
      px[i] = outV
      px[i + 1] = outV
      px[i + 2] = outV
      px[i + 3] = 255
    }
  }

  outCtx.putImageData(outData, 0, 0)
  const dataUrl = outCanvas.toDataURL('image/png')
  const result = { dataUrl, usedCssFallback: false, fallbackFilter: 'none' }
  putCache(key, result)
  return result
}

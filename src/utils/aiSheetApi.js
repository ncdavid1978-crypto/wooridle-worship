import { buildApiUrl } from './supabaseClient'

function compressImageSrcForAi(src, maxDim = 1024, quality = 0.78) {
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

export async function convertSheetImageToDigital({
  imageUrl = '',
  imageDataUrl = '',
  fallbackImageUrl = '',
  titleHint = '',
  keyHint = '',
}) {
  // Compress client-side to a crisp 1280px JPEG (~160KB) for fast upload & sharp chord/section OCR
  let preparedDataUrl = ''
  if (imageDataUrl) {
    preparedDataUrl = await compressImageSrcForAi(imageDataUrl, 1280, 0.82)
  } else if (imageUrl) {
    preparedDataUrl = await compressImageSrcForAi(imageUrl, 1280, 0.82)
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 55000)
  let res
  try {
    res = await fetch(buildApiUrl('/api/convert-sheet'), {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageUrl: preparedDataUrl ? '' : imageUrl,
        imageDataUrl: preparedDataUrl,
        fallbackImageUrl: preparedDataUrl ? '' : fallbackImageUrl,
        titleHint,
        keyHint,
      }),
    })
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('AI 악보 분석 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.')
    }
    throw new Error('AI 변환 서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요.')
  } finally {
    clearTimeout(timeout)
  }

  const ct = (res.headers.get('content-type') || '').toLowerCase()
  if (!ct.includes('application/json')) {
    if (res.status === 413) {
      throw new Error('악보 이미지 용량이 너무 큽니다. 더 작은 이미지로 다시 시도해 주세요.')
    }
    if (res.status === 504 || res.status === 502) {
      throw new Error('AI 악보 분석 시간이 초과되었습니다. 잠시 후 다시 눌러주세요.')
    }
    if (window.location.hostname.endsWith('github.io') || res.status === 404 || res.status === 405) {
      throw new Error(
        '현재 GitHub Pages 주소로 접속되어 있습니다. Vercel 배포 주소(https://wooridle-worship-ukjf.vercel.app)로 접속해 사용해 주세요.'
      )
    }
    const rawText = await res.text().catch(() => '')
    throw new Error(`AI 변환 서버 오류 (${res.status})${rawText ? `: ${rawText.slice(0, 100)}` : ''}`)
  }

  const data = await res.json()
  if (!res.ok) {
    const err = new Error(data.error || '디지털 악보 변환에 실패했습니다.')
    err.needsApiKey = Boolean(data.needsApiKey)
    throw err
  }
  return data.song
}

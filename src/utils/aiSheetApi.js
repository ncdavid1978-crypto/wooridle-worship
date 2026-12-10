import { buildApiUrl } from './supabaseClient'

function compressDataUrlForAi(dataUrl, maxDim = 1600, quality = 0.84) {
  return new Promise((resolve) => {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      resolve(dataUrl)
      return
    }
    const img = new Image()
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width
        const h = img.naturalHeight || img.height
        if (!w || !h) {
          resolve(dataUrl)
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
          resolve(dataUrl)
          return
        }
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, cw, ch)
        ctx.drawImage(img, 0, 0, cw, ch)
        resolve(canvas.toDataURL('image/jpeg', quality))
      } catch {
        resolve(dataUrl)
      }
    }
    img.onerror = () => resolve(dataUrl)
    img.src = dataUrl
  })
}

export async function convertSheetImageToDigital({
  imageUrl = '',
  imageDataUrl = '',
  fallbackImageUrl = '',
  titleHint = '',
  keyHint = '',
}) {
  const compressedDataUrl = imageDataUrl ? await compressDataUrlForAi(imageDataUrl) : ''

  const res = await fetch(buildApiUrl('/api/convert-sheet'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageUrl,
      imageDataUrl: compressedDataUrl,
      fallbackImageUrl,
      titleHint,
      keyHint,
    }),
  })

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
        '현재 GitHub Pages 주소로 접속되어 있습니다. Vercel 배포 주소(https://...vercel.app)로 접속해 사용해 주세요.'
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

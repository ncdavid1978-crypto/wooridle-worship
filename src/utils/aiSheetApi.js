import { buildApiUrl } from './supabaseClient'

export async function convertSheetImageToDigital({
  imageUrl = '',
  imageDataUrl = '',
  fallbackImageUrl = '',
  titleHint = '',
  keyHint = '',
}) {
  const res = await fetch(buildApiUrl('/api/convert-sheet'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageUrl,
      imageDataUrl,
      fallbackImageUrl,
      titleHint,
      keyHint,
    }),
  })

  const ct = (res.headers.get('content-type') || '').toLowerCase()
  if (!ct.includes('application/json')) {
    throw new Error('디지털 악보 변환 API는 Vercel 배포 주소에서 사용할 수 있습니다.')
  }

  const data = await res.json()
  if (!res.ok) {
    const err = new Error(data.error || '디지털 악보 변환에 실패했습니다.')
    err.needsApiKey = Boolean(data.needsApiKey)
    throw err
  }
  return data.song
}

export function parseSongFormTokens(arrangement = '') {
  const raw = String(arrangement || '').trim()
  if (!raw) return []
  return raw
    .split(/\s*(?:→|->|=>|·|\||,)\s*/)
    .map((t) => t.trim())
    .filter(Boolean)
}

export function formatSongFormTokens(tokens = []) {
  return tokens
    .map((t) => String(t || '').trim())
    .filter(Boolean)
    .join(' → ')
}

export function classifySongFormToken(token = '') {
  const t = String(token || '').trim().toLowerCase()
  if (/^(c|chorus|후렴)/i.test(t)) return 'amber'
  if (/^(b|bridge|브릿지|tag|태그)/i.test(t)) return 'teal'
  if (/전조|key|up|↑|강하게/.test(t)) return 'crimson'
  if (/^(intro|outro|inter|전주|간주|후주|약하게)/i.test(t)) return 'slate'
  if (/^(pre|프리)/i.test(t)) return 'stone'
  return 'neutral'
}

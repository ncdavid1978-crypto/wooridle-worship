// Acoustic Guitar Capo & Open-Chord Shape Calculator for Worship Guitarists

const CHROMATIC = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const ENHARMONIC = { 'C#': 'Db', 'D#': 'Eb', Gb: 'F#', 'G#': 'Ab', 'A#': 'Bb' }
// Easiest open chord shapes on acoustic guitar (ordered by worship guitarist preference)
const EASY_MAJOR_SHAPES = ['G', 'C', 'D', 'E', 'A']
const EASY_MINOR_SHAPES = ['Em', 'Am', 'Dm']

function parseRootAndMinor(rawKey = '') {
  const s = String(rawKey || '')
    .trim()
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
  if (!s) return null
  const isMinor = /m$/i.test(s)
  const rootRaw = s.replace(/m$/i, '')
  const root = ENHARMONIC[rootRaw] || rootRaw
  const semi = CHROMATIC.indexOf(root)
  if (semi < 0) return null
  return { root, isMinor, semi }
}

/**
 * Returns top recommended capo options for playing `songKey` with open guitar chord shapes.
 * Example: F -> [{ shape: 'D', capo: 3 }, { shape: 'C', capo: 5 }, { shape: 'E', capo: 1 }]
 */
export function getGuitarCapoSuggestions(songKey = '') {
  const parsed = parseRootAndMinor(songKey)
  if (!parsed) return []

  const shapes = parsed.isMinor ? EASY_MINOR_SHAPES : EASY_MAJOR_SHAPES
  const options = shapes.map((shapeLabel) => {
    const shapeRoot = shapeLabel.replace(/m$/i, '')
    const shapeSemi = CHROMATIC.indexOf(shapeRoot)
    const capo = (parsed.semi - shapeSemi + 12) % 12
    return {
      shape: shapeLabel,
      capo,
      label: capo === 0 ? `${shapeLabel}폼 (노카포)` : `${shapeLabel}폼 · Capo ${capo}`,
    }
  })

  // Prefer Capo 0..7 (playable upper limit on acoustic guitar)
  options.sort((a, b) => {
    const aHigh = a.capo > 7 ? 1 : 0
    const bHigh = b.capo > 7 ? 1 : 0
    if (aHigh !== bHigh) return aHigh - bHigh
    if (a.capo === 0 && b.capo !== 0) return -1
    if (b.capo === 0 && a.capo !== 0) return 1
    return a.capo - b.capo
  })

  return options.slice(0, 3)
}

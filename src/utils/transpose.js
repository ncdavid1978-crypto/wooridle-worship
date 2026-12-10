const SHARP_SCALE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT_SCALE = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

const NOTE_TO_SEMITONE = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
}

const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm'])

export const MUSICAL_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

export function getSemitoneDiff(fromKey, toKey) {
  const fromRoot = (fromKey || 'C').replace(/m$/, '')
  const toRoot = (toKey || 'C').replace(/m$/, '')
  const a = NOTE_TO_SEMITONE[fromRoot]
  const b = NOTE_TO_SEMITONE[toRoot]
  if (a === undefined || b === undefined) return 0
  return (b - a + 12) % 12
}

function transposeRoot(root, semitones, useFlat) {
  const base = NOTE_TO_SEMITONE[root]
  if (base === undefined) return root
  const idx = (base + semitones + 120) % 12
  return useFlat ? FLAT_SCALE[idx] : SHARP_SCALE[idx]
}

export function transposeChord(chord, fromKey, toKey) {
  if (!chord || !fromKey || !toKey || fromKey === toKey) return chord
  const semitones = getSemitoneDiff(fromKey, toKey)
  if (semitones === 0) return chord
  const useFlat = FLAT_KEYS.has(toKey)

  return chord
    .split('/')
    .map((part) => {
      const match = part.trim().match(/^([A-G][#b]?)(.*)$/)
      if (!match) return part
      const [, root, suffix] = match
      return `${transposeRoot(root, semitones, useFlat)}${suffix}`
    })
    .join('/')
}

export function formatKeySignatureInfo(key) {
  const map = {
    C: { accidentals: 0, type: 'natural', label: '다장조 (0)' },
    G: { accidentals: 1, type: 'sharp', label: '사장조 (♯1)' },
    D: { accidentals: 2, type: 'sharp', label: '라장조 (♯2)' },
    A: { accidentals: 3, type: 'sharp', label: '가장조 (♯3)' },
    E: { accidentals: 4, type: 'sharp', label: '마장조 (♯4)' },
    B: { accidentals: 5, type: 'sharp', label: '나장조 (♯5)' },
    'F#': { accidentals: 6, type: 'sharp', label: '올림바장조 (♯6)' },
    F: { accidentals: 1, type: 'flat', label: '바장조 (♭1)' },
    Bb: { accidentals: 2, type: 'flat', label: '내림나장조 (♭2)' },
    Eb: { accidentals: 3, type: 'flat', label: '내림마장조 (♭3)' },
    Ab: { accidentals: 4, type: 'flat', label: '내림가장조 (♭4)' },
    Db: { accidentals: 5, type: 'flat', label: '내림라장조 (♭5)' },
  }
  return map[key] || { accidentals: 0, type: 'natural', label: `${key} Key` }
}

const LETTER_TO_DIATONIC = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 }

// Returns signed diatonic staff-step shift (-3..+3) for natural vocal range transposition
export function getDiatonicStepDiff(fromKey, toKey) {
  const fromLetter = String(fromKey || 'C').trim().charAt(0).toUpperCase()
  const toLetter = String(toKey || 'C').trim().charAt(0).toUpperCase()
  const a = LETTER_TO_DIATONIC[fromLetter]
  const b = LETTER_TO_DIATONIC[toLetter]
  if (a === undefined || b === undefined) return 0
  let diff = (b - a + 7) % 7
  if (diff > 3) diff -= 7
  return diff
}

// Staff steps from bottom line E4 = 0 (each step = half line-gap):
// Treble sharp order: F5(8), C5(5), G5(9), D5(6), A4(3), E5(7)
// Treble flat order:  B4(4), E5(7), A4(3), D5(6), G4(2), C5(5)
const TREBLE_SHARP_STEPS = [8, 5, 9, 6, 3, 7]
const TREBLE_FLAT_STEPS = [4, 7, 3, 6, 2, 5]

export function getKeySignatureStaffGlyphs(key) {
  const info = formatKeySignatureInfo(key)
  if (!info.accidentals) return []
  const isSharp = info.type === 'sharp'
  const steps = isSharp ? TREBLE_SHARP_STEPS : TREBLE_FLAT_STEPS
  return steps.slice(0, info.accidentals).map((step, idx) => ({
    index: idx,
    symbol: isSharp ? '♯' : '♭',
    step,
  }))
}

// Builds a quick chord conversion guide (I, ii, iii, IV, V, vi) for image-based sheets
export function buildKeyTransposeMap(fromKey, toKey) {
  if (!fromKey || !toKey || fromKey === toKey) return []
  const scaleMajor = [
    { offset: 0, suffix: '' },
    { offset: 2, suffix: 'm' },
    { offset: 4, suffix: 'm' },
    { offset: 5, suffix: '' },
    { offset: 7, suffix: '' },
    { offset: 9, suffix: 'm' },
  ]
  const fromUseFlat = FLAT_KEYS.has(fromKey)
  const toUseFlat = FLAT_KEYS.has(toKey)
  const fromBase = NOTE_TO_SEMITONE[fromKey.replace(/m$/, '')]
  const toBase = NOTE_TO_SEMITONE[toKey.replace(/m$/, '')]
  if (fromBase === undefined || toBase === undefined) return []

  return scaleMajor.map(({ offset, suffix }) => {
    const srcRoot = (fromUseFlat ? FLAT_SCALE : SHARP_SCALE)[(fromBase + offset) % 12]
    const dstRoot = (toUseFlat ? FLAT_SCALE : SHARP_SCALE)[(toBase + offset) % 12]
    return {
      from: `${srcRoot}${suffix}`,
      to: `${dstRoot}${suffix}`,
    }
  })
}

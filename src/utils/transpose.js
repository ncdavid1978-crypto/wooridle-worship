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

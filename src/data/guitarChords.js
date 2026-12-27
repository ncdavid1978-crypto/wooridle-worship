// Accurate standard-tuning (E-A-D-G-B-e) worship guitar chord library.
// frets: 6 numbers from low E to high e (-1 = mute X, 0 = open O, 1+ = fret number)
// fingers: matching finger numbers (0 = none/open, 1 = index, 2 = middle, 3 = ring, 4 = pinky)
// barres: optional array of { fret, fromString (0=lowE), toString (5=highE) }

export const GUITAR_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

export const GUITAR_TYPE_FILTERS = [
  { id: 'all', label: '전체' },
  { id: 'major', label: 'Major' },
  { id: 'minor', label: 'm' },
  { id: '7', label: '7' },
  { id: 'maj7', label: 'maj7' },
  { id: 'm7', label: 'm7' },
  { id: 'sus4', label: 'sus4' },
  { id: 'add9', label: 'add9' },
  { id: 'slash', label: '슬래시' },
]

export const GUITAR_CHORDS = [
  // === C ===
  { name: 'C', root: 'C', type: 'major', frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0] },
  { name: 'Cm', root: 'C', type: 'minor', frets: [-1, 3, 5, 5, 4, 3], fingers: [0, 1, 3, 4, 2, 1], baseFret: 3, barres: [{ fret: 3, from: 1, to: 5 }] },
  { name: 'C7', root: 'C', type: '7', frets: [-1, 3, 2, 3, 1, 0], fingers: [0, 3, 2, 4, 1, 0] },
  { name: 'Cmaj7', root: 'C', type: 'maj7', frets: [-1, 3, 2, 0, 0, 0], fingers: [0, 3, 2, 0, 0, 0] },
  { name: 'Cm7', root: 'C', type: 'm7', frets: [-1, 3, 5, 3, 4, 3], fingers: [0, 1, 3, 1, 2, 1], baseFret: 3, barres: [{ fret: 3, from: 1, to: 5 }] },
  { name: 'Csus4', root: 'C', type: 'sus4', frets: [-1, 3, 3, 0, 1, 1], fingers: [0, 3, 4, 0, 1, 1] },
  { name: 'Cadd9', root: 'C', type: 'add9', frets: [-1, 3, 2, 0, 3, 0], fingers: [0, 2, 1, 0, 3, 0] },
  { name: 'C/E', root: 'C', type: 'slash', frets: [0, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0], note: '저음 E 강조' },
  { name: 'C/G', root: 'C', type: 'slash', frets: [3, 3, 2, 0, 1, 0], fingers: [3, 4, 2, 0, 1, 0], note: '저음 G 강조' },

  // === C# / Db ===
  { name: 'C#', aliases: ['Db'], root: 'C#', type: 'major', frets: [-1, 4, 6, 6, 6, 4], fingers: [0, 1, 3, 3, 3, 1], baseFret: 4, barres: [{ fret: 4, from: 1, to: 5 }] },
  { name: 'C#m', aliases: ['Dbm'], root: 'C#', type: 'minor', frets: [-1, 4, 6, 6, 5, 4], fingers: [0, 1, 3, 4, 2, 1], baseFret: 4, barres: [{ fret: 4, from: 1, to: 5 }] },
  { name: 'C#7', aliases: ['Db7'], root: 'C#', type: '7', frets: [-1, 4, 6, 4, 6, 4], fingers: [0, 1, 3, 1, 4, 1], baseFret: 4, barres: [{ fret: 4, from: 1, to: 5 }] },
  { name: 'C#m7', aliases: ['Dbm7'], root: 'C#', type: 'm7', frets: [-1, 4, 6, 4, 5, 4], fingers: [0, 1, 3, 1, 2, 1], baseFret: 4, barres: [{ fret: 4, from: 1, to: 5 }] },
  { name: 'Dbmaj7', aliases: ['C#maj7'], root: 'C#', type: 'maj7', frets: [-1, 4, 6, 5, 6, 4], fingers: [0, 1, 3, 2, 4, 1], baseFret: 4, barres: [{ fret: 4, from: 1, to: 5 }] },

  // === D ===
  { name: 'D', root: 'D', type: 'major', frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] },
  { name: 'Dm', root: 'D', type: 'minor', frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1] },
  { name: 'D7', root: 'D', type: '7', frets: [-1, -1, 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3] },
  { name: 'Dmaj7', root: 'D', type: 'maj7', frets: [-1, -1, 0, 2, 2, 2], fingers: [0, 0, 0, 1, 1, 1], barres: [{ fret: 2, from: 3, to: 5 }] },
  { name: 'Dm7', root: 'D', type: 'm7', frets: [-1, -1, 0, 2, 1, 1], fingers: [0, 0, 0, 2, 1, 1], barres: [{ fret: 1, from: 4, to: 5 }] },
  { name: 'Dsus4', root: 'D', type: 'sus4', frets: [-1, -1, 0, 2, 3, 3], fingers: [0, 0, 0, 1, 3, 4] },
  { name: 'Dadd9', root: 'D', type: 'add9', frets: [-1, -1, 0, 2, 3, 0], fingers: [0, 0, 0, 1, 2, 0] },
  { name: 'D/F#', root: 'D', type: 'slash', frets: [2, 0, 0, 2, 3, 2], fingers: [1, 0, 0, 2, 4, 3], note: '엄지(T)로 6번줄 2프렛 가능' },
  { name: 'D/A', root: 'D', type: 'slash', frets: [-1, 0, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2], note: '5번줄 개방현 A 저음' },

  // === Eb / D# ===
  { name: 'Eb', aliases: ['D#'], root: 'Eb', type: 'major', frets: [-1, 6, 8, 8, 8, 6], fingers: [0, 1, 3, 3, 3, 1], baseFret: 6, barres: [{ fret: 6, from: 1, to: 5 }] },
  { name: 'Ebm', aliases: ['D#m'], root: 'Eb', type: 'minor', frets: [-1, 6, 8, 8, 7, 6], fingers: [0, 1, 3, 4, 2, 1], baseFret: 6, barres: [{ fret: 6, from: 1, to: 5 }] },
  { name: 'Ebmaj7', aliases: ['D#maj7'], root: 'Eb', type: 'maj7', frets: [-1, -1, 1, 3, 3, 3], fingers: [0, 0, 1, 2, 3, 4] },
  { name: 'Eb7', aliases: ['D#7'], root: 'Eb', type: '7', frets: [-1, -1, 1, 3, 2, 3], fingers: [0, 0, 1, 3, 2, 4] },
  { name: 'Ebm7', aliases: ['D#m7'], root: 'Eb', type: 'm7', frets: [-1, -1, 1, 3, 2, 2], fingers: [0, 0, 1, 4, 2, 3] },

  // === E ===
  { name: 'E', root: 'E', type: 'major', frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] },
  { name: 'Em', root: 'E', type: 'minor', frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0] },
  { name: 'E7', root: 'E', type: '7', frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0] },
  { name: 'Emaj7', root: 'E', type: 'maj7', frets: [0, 2, 1, 1, 0, 0], fingers: [0, 3, 1, 2, 0, 0] },
  { name: 'Em7', root: 'E', type: 'm7', frets: [0, 2, 2, 0, 3, 0], fingers: [0, 1, 2, 0, 3, 0] },
  { name: 'Esus4', root: 'E', type: 'sus4', frets: [0, 2, 2, 2, 0, 0], fingers: [0, 1, 2, 3, 0, 0] },
  { name: 'Eadd9', root: 'E', type: 'add9', frets: [0, 2, 4, 1, 0, 0], fingers: [0, 2, 4, 1, 0, 0] },
  { name: 'E/G#', root: 'E', type: 'slash', frets: [4, 2, 2, 1, 0, 0], fingers: [4, 2, 3, 1, 0, 0], note: '6번줄 4프렛 G# 저음' },

  // === F ===
  { name: 'F', root: 'F', type: 'major', frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1], barres: [{ fret: 1, from: 0, to: 5 }] },
  { name: 'Fm', root: 'F', type: 'minor', frets: [1, 3, 3, 1, 1, 1], fingers: [1, 3, 4, 1, 1, 1], barres: [{ fret: 1, from: 0, to: 5 }] },
  { name: 'F7', root: 'F', type: '7', frets: [1, 3, 1, 2, 1, 1], fingers: [1, 3, 1, 2, 1, 1], barres: [{ fret: 1, from: 0, to: 5 }] },
  { name: 'Fmaj7', root: 'F', type: 'maj7', frets: [-1, -1, 3, 2, 1, 0], fingers: [0, 0, 3, 2, 1, 0] },
  { name: 'Fm7', root: 'F', type: 'm7', frets: [1, 3, 1, 1, 1, 1], fingers: [1, 3, 1, 1, 1, 1], barres: [{ fret: 1, from: 0, to: 5 }] },
  { name: 'Fsus4', root: 'F', type: 'sus4', frets: [1, 3, 3, 3, 1, 1], fingers: [1, 2, 3, 4, 1, 1], barres: [{ fret: 1, from: 0, to: 5 }] },
  { name: 'Fadd9', root: 'F', type: 'add9', frets: [-1, -1, 3, 2, 1, 3], fingers: [0, 0, 3, 2, 1, 4] },
  { name: 'F/A', root: 'F', type: 'slash', frets: [-1, 0, 3, 2, 1, 1], fingers: [0, 0, 3, 2, 1, 1], note: '5번줄 개방현 A 저음' },

  // === F# / Gb ===
  { name: 'F#', aliases: ['Gb'], root: 'F#', type: 'major', frets: [2, 4, 4, 3, 2, 2], fingers: [1, 3, 4, 2, 1, 1], baseFret: 2, barres: [{ fret: 2, from: 0, to: 5 }] },
  { name: 'F#m', aliases: ['Gbm'], root: 'F#', type: 'minor', frets: [2, 4, 4, 2, 2, 2], fingers: [1, 3, 4, 1, 1, 1], baseFret: 2, barres: [{ fret: 2, from: 0, to: 5 }] },
  { name: 'F#7', aliases: ['Gb7'], root: 'F#', type: '7', frets: [2, 4, 2, 3, 2, 2], fingers: [1, 3, 1, 2, 1, 1], baseFret: 2, barres: [{ fret: 2, from: 0, to: 5 }] },
  { name: 'F#m7', aliases: ['Gbm7'], root: 'F#', type: 'm7', frets: [2, 4, 2, 2, 2, 2], fingers: [1, 3, 1, 1, 1, 1], baseFret: 2, barres: [{ fret: 2, from: 0, to: 5 }] },
  { name: 'F#maj7', aliases: ['Gbmaj7'], root: 'F#', type: 'maj7', frets: [-1, -1, 4, 3, 2, 1], fingers: [0, 0, 4, 3, 2, 1] },

  // === G ===
  { name: 'G', root: 'G', type: 'major', frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
  { name: 'Gm', root: 'G', type: 'minor', frets: [3, 5, 5, 3, 3, 3], fingers: [1, 3, 4, 1, 1, 1], baseFret: 3, barres: [{ fret: 3, from: 0, to: 5 }] },
  { name: 'G7', root: 'G', type: '7', frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1] },
  { name: 'Gmaj7', root: 'G', type: 'maj7', frets: [3, 2, 0, 0, 0, 2], fingers: [3, 1, 0, 0, 0, 2] },
  { name: 'Gm7', root: 'G', type: 'm7', frets: [3, 5, 3, 3, 3, 3], fingers: [1, 3, 1, 1, 1, 1], baseFret: 3, barres: [{ fret: 3, from: 0, to: 5 }] },
  { name: 'Gsus4', root: 'G', type: 'sus4', frets: [3, 3, 0, 0, 1, 3], fingers: [2, 3, 0, 0, 1, 4] },
  { name: 'Gadd9', root: 'G', type: 'add9', frets: [3, 2, 0, 2, 0, 3], fingers: [2, 1, 0, 3, 0, 4] },
  { name: 'G/B', root: 'G', type: 'slash', frets: [-1, 2, 0, 0, 3, 3], fingers: [0, 1, 0, 0, 3, 4], note: '5번줄 B 저음 · 예배 필수' },
  { name: 'G/D', root: 'G', type: 'slash', frets: [-1, -1, 0, 0, 0, 3], fingers: [0, 0, 0, 0, 0, 3], note: '4번줄 개방현 D 저음' },

  // === Ab / G# ===
  { name: 'Ab', aliases: ['G#'], root: 'Ab', type: 'major', frets: [4, 6, 6, 5, 4, 4], fingers: [1, 3, 4, 2, 1, 1], baseFret: 4, barres: [{ fret: 4, from: 0, to: 5 }] },
  { name: 'Abm', aliases: ['G#m'], root: 'Ab', type: 'minor', frets: [4, 6, 6, 4, 4, 4], fingers: [1, 3, 4, 1, 1, 1], baseFret: 4, barres: [{ fret: 4, from: 0, to: 5 }] },
  { name: 'Ab7', aliases: ['G#7'], root: 'Ab', type: '7', frets: [4, 6, 4, 5, 4, 4], fingers: [1, 3, 1, 2, 1, 1], baseFret: 4, barres: [{ fret: 4, from: 0, to: 5 }] },
  { name: 'Abmaj7', aliases: ['G#maj7'], root: 'Ab', type: 'maj7', frets: [4, 6, 5, 5, 4, 4], fingers: [1, 4, 2, 3, 1, 1], baseFret: 4, barres: [{ fret: 4, from: 0, to: 5 }] },
  { name: 'Abm7', aliases: ['G#m7'], root: 'Ab', type: 'm7', frets: [4, 6, 4, 4, 4, 4], fingers: [1, 3, 1, 1, 1, 1], baseFret: 4, barres: [{ fret: 4, from: 0, to: 5 }] },

  // === A ===
  { name: 'A', root: 'A', type: 'major', frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0] },
  { name: 'Am', root: 'A', type: 'minor', frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0] },
  { name: 'A7', root: 'A', type: '7', frets: [-1, 0, 2, 0, 2, 0], fingers: [0, 0, 2, 0, 3, 0] },
  { name: 'Amaj7', root: 'A', type: 'maj7', frets: [-1, 0, 2, 1, 2, 0], fingers: [0, 0, 2, 1, 3, 0] },
  { name: 'Am7', root: 'A', type: 'm7', frets: [-1, 0, 2, 0, 1, 0], fingers: [0, 0, 2, 0, 1, 0] },
  { name: 'Asus4', root: 'A', type: 'sus4', frets: [-1, 0, 2, 2, 3, 0], fingers: [0, 0, 1, 2, 3, 0] },
  { name: 'Aadd9', root: 'A', type: 'add9', frets: [-1, 0, 2, 4, 2, 0], fingers: [0, 0, 1, 3, 2, 0] },
  { name: 'A/C#', root: 'A', type: 'slash', frets: [-1, 4, 2, 2, 2, 0], fingers: [0, 4, 1, 1, 1, 0], note: '5번줄 4프렛 C# 저음' },
  { name: 'Am/G', root: 'A', type: 'slash', frets: [3, 0, 2, 2, 1, 0], fingers: [3, 0, 2, 3, 1, 0], note: '6번줄 G 저음' },

  // === Bb / A# ===
  { name: 'Bb', aliases: ['A#'], root: 'Bb', type: 'major', frets: [-1, 1, 3, 3, 3, 1], fingers: [0, 1, 2, 3, 4, 1], barres: [{ fret: 1, from: 1, to: 5 }] },
  { name: 'Bbm', aliases: ['A#m'], root: 'Bb', type: 'minor', frets: [-1, 1, 3, 3, 2, 1], fingers: [0, 1, 3, 4, 2, 1], barres: [{ fret: 1, from: 1, to: 5 }] },
  { name: 'Bb7', aliases: ['A#7'], root: 'Bb', type: '7', frets: [-1, 1, 3, 1, 3, 1], fingers: [0, 1, 3, 1, 4, 1], barres: [{ fret: 1, from: 1, to: 5 }] },
  { name: 'Bbmaj7', aliases: ['A#maj7'], root: 'Bb', type: 'maj7', frets: [-1, 1, 3, 2, 3, 1], fingers: [0, 1, 3, 2, 4, 1], barres: [{ fret: 1, from: 1, to: 5 }] },
  { name: 'Bbm7', aliases: ['A#m7'], root: 'Bb', type: 'm7', frets: [-1, 1, 3, 1, 2, 1], fingers: [0, 1, 3, 1, 2, 1], barres: [{ fret: 1, from: 1, to: 5 }] },
  { name: 'Bbsus4', aliases: ['A#sus4'], root: 'Bb', type: 'sus4', frets: [-1, 1, 3, 3, 4, 1], fingers: [0, 1, 2, 3, 4, 1], barres: [{ fret: 1, from: 1, to: 5 }] },

  // === B ===
  { name: 'B', root: 'B', type: 'major', frets: [-1, 2, 4, 4, 4, 2], fingers: [0, 1, 2, 3, 4, 1], baseFret: 2, barres: [{ fret: 2, from: 1, to: 5 }] },
  { name: 'Bm', root: 'B', type: 'minor', frets: [-1, 2, 4, 4, 3, 2], fingers: [0, 1, 3, 4, 2, 1], baseFret: 2, barres: [{ fret: 2, from: 1, to: 5 }] },
  { name: 'B7', root: 'B', type: '7', frets: [-1, 2, 1, 2, 0, 2], fingers: [0, 2, 1, 3, 0, 4] },
  { name: 'Bmaj7', root: 'B', type: 'maj7', frets: [-1, 2, 4, 3, 4, 2], fingers: [0, 1, 3, 2, 4, 1], baseFret: 2, barres: [{ fret: 2, from: 1, to: 5 }] },
  { name: 'Bm7', root: 'B', type: 'm7', frets: [-1, 2, 4, 2, 3, 2], fingers: [0, 1, 3, 1, 2, 1], baseFret: 2, barres: [{ fret: 2, from: 1, to: 5 }] },
  { name: 'Bsus4', root: 'B', type: 'sus4', frets: [-1, 2, 4, 4, 5, 2], fingers: [0, 1, 2, 3, 4, 1], baseFret: 2, barres: [{ fret: 2, from: 1, to: 5 }] },
  { name: 'Badd9', root: 'B', type: 'add9', frets: [-1, 2, 4, 4, 2, 2], fingers: [0, 1, 3, 4, 1, 1], baseFret: 2, barres: [{ fret: 2, from: 1, to: 5 }] },
]

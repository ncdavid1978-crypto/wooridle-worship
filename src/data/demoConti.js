// Ready-to-preview sample worship conti for logged-out visitors ("체험용 콘티 보기").
// Uses generic chord progressions & original placeholder lines (copyright-free demo content).

export const DEMO_CONTI = {
  id: 'demo-sunday-worship',
  title: '체험용 주일예배 찬양 콘티',
  date: '2026-12-27',
  leader: '워십북 샘플 인도자',
  theme: '찬양과 경배 (샘플 체험 모드)',
  notes: '로그인 없이 워십북의 세션(악보·필기) · 보컬(큰 가사 전체화면) · 방송실(자막 송출) 뷰를 미리 체험해 보세요.',
  isDemo: true,
  songs: [
    {
      id: 'demo-song-1',
      title: '주님의 은혜 안에 (샘플)',
      subtitle: '오프닝 찬양 · 경배',
      artist: '워십북 체험용 악보',
      sheetType: 'vector',
      key: 'G',
      originalKey: 'G',
      bpm: 74,
      timeSignature: '4/4',
      arrangement: 'Intro - V1 - C - V2 - C - Bridge - C',
      leaderNote: '인트로 건반 패드로 시작 · 2절 후 드럼 빌드업',
      lyricsText: `[Verse 1]
오늘도 주님의 은혜 안에
두 손 들어 찬양합니다
변함없는 주의 사랑으로
우리의 삶을 채우시네

[Chorus]
주를 찬양해 온 맘 다해
영원히 변치 않을 주 이름
어둠 속에도 빛이 되신
나의 구주 예수님`,
      sections: [
        {
          label: 'Intro',
          measures: [
            { chord: 'G', notes: [2, 4, 6, 4], lyrics: '(건반 패드)' },
            { chord: 'D/F#', notes: [1, 3, 5, 3], lyrics: '' },
            { chord: 'Em7', notes: [0, 2, 4, 2], lyrics: '' },
            { chord: 'C2', notes: [3, 2, 1, 2], lyrics: '' },
          ],
        },
        {
          label: 'Verse 1',
          measures: [
            { chord: 'G', notes: [2, 4, 4, 5], lyrics: '오늘도 주님의 은혜 안에' },
            { chord: 'D/F#', notes: [3, 3, 4, 2], lyrics: '두 손 들어 찬양합니다' },
            { chord: 'Em7', notes: [2, 4, 5, 4], lyrics: '변함없는 주의 사랑으로' },
            { chord: 'C2', notes: [3, 2, 1, 2], lyrics: '우리의 삶을 채우시네' },
          ],
        },
        {
          label: 'Chorus',
          measures: [
            { chord: 'G', notes: [5, 5, 4, 5], lyrics: '주를 찬양해 온 맘 다해' },
            { chord: 'D', notes: [6, 5, 4, 3], lyrics: '영원히 변치 않을 주 이름' },
            { chord: 'Em7 → D', notes: [4, 5, 6, 4], lyrics: '어둠 속에도 빛이 되신' },
            { chord: 'C2', notes: [3, 2, 1, 2], lyrics: '나의 구주 예수님' },
          ],
        },
        {
          label: 'Outro',
          measures: [
            { chord: 'C2', notes: [3, 4, 3, 2], lyrics: '주 은혜 안에' },
            { chord: 'D', notes: [3, 4, 5, 3], lyrics: '머무르리' },
            { chord: 'G', notes: [2, 2, 4, 2], lyrics: '아멘' },
            { chord: 'G', notes: [2], lyrics: '' },
          ],
        },
      ],
      annotations: {
        shared: { strokes: [], stamps: [], texts: [] },
        personal: { strokes: [], stamps: [], texts: [] },
      },
    },
    {
      id: 'demo-song-2',
      title: '기쁨의 노래 부르리 (샘플)',
      subtitle: '빠른 찬양 · 선포',
      artist: '워십북 체험용 악보',
      sheetType: 'vector',
      key: 'G',
      originalKey: 'G',
      bpm: 118,
      timeSignature: '4/4',
      arrangement: 'Intro - V - C - V - C - C',
      leaderNote: '1번 곡에서 자연스럽게 연결 · 4박자 박수로 시작',
      lyricsText: `[Verse]
기쁨의 노래 함께 부르세
승리하신 주님을 높이세
모든 세대 모든 열방이
주의 이름을 찬송하리

[Chorus]
할렐루야 기뻐하라
주가 우리와 함께하시네
크고 놀라운 주의 구원을
온 땅 위에 선포하리`,
      sections: [
        {
          label: 'Verse',
          measures: [
            { chord: 'G', notes: [4, 4, 5, 6], lyrics: '기쁨의 노래 함께 부르세' },
            { chord: 'C2', notes: [5, 5, 4, 3], lyrics: '승리하신 주님을 높이세' },
            { chord: 'Em7', notes: [4, 5, 6, 4], lyrics: '모든 세대 모든 열방이' },
            { chord: 'D', notes: [5, 4, 3, 2], lyrics: '주의 이름을 찬송하리' },
          ],
        },
        {
          label: 'Chorus',
          measures: [
            { chord: 'C2', notes: [5, 6, 7, 5], lyrics: '할렐루야 기뻐하라' },
            { chord: 'G', notes: [6, 5, 4, 2], lyrics: '주가 우리와 함께하시네' },
            { chord: 'Am7 → D', notes: [3, 4, 5, 6], lyrics: '크고 놀라운 주의 구원을' },
            { chord: 'G', notes: [4, 4, 2, 2], lyrics: '온 땅 위에 선포하리' },
          ],
        },
      ],
      annotations: {
        shared: { strokes: [], stamps: [], texts: [] },
        personal: { strokes: [], stamps: [], texts: [] },
      },
    },
    {
      id: 'demo-song-3',
      title: '평안으로 인도하소서 (샘플)',
      subtitle: '결단 · 기도 찬양',
      artist: '워십북 체험용 악보',
      sheetType: 'vector',
      key: 'D',
      originalKey: 'D',
      bpm: 68,
      timeSignature: '4/4',
      arrangement: 'V - C - V - C - Tag',
      leaderNote: '기도 인도와 함께 조용히 반복 후 마무리',
      lyricsText: `[Verse]
지친 마음을 주께 맡기며
조용히 주의 음성 듣습니다
내 걸음마다 함께 걸으시며
새 힘과 소망 주시는 주님

[Chorus]
평안으로 인도하소서
주 손길 안에 쉬게 하소서
언제나 신실하신 주를
온 맘으로 의지합니다`,
      sections: [
        {
          label: 'Verse',
          measures: [
            { chord: 'D', notes: [2, 3, 4, 2], lyrics: '지친 마음을 주께 맡기며' },
            { chord: 'A/C#', notes: [1, 2, 3, 1], lyrics: '조용히 주의 음성 듣습니다' },
            { chord: 'Bm7', notes: [2, 4, 5, 3], lyrics: '내 걸음마다 함께 걸으시며' },
            { chord: 'G', notes: [3, 2, 1, 2], lyrics: '새 힘과 소망 주시는 주님' },
          ],
        },
        {
          label: 'Chorus',
          measures: [
            { chord: 'G', notes: [5, 5, 4, 3], lyrics: '평안으로 인도하소서' },
            { chord: 'A', notes: [4, 4, 3, 2], lyrics: '주 손길 안에 쉬게 하소서' },
            { chord: 'F#m7 → Bm7', notes: [3, 4, 5, 4], lyrics: '언제나 신실하신 주를' },
            { chord: 'G → A → D', notes: [3, 2, 1, 2], lyrics: '온 맘으로 의지합니다' },
          ],
        },
      ],
      annotations: {
        shared: { strokes: [], stamps: [], texts: [] },
        personal: { strokes: [], stamps: [], texts: [] },
      },
    },
  ],
}

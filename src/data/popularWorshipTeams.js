// Curated popular Korean worship teams & verified playable YouTube songs
// Each team maps 1:1 with server/apiHandler.js WORSHIP_TEAM_CHANNELS for live RSS auto-updates

function ytSong(teamId, teamName, idSuffix, title, key, bpm, videoId, lyricHook, themes = []) {
  return {
    id: `team-${teamId}-${idSuffix}`,
    teamId,
    teamName,
    artist: teamName,
    title,
    key,
    bpm,
    videoId,
    youtubeUrl: `https://youtu.be/${videoId}`,
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
    lyricHook,
    themes,
  }
}

export const POPULAR_WORSHIP_TEAMS = [
  {
    id: 'markers',
    name: '마커스워십',
    englishName: 'MARKERS WORSHIP',
    tagline: '목요예배 실황 · 한국 교회가 가장 사랑하는 대표 예배 찬양',
    handle: '@MarkersWorship',
    channelUrl: 'https://www.youtube.com/@MarkersWorship',
    accent: '#0f766e',
    songs: [
      ytSong(
        'markers',
        '마커스워십',
        '1',
        '비 준비하시니 (Psalm 147)',
        'F',
        74,
        '4bE8jlY5umk',
        '구름을 덮으시며 비를 준비하시니',
        ['은혜·감사', '믿음·선포']
      ),
      ytSong(
        'markers',
        '마커스워십',
        '2',
        '축복 (The Blessing)',
        'A',
        70,
        'y3jiNT_uX10',
        '주 너를 지키시고 그 얼굴을 네게 비추사',
        ['축복·파송', '경배·임재']
      ),
      ytSong(
        'markers',
        '마커스워십',
        '3',
        '오직 예수뿐이네 (Only Jesus)',
        'A',
        72,
        'fptmag7dexc',
        '은혜 아니면 살아갈 수가 없네 호흡마저도 다 주의 것이니',
        ['십자가·구원', '은혜·감사']
      ),
      ytSong(
        'markers',
        '마커스워십',
        '4',
        '예수, 늘 함께 하시네',
        'D',
        74,
        'Y88ZaA37y8U',
        '고단한 인생길 힘겨운 오늘도 예수 내 마음 아시네',
        ['위로·회복', '동행·인도']
      ),
      ytSong(
        'markers',
        '마커스워십',
        '5',
        '풀은 마르고 (New 편곡)',
        'G',
        76,
        '0TdfKAw6SAc',
        '풀은 마르고 꽃은 시드나 주의 말씀은 영원해',
        ['말씀·소망', '믿음·선포']
      ),
      ytSong(
        'markers',
        '마커스워십',
        '6',
        '부르신 곳에서',
        'E',
        74,
        '-MzWYe3ZXfk',
        '부르신 곳에서 나는 예배하네 어떤 상황에도 나는 예배하네',
        ['헌신·결단', '경배·임재']
      ),
    ],
  },
  {
    id: 'janchi',
    name: '잔치공동체',
    englishName: 'FEAST COMMUNITY',
    tagline: '기쁨의 잔치 같은 예배 · 감각적인 어쿠스틱·모던 워십',
    handle: '',
    channelUrl: 'https://www.youtube.com/channel/UCJ1sMFCepGCLLFBbLvQHPyw',
    accent: '#b45309',
    songs: [
      ytSong(
        'janchi',
        '잔치공동체',
        '1',
        '나의 모든 예배는 (All of My Worship)',
        'G',
        72,
        'ZhkhL2tKTF4',
        '나의 모든 예배는 주님께만 드리리',
        ['경배·임재', '헌신·결단']
      ),
      ytSong(
        'janchi',
        '잔치공동체',
        '2',
        '감사와 찬양드리며 (For the Lord is Good)',
        'D',
        114,
        'pI0W1trCI98',
        '감사와 찬양드리며 주 앞에 나아가네',
        ['기쁨·선포', '은혜·감사']
      ),
      ytSong(
        'janchi',
        '잔치공동체',
        '3',
        'Face to Face',
        'A',
        74,
        'GjpBtPiY40k',
        '주 얼굴 마주 보며 주 이름 부르리',
        ['경배·임재', '기도·성령']
      ),
      ytSong(
        'janchi',
        '잔치공동체',
        '4',
        '집으로 가네 (Going Home)',
        'G',
        118,
        'J2nndXBEGRI',
        '아버지 품으로 돌아가네 기쁨으로 노래하네',
        ['기쁨·선포', '위로·회복']
      ),
      ytSong(
        'janchi',
        '잔치공동체',
        '5',
        '작은 예배 (Little Feast)',
        'C',
        72,
        'j20vN5-JerA',
        '작은 나의 삶이 주께 드리는 예배 되기를',
        ['헌신·결단', '위로·회복']
      ),
      ytSong(
        'janchi',
        '잔치공동체',
        '6',
        '영원한 생명 + 무거운 짐을 벗고',
        'G',
        112,
        'pWXee2_Pf4s',
        '무거운 짐을 벗고 주 안에서 자유하네',
        ['기쁨·선포', '십자가·구원']
      ),
    ],
  },
  {
    id: 'isaiah61',
    name: '아이자야61',
    englishName: 'ISAIAH 6TYONE',
    tagline: '하늘이 열리고 · 깊은 임재와 역동적인 모던 찬양',
    handle: '@i6tyone',
    channelUrl: 'https://www.youtube.com/@i6tyone',
    accent: '#0369a1',
    songs: [
      ytSong(
        'isaiah61',
        '아이자야61',
        '1',
        '하늘이 열리고 (Heaven Opened)',
        'A',
        74,
        '7AWVtAS3-aM',
        '하늘이 열리고 주의 영광 이 곳에 임하네',
        ['경배·임재', '기도·성령']
      ),
      ytSong(
        'isaiah61',
        '아이자야61',
        '2',
        '자유 주신 주 (매일 매일)',
        'G',
        122,
        '0ByEIvrUEiI',
        '매일 매일 주와 함께 자유롭게 춤추며 찬양해',
        ['기쁨·선포', '믿음·선포']
      ),
      ytSong(
        'isaiah61',
        '아이자야61',
        '3',
        '하늘이 열리고 (Acoustic Ver.)',
        'A',
        72,
        'BSGtvfw2TMM',
        '어쿠스틱 편곡으로 깊이 묵상하는 경배의 시간',
        ['경배·임재', '기도·성령']
      ),
      ytSong(
        'isaiah61',
        '아이자야61',
        '4',
        '기도해 (Just Pray)',
        'E',
        70,
        'c6AmLlie_7M',
        '염려 대신 기도해 주님 손에 맡겨드리네',
        ['기도·성령', '위로·회복']
      ),
    ],
  },
  {
    id: 'ywam',
    name: '예수전도단',
    englishName: 'YWAM WORSHIP KOREA',
    tagline: '화요모임 · 세대를 잇는 뜨거운 부흥과 경배 실황',
    handle: '@ywamworshipkorea',
    channelUrl: 'https://www.youtube.com/@ywamworshipkorea',
    accent: '#be123c',
    songs: [
      ytSong(
        'ywam',
        '예수전도단',
        '1',
        '사랑해요 목소리 높여 (I Love You Lord)',
        'E',
        72,
        'R_SVAOgiick',
        '사랑해요 목소리 높여 경배해요 내 영혼 기뻐해',
        ['경배·임재', '은혜·감사']
      ),
      ytSong(
        'ywam',
        '예수전도단',
        '2',
        '처음과 나중 (The Beginning and the End)',
        'G',
        74,
        'J7EMpLvv8nI',
        '하나님 나라 임하소서 주의 영광과 손길 능력이여',
        ['경배·임재', '기도·성령']
      ),
      ytSong(
        'ywam',
        '예수전도단',
        '3',
        '부흥의 주 (Live)',
        'A',
        76,
        '0HQGKyRaVYU',
        '이 땅의 황무함을 보소서 주여 이 땅 새롭게 하소서',
        ['기도·성령', '믿음·선포']
      ),
      ytSong(
        'ywam',
        '예수전도단',
        '4',
        '온전케 되리 (Complete)',
        'G',
        74,
        '_9y0rclhPNI',
        '주 앞에 나와 제사를 드리네 마음 열어 내 삶 드리니',
        ['헌신·결단', '경배·임재']
      ),
      ytSong(
        'ywam',
        '예수전도단',
        '5',
        '왕이신 하나님 (Live)',
        'F',
        76,
        'lA4wvuBltv4',
        '왕이신 나의 하나님 내가 주를 높이고 영원히 송축하리',
        ['기쁨·선포', '경배·임재']
      ),
      ytSong(
        'ywam',
        '예수전도단',
        '6',
        'EVERYDAY CHRISTMAS (Live)',
        'C',
        116,
        '293KvK6gMfc',
        '우리와 함께 하시는 임마누엘 주를 기뻐 찬양해',
        ['기쁨·선포', '은혜·감사']
      ),
    ],
  },
  {
    id: 'fia',
    name: '피아워십',
    englishName: 'F.I.A WORSHIP',
    tagline: '주를 향한 나의 예배 · 젊은 세대가 열광하는 파워풀 워십',
    handle: '@FIAWORSHIP',
    channelUrl: 'https://www.youtube.com/@FIAWORSHIP',
    accent: '#7c3aed',
    songs: [
      ytSong(
        'fia',
        '피아워십',
        '1',
        '주를 향한 나의 예배 (My Worship Is for Him)',
        'A',
        74,
        '_fRCEwIJxgA',
        '주를 향한 나의 예배 멈추지 않으리',
        ['경배·임재', '헌신·결단']
      ),
      ytSong(
        'fia',
        '피아워십',
        '2',
        '하나님의 부르심 (The Calling of God)',
        'G',
        76,
        '2oOLqzm77rE',
        '나를 부르신 그 사랑에 응답하며 나아가네',
        ['헌신·결단', '믿음·선포']
      ),
      ytSong(
        'fia',
        '피아워십',
        '3',
        '나의 예수님 (My Jesus)',
        'E',
        72,
        '3BdLmExZsus',
        '나의 예수님 주님만이 나의 전부 되시네',
        ['십자가·구원', '경배·임재']
      ),
      ytSong(
        'fia',
        '피아워십',
        '4',
        '주를 향한 나의 예배 (정규 5집)',
        'A',
        74,
        'vo2CEa1CHIQ',
        '정규 5집 타이틀 라이브 워십 버전',
        ['경배·임재', '헌신·결단']
      ),
      ytSong(
        'fia',
        '피아워십',
        '5',
        'Call to Worship (피아워십 실황)',
        'G',
        74,
        'GTr5p7kbukU',
        '예배의 부르심 앞에 온 마음 다해 찬양하네',
        ['경배·임재', '기쁨·선포']
      ),
    ],
  },
  {
    id: 'yeram',
    name: '예람워십',
    englishName: 'YERAM WORSHIP',
    tagline: '모든 걸음 되시네 · 진솔한 고백과 따뜻한 라이브 워십',
    handle: '@yeramworship',
    channelUrl: 'https://www.youtube.com/@yeramworship',
    accent: '#0d9488',
    songs: [
      ytSong(
        'yeram',
        '예람워십',
        '1',
        "모든 걸음 되시네 (You'll Never Walk Alone)",
        'G',
        74,
        'uJzy5Yw89Co',
        '나의 모든 걸음 되시네 주님 나와 동행하시네',
        ['동행·인도', '위로·회복']
      ),
      ytSong(
        'yeram',
        '예람워십',
        '2',
        '모든 걸음 되시네 / 주 품에 (Live)',
        'G',
        72,
        '_8AgjhoBiV8',
        '거친 파도 날 향해 와도 주와 함께 날아오르리',
        ['위로·회복', '동행·인도']
      ),
      ytSong(
        'yeram',
        '예람워십',
        '3',
        '혼자 걷지 않을 거예요',
        'Eb',
        70,
        'FDiBAFXbx_w',
        '두려운 길 앞에서도 나는 혼자 걷지 않을 거예요',
        ['위로·회복', '은혜·감사']
      ),
      ytSong(
        'yeram',
        '예람워십',
        '4',
        '예수 하나님의 공의 / 그 크신 하나님의 사랑',
        'A',
        74,
        'ZF2RYVWWtRA',
        '예수 하나님의 공의 하늘의 영광 버리고',
        ['십자가·구원', '경배·임재']
      ),
    ],
  },
  {
    id: 'welove',
    name: '위러브',
    englishName: 'WELOVE CREATIVE TEAM',
    tagline: '입례 · 시간을 뚫고 · 청년 세대의 시선으로 고백하는 예배',
    handle: '@WELOVECREATIVETEAM',
    channelUrl: 'https://www.youtube.com/@WELOVECREATIVETEAM',
    accent: '#2563eb',
    songs: [
      ytSong(
        'welove',
        '위러브',
        '1',
        '입례 (Purest Praise)',
        'E',
        72,
        '6Xdy8I6aGpg',
        '가장 순결한 찬양 주 앞에 올려드리네',
        ['경배·임재', '헌신·결단']
      ),
      ytSong(
        'welove',
        '위러브',
        '2',
        '빛나는 유산 (시편 16편)',
        'G',
        74,
        '7-v66Wn3fQE',
        '주는 나의 기업이요 나의 잔의 소득이시니',
        ['은혜·감사', '말씀·소망']
      ),
      ytSong(
        'welove',
        '위러브',
        '3',
        '시간을 뚫고',
        'E',
        72,
        'xFhon8bJvT4',
        '시간을 뚫고 이 땅 가운데 오신 주 사랑',
        ['십자가·구원', '경배·임재']
      ),
      ytSong(
        'welove',
        '위러브',
        '4',
        '공감하시네',
        'E',
        68,
        'Lbr0X2zsQTU',
        '문득 외로움 밀려올 때에 주님 내 아픔 공감하시네',
        ['위로·회복', '동행·인도']
      ),
    ],
  },
  {
    id: 'jus',
    name: '제이어스',
    englishName: 'J-US MINISTRY',
    tagline: 'Born Again · River of Life · 강렬한 사운드와 선포 워십',
    handle: '@JUSministry',
    channelUrl: 'https://www.youtube.com/@JUSministry',
    accent: '#4f46e5',
    songs: [
      ytSong(
        'jus',
        '제이어스',
        '1',
        'River of Life (Presence)',
        'A',
        122,
        'pBhi7ZfXiRs',
        '생명의 강물이 우리 안에 넘쳐흐르네',
        ['기쁨·선포', '기도·성령']
      ),
      ytSong(
        'jus',
        '제이어스',
        '2',
        'JESUS (ARISE, Shine)',
        'E',
        74,
        'NncLaRiU-b4',
        '일어나 빛을 발하라 주의 영광 네 위에 임하였느니라',
        ['믿음·선포', '경배·임재']
      ),
      ytSong(
        'jus',
        '제이어스',
        '3',
        'This Is a Move',
        'A',
        76,
        'HwngP9qSths',
        '산들은 움직이고 견고한 진 무너지네 기적이 일어나네',
        ['기도·성령', '믿음·선포']
      ),
      ytSong(
        'jus',
        '제이어스',
        '4',
        'Born Again',
        'G',
        118,
        'LsZb5DEZCe8',
        '십자가의 능력으로 나는 다시 태어났네',
        ['기쁨·선포', '십자가·구원']
      ),
      ytSong(
        'jus',
        '제이어스',
        '5',
        '십자가 (The Cross)',
        'E',
        72,
        'rJi0wNooA2Q',
        '그 십자가 나를 살렸네 변치 않는 주의 사랑',
        ['십자가·구원', '경배·임재']
      ),
    ],
  },
  {
    id: 'teamluke',
    name: '팀룩워십',
    englishName: 'TEAM LUKE WORSHIP',
    tagline: '함께 지어져 가네 · 활기차고 은혜로운 공동체 찬양',
    handle: '@teamlukeworship',
    channelUrl: 'https://www.youtube.com/@teamlukeworship',
    accent: '#059669',
    songs: [
      ytSong(
        'teamluke',
        '팀룩워십',
        '1',
        "There Is Joy In My Father's House",
        'G',
        120,
        'pC_Xt_KRQk0',
        '아버지 집에는 기쁨이 넘치네 함께 춤추며 찬양해',
        ['기쁨·선포', '은혜·감사']
      ),
      ytSong(
        'teamluke',
        '팀룩워십',
        '2',
        '주와 함께 걸어가네 (Walking With The Lord)',
        'D',
        116,
        '8tNNAsa2S1U',
        '오늘도 주와 함께 기쁨으로 걸어가네',
        ['동행·인도', '기쁨·선포']
      ),
      ytSong(
        'teamluke',
        '팀룩워십',
        '3',
        '함께 지어져 가네',
        'A',
        74,
        '4MCJi1HWfTc',
        '주 안에서 우리가 함께 지어져 가네',
        ['축복·파송', '헌신·결단']
      ),
      ytSong(
        'teamluke',
        '팀룩워십',
        '4',
        "Pour Out the Lord's Holy Spirit",
        'E',
        74,
        '57zGAAPn9Zw',
        '주의 성령을 이 땅 위에 부어주소서',
        ['기도·성령', '경배·임재']
      ),
    ],
  },
  {
    id: 'anointing',
    name: '어노인팅',
    englishName: 'ANOINTING',
    tagline: '목요예배 · 회중과 함께 호흡하는 깊이 있는 회중찬양',
    handle: '@anointingworship',
    channelUrl: 'https://www.youtube.com/@anointingworship',
    accent: '#d97706',
    songs: [
      ytSong(
        'anointing',
        '어노인팅',
        '1',
        '영원한 약속 우리 안에 (The Eternal Promise Within)',
        'G',
        74,
        'DTnyVJ6QmXU',
        '영원한 약속 우리 안에 살아 역사하시는 주님',
        ['경배·임재', '믿음·선포']
      ),
      ytSong(
        'anointing',
        '어노인팅',
        '2',
        '나는 예배자입니다 / 소원',
        'F',
        72,
        'HHupVXtnjRs',
        '나는 하나님을 예배하는 예배자입니다 내가 서 있는 곳 어디서나',
        ['경배·임재', '헌신·결단']
      ),
      ytSong(
        'anointing',
        '어노인팅',
        '3',
        '온 땅의 주인 (Who Am I)',
        'E',
        76,
        'wFooiln1gIc',
        '온 땅의 주인 되신 주님이 내 이름 아시며 상한 맘 돌보네',
        ['위로·회복', '은혜·감사']
      ),
      ytSong(
        'anointing',
        '어노인팅',
        '4',
        '기뻐하며 왕께',
        'G',
        122,
        'D0nnfalDe_A',
        '기뻐하며 왕께 노래 부르리 소리 높여 할렐루야 부르리',
        ['기쁨·선포', '경배·임재']
      ),
      ytSong(
        'anointing',
        '어노인팅',
        '5',
        '왕 되신 주께 (Forever)',
        'G',
        118,
        'k7kOdzipyjM',
        '여호와께 감사하라 그의 인자하심 영원함이라',
        ['은혜·감사', '기쁨·선포']
      ),
    ],
  },
]

export function getPopularTeamById(teamId) {
  return POPULAR_WORSHIP_TEAMS.find((t) => t.id === teamId) || POPULAR_WORSHIP_TEAMS[0]
}

export function getAllPopularTeamSongs() {
  return POPULAR_WORSHIP_TEAMS.flatMap((team) => team.songs)
}

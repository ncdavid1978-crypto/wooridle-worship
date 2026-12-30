import { WORSHIP_CATALOG } from '../src/data/worshipCatalog.js'
import { FULL_WORSHIP_SONG_INDEX } from '../src/data/worshipSongIndex.js'
import { RECOMMENDED_WORSHIP_SONGS } from '../src/data/recommendedWorshipSongs.js'
import { POPULAR_WORSHIP_TEAMS } from '../src/data/popularWorshipTeams.js'
import { RECENT_PRAISE_CONTIS } from '../src/data/recentPraiseContis.js'

// Korean Hangul postposition helper (을/를, 은/는, 이/가, 과/와, 으로/로)
export function attachJosa(word, consonantJosa = '을', vowelJosa = '를') {
  const s = String(word || '').trim()
  if (!s) return ''
  const lastChar = s.charCodeAt(s.length - 1)
  if (lastChar >= 0xac00 && lastChar <= 0xd7a3) {
    const jong = (lastChar - 0xac00) % 28
    const hasBatchim = jong !== 0
    if (consonantJosa === '으로' && vowelJosa === '로') {
      return `${s}${hasBatchim && jong !== 8 ? '으로' : '로'}`
    }
    return `${s}${hasBatchim ? consonantJosa : vowelJosa}`
  }
  return `${s}${consonantJosa}`
}

export function normalizeTitleKey(title = '') {
  return String(title || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9가-힣]/g, '')
}

function tempoFromBpm(bpm) {
  const n = Number(bpm || 80)
  if (n >= 106) return '빠름'
  if (n <= 76) return '느림'
  return '보통'
}

function extractHymnNumber(text = '') {
  const m = String(text || '').match(/(?:새?찬송가|찬)\s*(\d{1,3})\s*장?/)
  return m ? Number(m[1]) : null
}

function classifyCategory({ title = '', artist = '', category = '', themes = [], tags = [] }) {
  const joined = [title, artist, category, ...themes, ...tags].join(' ')
  if (/찬송가|새찬송가|찬송가·고전|전통\s*성가/.test(joined) || extractHymnNumber(artist) || extractHymnNumber(category)) {
    return '찬송가'
  }
  if (/복음성가|경배와찬양|찬미워십|소리엘|유은성|박성호|조성은|동방현주|하니/.test(joined)) {
    return '복음성가'
  }
  return 'CCM'
}

// Curated recent/modern Korean worship songs with rich metadata & lyric hooks
const CURATED_RECENT_SONGS = [
  {
    title: '은혜',
    category: 'CCM',
    source: '손경민',
    key: 'G',
    bpm: 68,
    isRecent: true,
    fitRole: '응답/마무리',
    tags: ['은혜', '감사', '삶', '구원', '사랑', '고백', '헌신', '결단'],
    lyricHook: '내가 누려왔던 모든 것이 당연한 것이 아니라 주님의 은혜였음을 고백',
    reason: '일상의 모든 호흡과 걸음이 하나님의 은혜임을 깊이 되새기게 하는 최신 애창곡입니다.',
  },
  {
    title: '광야를 지나며',
    category: 'CCM',
    source: '히즈윌(HisWill)',
    key: 'Eb',
    bpm: 66,
    isRecent: true,
    fitRole: '고백/결단',
    tags: ['광야', '고난', '인내', '동행', '연단', '소망', '위로', '믿음', '인도'],
    lyricHook: '아무것도 보이지 않는 광야 한복판에서도 주님이 나를 빚고 계신다는 고백',
    reason: '고난과 기다림의 시간을 해석해 주는 말씀에 깊은 위로를 더합니다.',
  },
  {
    title: '시간을 뚫고',
    category: 'CCM',
    source: '위러브(WELOVE)',
    key: 'G',
    bpm: 126,
    isRecent: true,
    fitRole: '경배/열기',
    tags: ['사랑', '십자가', '예수', '부활', '영원', '구원', '복음', '기쁨', '승리', '은혜'],
    lyricHook: '시간을 뚫고 우리에게 찾아오신 하나님의 변함없는 사랑을 경쾌하게 선포',
    reason: '생동감 있는 사운드로 복음의 감격과 부활의 승리를 선포하기 좋습니다.',
  },
  {
    title: '공감하시네',
    category: 'CCM',
    source: '위러브(WELOVE)',
    key: 'C',
    bpm: 78,
    isRecent: true,
    fitRole: '고백/결단',
    tags: ['위로', '아픔', '눈물', '공감', '사랑', '쉼', '치유', '회복', '동행', '평안'],
    lyricHook: '우리의 아픔과 눈물을 외면하지 않고 함께 아파하며 안아주시는 주님을 노래',
    reason: '상처와 연약함을 품으시는 주님의 마음을 전하는 설교와 깊이 어우러집니다.',
  },
  {
    title: '여호와께 돌아가자 (Love Never Fails)',
    category: 'CCM',
    source: '제이어스(J-US)',
    key: 'A',
    bpm: 84,
    isRecent: true,
    fitRole: '고백/결단',
    tags: ['회개', '회복', '사랑', '돌아감', '용서', '은혜', '언약', '결단', '헌신'],
    lyricHook: '우리를 향한 하나님의 사랑은 결코 실패하지 않으니 주께 돌아가자는 고백',
    reason: '회개와 회복, 하나님의 변함없는 언약적 사랑을 선포하는 대표 최신 찬양입니다.',
  },
  {
    title: '원하고 바라고 기도합니다',
    category: 'CCM',
    source: '찬미워십',
    key: 'G',
    bpm: 72,
    isRecent: true,
    fitRole: '응답/마무리',
    tags: ['기도', '소망', '사명', '순종', '꿈', '믿음', '결단', '헌신', '미래', '인도'],
    lyricHook: '세상의 길이 아니라 하나님의 꿈과 뜻을 따라 살아가겠다는 진실한 기도',
    reason: '설교 후 삶의 방향을 주님께 다시 맞추는 결단의 시간에 많이 불리는 최신곡입니다.',
  },
  {
    title: '감사함으로',
    category: 'CCM',
    source: '팀룩워십 / 마커스워십',
    key: 'G',
    bpm: 122,
    isRecent: true,
    fitRole: '경배/열기',
    tags: ['감사', '찬양', '기쁨', '승리', '은혜', '영광', '예배', '소망'],
    lyricHook: '어떤 상황에도 감사함으로 주의 문에 들어가 찬양하겠다는 힘찬 선포',
    reason: '밝고 경쾌한 리듬으로 회중과 함께 감사의 고백을 올리기 좋습니다.',
  },
  {
    title: '주가 일하시네',
    category: 'CCM',
    source: '김브라이언 / 위러브',
    key: 'G',
    bpm: 122,
    isRecent: true,
    fitRole: '경배/열기',
    tags: ['신뢰', '약속', '믿음', '기쁨', '소망', '일하심', '인도', '합력', '선', '승리'],
    lyricHook: '날이 저물어 갈 때도 멈추지 않고 일하시는 하나님을 신뢰하는 찬양',
    reason: '리드미컬하고 밝은 에너지로 하나님의 신실하심을 함께 선포하기 좋습니다.',
  },
  {
    title: '그 사랑이 내려와',
    category: 'CCM',
    source: '위러브(WELOVE)',
    key: 'D',
    bpm: 118,
    isRecent: true,
    fitRole: '경배/열기',
    tags: ['사랑', '자유', '성령', '기쁨', '은혜', '회복', '십자가', '생명'],
    lyricHook: '하늘로부터 부어지는 주님의 사랑이 우리를 새롭게 일으킨다는 찬양',
    reason: '복음의 자유와 사랑을 밝고 힘 있게 선포하는 최신 예배곡입니다.',
  },
  {
    title: '주의 손에 나의 손을 포개고',
    category: '복음성가',
    source: '유은성',
    key: 'G',
    bpm: 70,
    isRecent: true,
    fitRole: '응답/마무리',
    tags: ['동행', '손', '순종', '믿음', '위로', '인도', '결단', '헌신', '평안', '목자'],
    lyricHook: '주의 손에 내 손을 포개어 주님 가시는 길 끝까지 함께 걷겠다는 고백',
    reason: '주님과 발맞추어 동행하겠다는 따뜻한 결단을 담기 좋은 최신 복음성가입니다.',
  },
  {
    title: '행복',
    category: '복음성가',
    source: '하니(최인혁 작사)',
    key: 'D',
    bpm: 84,
    isRecent: true,
    fitRole: '응답/마무리',
    tags: ['기쁨', '행복', '은혜', '구원', '감사', '예수', '자녀', '평안', '복음', '사랑'],
    lyricHook: '예수님과 함께 동행하는 삶 자체가 가장 큰 행복임을 고백하는 찬양',
    reason: '세대 구분 없이 누구나 쉽게 따라 부르며 복음의 기쁨을 누릴 수 있습니다.',
  },
  {
    title: '나의 모습 나의 소유',
    category: '복음성가',
    source: '어노인팅 / 복음성가',
    key: 'G',
    bpm: 74,
    isRecent: true,
    fitRole: '고백/결단',
    tags: ['헌신', '결단', '순종', '예배', '드림', '사랑', '자유', '십자가'],
    lyricHook: '나의 모든 모습과 소유를 주님께 아낌없이 드리겠다는 헌신의 고백',
    reason: '설교 후 자신을 온전히 주님께 드리는 결단 찬양으로 적합합니다.',
  },
  {
    title: '꽃들도',
    category: 'CCM',
    source: '마커스워십 / 제이워십',
    key: 'A',
    bpm: 96,
    isRecent: true,
    fitRole: '응답/마무리',
    tags: ['기쁨', '감사', '소망', '부흥', '찬양', '회복', '생명', '사명', '새 힘'],
    lyricHook: '메마른 땅에도 생명의 꽃이 피듯 주님의 나라가 임한다는 소망',
    reason: '회복과 새 소망을 선포하는 말씀 뒤에 힘차게 부르기 좋습니다.',
  },
  {
    title: '하나님 아버지의 마음',
    category: '복음성가',
    source: '유효림 / 복음성가',
    key: 'G',
    bpm: 72,
    isRecent: true,
    fitRole: '고백/결단',
    tags: ['아버지', '사랑', '자녀', '눈물', '위로', '은혜', '용서', '회복', '긍휼'],
    lyricHook: '우리를 향한 하나님 아버지의 애틋한 사랑과 눈물을 묵상하는 고백',
    reason: '하나님의 무조건적인 사랑과 용서를 깊이 묵상하게 합니다.',
  },
]

// Curated diverse 새찬송가 entries across all major theological themes
const CURATED_HYMNS = [
  { title: '달고 오묘한 그 말씀', source: '새찬송가 200장', key: 'G', bpm: 92, fitRole: '말씀 전', tags: ['말씀', '성경', '진리', '생명', '빛', '등불', '지혜', '교훈'], lyricHook: '생명의 말씀이 우리 길의 빛이 되고 영혼을 새롭게 한다는 고백' },
  { title: '성령이여 강림하사', source: '새찬송가 190장', key: 'F', bpm: 72, fitRole: '고백/결단', tags: ['성령', '임재', '바람', '불', '기도', '은혜', '충만', '회복', '변화'], lyricHook: '성령께서 임하셔서 메마른 심령을 새롭게 채워주시길 구하는 기도' },
  { title: '내 기도하는 그 시간', source: '새찬송가 364장', key: 'D', bpm: 72, fitRole: '고백/결단', tags: ['기도', '간구', '위로', '시험', '염려', '아픔', '동행', '응답'], lyricHook: '세상 근심을 내려놓고 주님 앞에 무릎 꿇는 기도의 시간' },
  { title: '선한 목자 되신 우리 주', source: '새찬송가 569장', key: 'D', bpm: 88, fitRole: '고백/결단', tags: ['목자', '양', '푸른 초장', '인도', '돌봄', '보호', '쉼', '사랑'], lyricHook: '선한 목자이신 주님이 양 떼를 푸른 초장으로 인도하신다는 고백' },
  { title: '주와 같이 길 가는 것', source: '새찬송가 430장', key: 'Eb', bpm: 96, fitRole: '응답/마무리', tags: ['동행', '발걸음', '순종', '길', '제자', '일상', '평안', '기쁨', '믿음'], lyricHook: '주님과 한 걸음씩 발맞추어 매일의 길을 걸어가겠다는 소박한 결단' },
  { title: '내 주는 강한 성이요', source: '새찬송가 585장', key: 'C', bpm: 96, fitRole: '경배/열기', tags: ['믿음', '반석', '승리', '보호', '피난처', '용기', '자유', '소망'], lyricHook: '어둠과 환난 속에서도 흔들리지 않는 요새 되신 하나님을 선포' },
  { title: '갈보리 산 위에', source: '새찬송가 150장', key: 'Bb', bpm: 76, fitRole: '고백/결단', tags: ['십자가', '고난', '보혈', '대속', '사랑', '예수', '죽음', '희생'], lyricHook: '거친 십자가를 사랑하고 끝까지 붙들겠다는 경건한 결단' },
  { title: '나의 죄를 씻기는', source: '새찬송가 252장', key: 'G', bpm: 92, fitRole: '고백/결단', tags: ['회개', '용서', '죄', '보혈', '정결', '피', '구원', '회복'], lyricHook: '오직 예수의 보혈만이 우리의 죄를 씻고 정결하게 한다는 고백' },
  { title: '무덤에 머물러', source: '새찬송가 160장', key: 'C', bpm: 112, fitRole: '경배/열기', tags: ['부활', '승리', '생명', '죽음', '소망', '영생', '기쁨', '찬양'], lyricHook: '죽음의 권세를 깨뜨리고 부활하신 예수 그리스도의 승리를 선포' },
  { title: '주 예수보다 더 귀한 것은 없네', source: '새찬송가 94장', key: 'C', bpm: 74, fitRole: '응답/마무리', tags: ['가치', '예수', '우선순위', '헌신', '결단', '사랑', '믿음'], lyricHook: '세상 부귀와 명예보다 예수 한 분만을 가장 귀히 여기겠다는 고백' },
  { title: '저 높은 곳을 향하여', source: '새찬송가 491장', key: 'Ab', bpm: 96, fitRole: '응답/마무리', tags: ['소망', '천국', '푯대', '믿음', '전진', '새 힘', '독수리', '인내', '하늘'], lyricHook: '어제의 자리에 머물지 않고 하늘의 푯대를 향해 날마다 올라가겠다는 다짐' },
  { title: '감사하는 성도여', source: '새찬송가 589장', key: 'G', bpm: 110, fitRole: '경배/열기', tags: ['감사', '열매', '추수', '축복', '기쁨', '은혜', '찬양'], lyricHook: '모든 좋은 것을 베푸시고 열매 맺게 하신 하나님께 감사드리는 찬송' },
  { title: '나의 갈 길 다 가도록', source: '새찬송가 384장', key: 'Ab', bpm: 74, fitRole: '응답/마무리', tags: ['인도', '길', '신뢰', '염려', '광야', '반석', '동행', '평안', '합력하여 선'], lyricHook: '광야 같은 인생길에서도 주님이 선한 길로 인도하심을 신뢰하는 고백' },
  { title: '하나님의 진리 등대', source: '새찬송가 510장', key: 'Bb', bpm: 96, fitRole: '응답/마무리', tags: ['빛', '어둠', '이웃', '사랑', '선교', '증인', '소금', '세상', '섬김'], lyricHook: '어두운 세상 속에서 주님의 작은 등불이 되어 빛을 비추겠다는 결단' },
  { title: '구주 예수 의지함이', source: '새찬송가 542장', key: 'Ab', bpm: 88, fitRole: '고백/결단', tags: ['의지', '신뢰', '믿음', '약속', '말씀', '순종', '기쁨', '확신', '평안'], lyricHook: '주의 약속을 믿고 의지할 때 얻는 참된 기쁨과 확신을 노래' },
  { title: '내 주 하나님 넓고 큰 은혜는', source: '새찬송가 302장', key: 'D', bpm: 92, fitRole: '경배/열기', tags: ['은혜', '바다', '넓음', '사랑', '자비', '구원', '용서', '포용'], lyricHook: '저 큰 바다보다 넓고 깊은 하나님의 은혜와 사랑을 노래' },
  { title: '주의 뜻을 이루소서', source: '새찬송가 425장', key: 'Eb', bpm: 74, fitRole: '고백/결단', tags: ['순종', '결단', '헌신', '기도', '뜻', '변화', '겸손', '성령', '사명'], lyricHook: '주님의 손에 나를 맡겨 뜻대로 빚어달라는 겸손한 기도' },
  { title: '부름 받아 나선 이 몸', source: '새찬송가 323장', key: 'F', bpm: 96, fitRole: '응답/마무리', tags: ['사명', '부르심', '선교', '헌신', '섬김', '전도', '복음', '순종', '결단'], lyricHook: '어디든지 부르시는 곳으로 기꺼이 나아가겠다는 헌신의 찬송' },
  { title: '주의 친절한 팔에 안기세', source: '새찬송가 405장', key: 'C', bpm: 92, fitRole: '응답/마무리', tags: ['쉼', '평안', '위로', '안식', '두려움', '인도', '보호'], lyricHook: '주님의 친절한 팔에 안길 때 참된 쉼과 평안을 누린다는 고백' },
  { title: '내 영혼이 은총 입어', source: '새찬송가 438장', key: 'G', bpm: 112, fitRole: '경배/열기', tags: ['은혜', '은총', '기쁨', '자유', '천국', '동행', '구원', '감사', '평안'], lyricHook: '주님이 계신 곳 어디나 하늘나라가 된다는 기쁨의 찬송' },
  { title: '내 평생에 가는 길', source: '새찬송가 413장', key: 'C', bpm: 76, fitRole: '응답/마무리', tags: ['평안', '고난', '위로', '믿음', '소망', '풍랑', '영혼', '안식', '쉼'], lyricHook: '어떤 형편과 풍랑 속에서도 내 영혼은 평안하다는 신앙 고백' },
  { title: '나 같은 죄인 살리신', source: '새찬송가 305장', key: 'G', bpm: 72, fitRole: '고백/결단', tags: ['은혜', '구원', '죄', '용서', '자비', '믿음'], lyricHook: '놀라운 은혜로 생명과 빛을 얻었다는 고백' },
  { title: '주 하나님 지으신 모든 세계', source: '새찬송가 79장', key: 'Bb', bpm: 88, fitRole: '경배/열기', tags: ['창조', '찬양', '영광', '경배', '능력', '하늘', '기쁨', '감사'], lyricHook: '만물을 지으신 주님의 크심을 높이며 찬양하는 내용' },
  { title: '예수를 나의 구주 삼고', source: '새찬송가 288장', key: 'D', bpm: 92, fitRole: '경배/열기', tags: ['구주', '성령', '찬송', '구원', '기쁨', '확신', '은혜', '자유'], lyricHook: '성령과 피로 거듭난 기쁨으로 주님을 평생 찬송하겠다는 고백' },
  { title: '내 주를 가까이 하게 함은', source: '새찬송가 338장', key: 'G', bpm: 72, fitRole: '말씀 전', tags: ['십자가', '고난', '동행', '친밀', '기도', '위로'], lyricHook: '십자가와 고난의 자리에서도 주님께 더 가까이 나아가겠다는 고백' },
  { title: '죄에서 자유를 얻게 함은', source: '새찬송가 268장', key: 'Ab', bpm: 116, fitRole: '경배/열기', tags: ['자유', '보혈', '회개', '용서', '승리', '기쁨', '생명'], lyricHook: '보혈의 능력으로 죄에서 온전한 자유를 얻었음을 힘차게 선포' },
  { title: '아 하나님의 은혜로', source: '새찬송가 310장', key: 'Eb', bpm: 88, fitRole: '응답/마무리', tags: ['은혜', '믿음', '신뢰', '확신', '맡김', '구원', '인도'], lyricHook: '다 알 수 없어도 주님이 끝까지 지키신다는 확신의 찬송' },
  { title: '사랑의 하나님', source: '새찬송가 220장 / 성도의 교제', key: 'G', bpm: 90, fitRole: '응답/마무리', tags: ['사랑', '공동체', '교회', '형제', '화평', '연합'], lyricHook: '하나님의 사랑 안에서 하나 되어 서로를 사랑하자는 찬송' },
]

let CACHED_CATALOG_INDEX = null

export function getCatalogSearchIndex() {
  if (CACHED_CATALOG_INDEX) return CACHED_CATALOG_INDEX

  const map = new Map()
  const upsert = (entry) => {
    const k = normalizeTitleKey(entry.title)
    if (!k) return
    const existing = map.get(k)
    if (!existing) {
      map.set(k, {
        title: String(entry.title || '').trim(),
        category: entry.category || 'CCM',
        source: String(entry.source || entry.artist || '워십북 악보').trim(),
        key: String(entry.key || 'G').trim() || 'G',
        bpm: Number(entry.bpm) || 84,
        tempo: entry.tempo || tempoFromBpm(entry.bpm),
        tags: Array.from(new Set((entry.tags || []).filter(Boolean))),
        lyricHook: String(entry.lyricHook || '').trim(),
        reason: String(entry.reason || '').trim(),
        fitRole: String(entry.fitRole || '').trim(),
        isRecent: Boolean(entry.isRecent),
        inCatalog: true,
        hymnNumber: entry.hymnNumber || extractHymnNumber(entry.source || entry.artist || ''),
      })
      return
    }
    // Merge richer metadata into existing entry
    existing.tags = Array.from(new Set([...existing.tags, ...(entry.tags || []).filter(Boolean)]))
    if (!existing.lyricHook && entry.lyricHook) existing.lyricHook = entry.lyricHook
    if (!existing.reason && entry.reason) existing.reason = entry.reason
    if (!existing.fitRole && entry.fitRole) existing.fitRole = entry.fitRole
    if (entry.isRecent) existing.isRecent = true
    if (entry.hymnNumber && !existing.hymnNumber) existing.hymnNumber = entry.hymnNumber
    if (entry.source && (existing.source === '워십북 악보' || existing.source === '찬양곡')) {
      existing.source = entry.source
    }
    if (entry.category === '찬송가') existing.category = '찬송가'
    else if (entry.category === '복음성가' && existing.category !== '찬송가') existing.category = '복음성가'
  }

  // 1. Curated Hymns & Curated Recent Songs (richest lyricHooks & tags)
  CURATED_HYMNS.forEach((h) =>
    upsert({ ...h, category: '찬송가', tempo: tempoFromBpm(h.bpm), isRecent: false })
  )
  CURATED_RECENT_SONGS.forEach((s) => upsert({ ...s, tempo: tempoFromBpm(s.bpm) }))

  // 2. WORSHIP_CATALOG (full digital sheets with lyrics)
  for (const s of WORSHIP_CATALOG) {
    const lyricLines = Array.isArray(s.sections)
      ? s.sections
          .flatMap((sec) => (sec.measures || []).map((m) => m.lyrics || ''))
          .filter(Boolean)
          .slice(0, 6)
          .join(' ')
      : ''
    const cat = classifyCategory({ title: s.title, artist: s.artist, category: s.category, tags: s.tags || [] })
    upsert({
      title: s.title,
      category: cat,
      source: s.subtitle?.includes('찬송가') ? s.subtitle : s.artist || s.category,
      key: s.originalKey || 'G',
      bpm: s.bpm || 80,
      tags: [...(s.tags || []), ...(String(s.category || '').split(/[·\s]+/))],
      lyricHook: lyricLines,
      isRecent: Boolean(s.isRecent),
    })
  }

  // 3. RECOMMENDED_WORSHIP_SONGS (101 curated songs with themes + lyricHook)
  for (const s of RECOMMENDED_WORSHIP_SONGS) {
    const cat = classifyCategory({ title: s.title, artist: s.artist, themes: s.themes || [] })
    upsert({
      title: s.title,
      category: cat,
      source: s.artist || '추천 선곡집',
      key: s.key || 'G',
      bpm: s.bpm || 82,
      tags: s.themes || [],
      lyricHook: s.lyricHook || '',
      isRecent: /위러브|제이어스|아이자야|팀룩|피아|기프티드|히즈윌|손경민|찬미워십/.test(s.artist || ''),
    })
  }

  // 4. POPULAR_WORSHIP_TEAMS
  for (const team of POPULAR_WORSHIP_TEAMS) {
    for (const s of team.songs || []) {
      upsert({
        title: s.title,
        category: classifyCategory({ title: s.title, artist: team.name, tags: [s.theme || ''] }),
        source: team.name,
        key: s.key || 'G',
        bpm: s.bpm || 84,
        tags: [team.name, s.theme || '', ...(team.tags || [])],
        lyricHook: s.lyricHook || '',
        isRecent: Boolean(s.isNew || /위러브|제이어스|아이자야|피아|팀룩/.test(team.name)),
      })
    }
  }

  // 5. RECENT_PRAISE_CONTIS (verified real live worship contis)
  for (const conti of RECENT_PRAISE_CONTIS) {
    for (const s of conti.songs || []) {
      const parsedKey = s.key ? String(s.key).split(/[–-]/)[0].trim() : ''
      upsert({
        title: s.title,
        category: classifyCategory({ title: s.title, artist: conti.team || '', tags: [s.section || ''] }),
        source: conti.team || '예배실황',
        key: parsedKey || 'G',
        bpm: 84,
        tags: [conti.team || '', s.section || '', conti.sermon?.passage || ''].filter(Boolean),
        lyricHook: '',
        fitRole: s.section || '',
        isRecent: /마커스|어노인팅|예수전도단|피아워십|팀룩워십/.test(conti.team || ''),
      })
    }
  }

  // 6. FULL_WORSHIP_SONG_INDEX (1,993+ song titles with key + recent marker ★)
  for (const s of FULL_WORSHIP_SONG_INDEX) {
    const isStarRecent = Boolean(s.isRecent || String(s.rawTitle || '').includes('★'))
    upsert({
      title: s.title,
      category: classifyCategory({ title: s.title, artist: s.artist || '', tags: s.tags || [] }),
      source: s.artist || '워십북 선곡집',
      key: s.key || 'G',
      bpm: s.bpm || 84,
      tags: s.tags || [],
      isRecent: isStarRecent,
    })
  }

  CACHED_CATALOG_INDEX = Array.from(map.values())
  return CACHED_CATALOG_INDEX
}

// Specific Bible Passage -> Theological Theme Mapping (NO unrelated Bible book expansion!)
const BIBLE_PASSAGE_RULES = [
  {
    re: /로마서\s*8\s*장|롬\s*8(?:\s*장|\s*:)/i,
    label: '로마서 8장',
    themes: ['성령', '생명', '자유', '소망', '합력하여 선', '사랑', '양자', '승리'],
  },
  {
    re: /시편\s*23\s*편?|시\s*23(?:\s*편|\s*:)/i,
    label: '시편 23편',
    themes: ['목자', '인도', '푸른 초장', '쉼', '안식', '보호', '동행'],
  },
  {
    re: /요한복음\s*3\s*(?:장\s*)?16|요\s*3\s*:\s*16/i,
    label: '요한복음 3:16',
    themes: ['사랑', '독생자', '믿음', '영생', '십자가', '구원', '복음'],
  },
  {
    re: /이사야\s*40\s*(?:장\s*)?31|사\s*40\s*:\s*31|이사야\s*40\s*장/i,
    label: '이사야 40:31',
    themes: ['소망', '새 힘', '독수리', '앙망', '인내', '위로', '믿음'],
  },
  {
    re: /마태복음\s*11\s*(?:장\s*)?28|마\s*11\s*:\s*28/i,
    label: '마태복음 11:28',
    themes: ['쉼', '평안', '위로', '안식', '수고', '온유'],
  },
  {
    re: /사도행전\s*20\s*장|행\s*20(?:\s*장|\s*:)/i,
    label: '사도행전 20장',
    themes: ['사명', '은혜', '복음', '헌신', '결단', '파송', '달려갈 길', '증인'],
  },
  {
    re: /시편\s*139\s*편?|시\s*139(?:\s*편|\s*:)/i,
    label: '시편 139편',
    themes: ['임재', '동행', '창조', '인도', '사랑', '고백', '빛'],
  },
  {
    re: /여호수아\s*1\s*장|수\s*1(?:\s*장|\s*:)/i,
    label: '여호수아 1장',
    themes: ['강하고 담대', '말씀', '동행', '믿음', '승리', '결단', '사명'],
  },
  {
    re: /시편\s*119\s*편?|시\s*119/i,
    label: '시편 119편',
    themes: ['말씀', '진리', '등불', '빛', '교훈', '지혜'],
  },
  {
    re: /사도행전\s*2\s*장|행\s*2(?:\s*장|\s*:)/i,
    label: '사도행전 2장',
    themes: ['성령', '임재', '바람', '불', '충만', '증인', '사명'],
  },
  {
    re: /고린도전서\s*15\s*장|고전\s*15/i,
    label: '고린도전서 15장',
    themes: ['부활', '승리', '생명', '소망', '영생', '복음'],
  },
  {
    re: /빌립보서\s*4\s*장|빌\s*4(?:\s*장|\s*:)/i,
    label: '빌립보서 4장',
    themes: ['기쁨', '감사', '기도', '평안', '염려', '능력'],
  },
  {
    re: /요한복음\s*15\s*장|요\s*15(?:\s*장|\s*:)/i,
    label: '요한복음 15장',
    themes: ['포도나무', '열매', '사랑', '거함', '기쁨', '순종'],
  },
]

// Purely thematic synonyms (NEVER Bible book names!)
const THEME_SYNONYMS = {
  은혜: ['은총', '선물', '자비', '긍휼', '값없이', '구원'],
  목자: ['양', '푸른 초장', '물가', '인도', '돌봄'],
  십자가: ['보혈', '피', '대속', '갈보리', '죽음', '고난', '희생'],
  성령: ['임재', '기름', '바람', '불', '보혜사', '충만', '생명'],
  기도: ['간구', '부르짖', '무릎', '응답', '중보', '앙망'],
  말씀: ['성경', '진리', '등불', '빛', '교훈', '지혜'],
  부활: ['생명', '승리', '무덤', '영생', '소망'],
  회개: ['용서', '죄', '정결', '회복', '돌아감', '고백'],
  용서: ['회개', '긍휼', '보혈', '회복', '자비', '죄'],
  치유: ['회복', '위로', '눈물', '공감', '아픔', '상처', '고침'],
  헌신: ['결단', '순종', '드림', '사명', '부르심', '제자'],
  결단: ['헌신', '순종', '고백', '응답', '다짐', '사명'],
  파송: ['선교', '증인', '세상', '빛', '전도', '사명', '보내심'],
  사명: ['부르심', '선교', '전도', '증인', '제자', '파송', '섬김', '헌신', '결단'],
  평안: ['위로', '안식', '쉼', '두려움', '염려', '풍랑', '광야'],
  믿음: ['신뢰', '의지', '확신', '반석', '요새', '피난처', '약속'],
  감사: ['열매', '기쁨', '찬양', '찬송', '할렐루야', '축복'],
  소망: ['새 힘', '독수리', '부흥', '하늘', '푯대', '자유'],
  사랑: ['독생자', '영생', '아버지', '공감', '용납', '자녀'],
  고백: ['예배', '경배', '진실', '마음', '친밀', '동행'],
}

const STOP_BOOK_WORDS = new Set([
  '창세기', '출애굽기', '레위기', '민수기', '신명기', '여호수아', '사사기', '룻기',
  '사무엘상', '사무엘하', '열왕기상', '열왕기하', '역대상', '역대하', '에스라', '느헤미야',
  '에스더', '욥기', '시편', '잠언', '전도서', '아가', '이사야', '예레미야', '에스겔',
  '다니엘', '호세아', '요엘', '아모스', '오바댜', '요나', '미가', '나훔', '하박국',
  '스바냐', '학개', '스가랴', '말라기', '마태복음', '마가복음', '누가복음', '요한복음',
  '사도행전', '로마서', '고린도전서', '고린도후서', '갈라디아서', '에베소서', '빌립보서',
  '골로새서', '데살로니가전서', '디모데전서', '히브리서', '야고보서', '베드로전서',
  '요한일서', '요한계시록', '에베소', '로마', '고린도', '빌립보', '갈라디아',
])

export function extractQueryProfile(text = '') {
  const raw = String(text || '').trim()
  const lower = raw.toLowerCase()

  const passageRefs = []
  const mappedThemes = new Set()
  for (const rule of BIBLE_PASSAGE_RULES) {
    if (rule.re.test(raw)) {
      passageRefs.push(rule.label)
      rule.themes.forEach((t) => mappedThemes.add(t))
    }
  }

  // Extract explicit Korean thematic terms present in input
  const inputThemeWords = new Set()
  for (const [root, syns] of Object.entries(THEME_SYNONYMS)) {
    if (lower.includes(root)) {
      inputThemeWords.add(root)
    }
    for (const syn of syns) {
      if (lower.includes(syn.toLowerCase())) {
        inputThemeWords.add(root)
        inputThemeWords.add(syn)
      }
    }
  }

  const expandedThemes = new Set([...mappedThemes, ...inputThemeWords])
  for (const t of Array.from(expandedThemes)) {
    const syns = THEME_SYNONYMS[t]
    if (syns) syns.forEach((s) => expandedThemes.add(s))
  }

  // Clean display keywords: passage themes + direct input themes, NEVER unrelated Bible books
  const displayKeywords = Array.from(
    new Set([...mappedThemes, ...inputThemeWords])
  )
    .filter((k) => k.length >= 2 && !STOP_BOOK_WORDS.has(k))
    .slice(0, 6)

  return {
    raw,
    lower,
    passageRefs,
    mappedThemes: Array.from(mappedThemes),
    inputThemeWords: Array.from(inputThemeWords),
    expandedThemes: Array.from(expandedThemes),
    displayKeywords: displayKeywords.length > 0 ? displayKeywords : ['은혜', '믿음', '동행', '감사'],
  }
}

function hashTextSeed(text) {
  let h = 2166136261
  const s = String(text || '')
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

export function searchCatalogCandidates(text, mode = 'conti', { liveSongs = [], limit = 48 } = {}) {
  const profile = extractQueryProfile(text)
  const seed = hashTextSeed(profile.lower)

  const baseIndex = getCatalogSearchIndex()
  const isFullServiceTitle = (t = '') =>
    /목요예배|화요모임|정기예배|주일예배|금요예배|설교\s*:|LIVE\s*WORSHIP|예배\s*실황|\b\d{4}[_.-]\d{2,4}\b|인도[_:\s]/i.test(
      String(t || '')
    )
  // Merge runtime live songs if available (individual song titles only, never full service streams)
  const extraLive = (Array.isArray(liveSongs) ? liveSongs : [])
    .slice(0, 30)
    .filter((s) => s?.title && !isFullServiceTitle(s.title))
    .map((s) => ({
      title: String(s.title).trim(),
      category: 'CCM',
      source: String(s.teamName || '최신 예배실황').trim(),
      key: String(s.key || 'G').trim(),
      bpm: 84,
      tempo: '보통',
      tags: ['최신곡', s.teamName || ''].filter(Boolean),
      lyricHook: '',
      reason: '최근 한국 예배팀 공식 채널에서 발표된 최신 찬양입니다.',
      fitRole: '경배/열기',
      isRecent: true,
      inCatalog: true,
      hymnNumber: null,
    }))

  const seen = new Set(baseIndex.map((s) => normalizeTitleKey(s.title)))
  const fullPool = [...baseIndex]
  for (const ls of extraLive) {
    const k = normalizeTitleKey(ls.title)
    if (k && !seen.has(k)) {
      seen.add(k)
      fullPool.push(ls)
    }
  }

  const scored = fullPool.map((song, idx) => {
    const titleLower = song.title.toLowerCase()
    const hookLower = (song.lyricHook || '').toLowerCase()
    const tagsLower = (song.tags || []).join(' ').toLowerCase()
    const reasonLower = (song.reason || '').toLowerCase()
    const searchable = `${titleLower} ${hookLower} ${tagsLower} ${reasonLower}`

    let directScore = 0
    for (const kw of [...profile.mappedThemes, ...profile.inputThemeWords]) {
      const kl = kw.toLowerCase()
      if (titleLower.includes(kl)) directScore += 22
      if (hookLower.includes(kl)) directScore += 18
      if (tagsLower.includes(kl)) directScore += 12
    }

    let synScore = 0
    for (const kw of profile.expandedThemes) {
      const kl = kw.toLowerCase()
      if (searchable.includes(kl)) synScore += 5
    }

    // Also reward direct token overlap with user input words (>= 2 chars)
    const inputWords = profile.lower
      .split(/[\s,.\n!?;:'"()]+/)
      .filter((w) => w.length >= 2 && !STOP_BOOK_WORDS.has(w))
      .slice(0, 18)
    for (const w of inputWords) {
      if (searchable.includes(w)) directScore += 9
    }

    const richMetaBoost = (song.lyricHook ? 6 : 0) + (song.reason ? 3 : 0)
    const modeBoost =
      mode === 'closing'
        ? /응답|마무리|고백|결단|헌신/.test(`${song.fitRole} ${tagsLower}`)
          ? 8
          : 0
        : song.tempo === '빠름'
          ? 4
          : 0

    const jitter = ((seed + idx * 17) % 11) * 0.04
    const totalScore = directScore + synScore + richMetaBoost + modeBoost + jitter
    return { song, score: totalScore, directScore }
  })

  scored.sort((a, b) => b.score - a.score)

  // Build balanced candidate pool (~48 songs): Hymns, CCM (classic+recent), Gospel (classic+recent)
  const hymns = scored.filter((e) => e.song.category === '찬송가').slice(0, 16)
  const ccmRecent = scored.filter((e) => e.song.category === 'CCM' && e.song.isRecent).slice(0, 12)
  const ccmOther = scored.filter((e) => e.song.category === 'CCM' && !e.song.isRecent).slice(0, 10)
  const gospelRecent = scored.filter((e) => e.song.category === '복음성가' && e.song.isRecent).slice(0, 6)
  const gospelOther = scored.filter((e) => e.song.category === '복음성가' && !e.song.isRecent).slice(0, 8)

  const combined = [...hymns, ...ccmRecent, ...ccmOther, ...gospelRecent, ...gospelOther]
  const uniqueMap = new Map()
  for (const item of combined) {
    const k = normalizeTitleKey(item.song.title)
    if (!uniqueMap.has(k)) uniqueMap.set(k, item)
  }

  return {
    profile,
    candidates: Array.from(uniqueMap.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((e) => e.song),
    rankedAll: scored.map((e) => e.song),
  }
}

// ============================================================================
// Deep Structured Fallback Meditation & Song-to-Meditation Connection Builders
// ============================================================================

const PASSAGE_MEDITATIONS = {
  '로마서 8장': {
    title: '정죄 없는 자유와 성령의 동행, 합력하여 선을 이루시는 하나님',
    keyVerses: [
      '그러므로 이제 그리스도 예수 안에 있는 자에게는 결코 정죄함이 없나니 (롬 8:1)',
      '하나님을 사랑하는 자 곧 그의 뜻대로 부르심을 입은 자들에게는 모든 것이 합력하여 선을 이루느니라 (롬 8:28)',
    ],
    core: [
      '로마서 8장은 율법과 죄의 굴레 아래 탄식하던 로마서 7장의 절망을 단번에 뒤집으며, 그리스도 예수 안에서 주어진 "결코 정죄함이 없는" 생명의 성령의 법을 선포합니다. 바울은 성령께서 우리를 더 이상 두려워하는 종이 아니라 하나님을 "아바 아버지"라 부르는 양자로 세우셨으며, 말할 수 없는 탄식으로 우리의 연약함을 친히 도우신다고 증언합니다. 현재의 고난은 장차 나타날 영광과 비교할 수 없으며, 눈에 보이는 깨어진 조각들조차 하나님을 사랑하는 자들에게는 결국 그리스도를 닮아가는 선으로 빚어집니다. 어떤 환난이나 깊음이나 다른 어떤 피조물도 우리를 그리스도 예수 안에 있는 하나님의 사랑에서 끊을 수 없다는 복음의 확신이 이 장 전체를 관통합니다.',
    ],
    application: [
      '반복되는 실패와 죄책감 때문에 하나님 앞에서 위축되어 있던 성도들이 자기 정죄에서 벗어나, 십자가로 확정된 자녀의 신분을 다시 붙드는 시간이 되어야 합니다. 당장 이해되지 않는 아픔과 막막한 현실 앞에서도 "하나님이 지금도 선을 빚고 계신다"는 신뢰로 시선을 옮기며, 육신의 염려 대신 성령의 인도하심에 마음을 맡기는 결단이 필요합니다.',
    ],
    worshipBridgeConti: [
      '생명의 성령이 주시는 자유와 승리를 밝게 선포하며 예배의 문을 열고, 고난 속에서도 쉬지 않고 일하시는 하나님에 대한 신뢰의 고백을 거쳐, 끊을 수 없는 주의 사랑 안에 안기는 깊은 기도로 흘러가도록 설계했습니다.',
    ],
    worshipBridgeClosing: [
      '설교가 선포한 정죄 없는 자유와 합력하여 선을 이루시는 약속을 마음 깊이 새기며, 자기 의와 두려움을 내려놓고 하나님의 사랑과 성령의 인도하심에 삶을 맡기는 고백·결단의 찬양으로 마무리합니다.',
    ],
    summary: '그리스도 안의 자유와 성령의 도우심, 모든 것을 합력하여 선을 이루시는 하나님의 끊을 수 없는 사랑을 붙드는 예배입니다.',
  },
  '시편 23편': {
    title: '부족함 없는 선한 목자의 인도, 음침한 골짜기를 지나는 평안',
    keyVerses: [
      '여호와는 나의 목자시니 내게 부족함이 없으리로다 (시 23:1)',
      '내가 사망의 음침한 골짜기로 다닐지라도 해를 두려워하지 않을 것은 주께서 나와 함께 하심이라 (시 23:4)',
    ],
    core: [
      '시편 23편은 다윗이 양을 치던 목자의 눈과 쫓기던 광야의 세월을 통과하며 길어 올린 가장 깊은 신뢰의 고백입니다. "내게 부족함이 없으리로다"라는 선언은 환경이 늘 풍요롭다는 뜻이 아니라, 목자 되신 여호와 자체가 나의 충분함이 되시기에 결핍과 불안에 지배당하지 않는다는 복음적 만족을 뜻합니다. 주님은 지친 양을 푸른 풀밭과 쉴 만한 물 가로 이끌어 영혼을 소생시키실 뿐 아니라, 피할 수 없는 사망의 음침한 골짜기 한복판에서도 주의 지팡이와 막대기로 곁을 떠나지 않으십니다. 결국 목자의 인도는 원수의 목전에서도 상을 차리시는 은혜와 평생토록 따르는 선하심과 인자하심의 확신으로 이어집니다.',
    ],
    application: [
      '끊임없는 비교와 결핍감, 앞날에 대한 염려로 지친 오늘의 성도들이 스스로 인생의 목자가 되려던 힘을 빼고 주님의 음성에 귀를 기울여야 합니다. 지금 어두운 골짜기 같은 시간을 지나고 있다면 상황의 변화만을 구하기보다 "주께서 나와 함께 하심"을 믿음으로 붙들고 다시 걸음을 내딛는 순종이 필요합니다.',
    ],
    worshipBridgeConti: [
      '신실하게 인도하시는 주님을 향한 감사와 기쁨으로 예배를 열어 마음을 풀고, 선한 목자의 음성에 귀 기울이는 온유한 고백을 지나, 주님의 손에 삶을 맡기는 평안한 기도로 이어지게 구성했습니다.',
    ],
    worshipBridgeClosing: [
      '염려와 결핍의 짐을 선한 목자 앞에 내려놓고, 주께서 인도하시는 의의 길과 동행의 약속을 신뢰하며 조용하고 단단하게 화답하는 결단 찬양으로 이어갑니다.',
    ],
    summary: '결핍과 두려움을 넘어 푸른 풀밭과 음침한 골짜기 모두에서 동행하시는 선한 목자 주님을 신뢰하는 예배입니다.',
  },
  '요한복음 3:16': {
    title: '세상을 이처럼 사랑하신 하나님의 선물, 십자가와 영생의 복음',
    keyVerses: [
      '하나님이 세상을 이처럼 사랑하사 독생자를 주셨으니 이는 그를 믿는 자마다 멸망하지 않고 영생을 얻게 하려 하심이라 (요 3:16)',
    ],
    core: [
      '요한복음 3장 16절은 밤중에 예수님을 찾아온 바리새인 니고데모와의 대화 속에서 드러난 복음의 심장입니다. 인간의 도덕적 노력이나 종교적 성취가 아니라, 하나님께서 먼저 죄로 깨어진 세상을 "이처럼" 사랑하셔서 가장 귀한 독생자 예수 그리스도를 내어주신 주도적인 사랑이 구원의 출발점입니다. 이 사랑은 추상적인 감정이 아니라 광야에서 들린 놋뱀처럼 십자가에 높이 달리신 예수님의 자기 내어주심으로 역사 속에 확증되었습니다. 누구든지 자기 의를 버리고 그 아들을 믿음으로 바라볼 때 멸망의 심판을 넘어 하나님과의 영원한 생명 안으로 들어가게 됩니다.',
    ],
    application: [
      '신앙생활이 익숙해질수록 복음의 감격이 무뎌지고 공로 의식이나 무력감에 빠지기 쉽습니다. 오늘 다시 십자가 앞에 서서 내가 자격 있어서가 아니라 오직 하나님의 아낌없는 사랑으로 살려진 존재임을 기억하며, 그 사랑을 이웃과 세상으로 흘려보내는 증인의 삶을 결단해야 합니다.',
    ],
    worshipBridgeConti: [
      '시간을 뚫고 찾아오신 구원의 복음을 힘차게 선포하며 예배를 시작하고, 십자가에서 확증된 독생자의 사랑을 깊이 묵상한 뒤, 받은 구원에 감사와 헌신으로 응답하는 흐름으로 짰습니다.',
    ],
    worshipBridgeClosing: [
      '세상을 이처럼 사랑하신 하나님의 십자가 복음 앞에 겸손히 엎드려, 믿음의 첫사랑을 회복하고 구원의 은혜에 삶으로 응답하는 결단 찬양을 부릅니다.',
    ],
    summary: '독생자를 내어주신 하나님의 주도적인 십자가 사랑과 영생의 선물 앞에 감사와 믿음으로 응답하는 예배입니다.',
  },
  '이사야 40:31': {
    title: '여호와를 앙망하는 자에게 부어주시는 새 힘, 독수리의 날개침',
    keyVerses: [
      '오직 여호와를 앙망하는 자는 새 힘을 얻으리니 독수리가 날개치며 올라감 같을 것이요 (사 40:31)',
    ],
    core: [
      '이사야 40장은 바벨론 포로기의 깊은 절망과 무력감 속에 "내 길은 여호와께 숨겨졌다"며 탄식하는 백성에게 하나님께서 "너희는 위로하라"고 선포하시는 회복의 말씀입니다. 창조주 하나님은 피곤하지 않으시며 곤비하지 않으시고, 소년이라도 피곤하고 장정이라도 넘어지는 인간의 한계 한가운데서 여호와를 앙망하는 자에게 하늘의 새 힘을 공급하십니다. 여기서 "앙망하다"는 수동적인 체념이 아니라, 줄을 단단히 꼬아 묶듯 시선과 소망을 오직 주님께 단단히 매어 두고 기다리는 능동적인 믿음을 뜻합니다. 그 믿음으로 주를 바라볼 때, 역풍마저 상승의 바람으로 삼아 솟아오르는 독수리처럼 지치지 않는 회복과 전진의 은혜를 경험하게 됩니다.',
    ],
    application: [
      '삶의 피로와 반복되는 좌절로 영적 탈진을 겪고 있는 성도들이 자기 힘으로 버티려는 애씀을 멈추고 주님께 시선을 다시 고정해야 합니다. 당장 현실의 무게가 사라지지 않더라도 주님을 기다리며 앙망하는 기도의 자리를 회복할 때, 달려가도 곤비하지 않는 새로운 힘과 소망이 부어집니다.',
    ],
    worshipBridgeConti: [
      '피곤한 심령을 깨우고 회복의 소망을 선포하는 힘찬 찬양으로 예배를 열고, 광야와 기다림 속에서도 일하시는 하나님을 신뢰하며, 주를 앙망해 새 힘을 구하는 간절한 기도로 이어갑니다.',
    ],
    worshipBridgeClosing: [
      '지친 어깨를 주님 앞에 맡기고, 인간의 한계를 넘어 독수리 날개침 같은 새 힘을 부어주실 하나님을 앙망하며 일어서는 소망·결단의 찬양으로 마칩니다.',
    ],
    summary: '피곤하고 지친 영혼이 창조주 여호와를 앙망할 때 부어주시는 하늘의 새 힘과 회복의 소망을 붙드는 예배입니다.',
  },
  '마태복음 11:28': {
    title: '수고하고 무거운 짐 진 자를 부르시는 예수님의 초대와 참된 쉼',
    keyVerses: [
      '수고하고 무거운 짐 진 자들아 다 내게로 오라 내가 너희를 쉬게 하리라 (마 11:28)',
    ],
    core: [
      '마태복음 11장 28절은 율법의 무거운 요구와 삶의 고단함에 눌려 있던 무리를 향해 예수님께서 직접 건네시는 따뜻한 초대입니다. 세상은 더 많은 성과와 완벽함을 요구하며 어깨 위에 끊임없이 짐을 얹지만, 마음이 온유하고 겸손하신 예수님은 "다 내게로 오라"고 부르시며 영혼의 안식을 약속하십니다. 주님이 주시는 쉼은 아무 일도 하지 않는 도피가 아니라, 주님과 함께 멍에를 메고 주님의 리듬과 보폭을 배워 가는 친밀한 동행 속에서 누리는 깊은 평안입니다. 내 힘으로 끌던 무거운 멍에를 내려놓고 주님의 은혜의 멍에를 멜 때, 지친 영혼은 비로소 참된 자유와 회복을 맛봅니다.',
    ],
    application: [
      '한 주 동안 직장과 가정, 관계와 신앙의 의무감까지 혼자 짊어지려 애쓰며 지쳐 있던 마음을 주님 앞에 솔직히 내려놓아야 합니다. 완벽해야 사랑받는다는 두려움을 내려놓고, 온유하신 주님의 품에 안겨 쉼을 얻은 뒤 주님과 발맞추어 걷는 일상의 순종을 결단합시다.',
    ],
    worshipBridgeConti: [
      '굳어 있던 마음을 여는 따뜻한 경배로 시작해, 우리의 아픔과 눈물에 공감하시는 예수님의 음성을 깊이 들으며, 무거운 짐을 내려놓고 평안과 안식 안에 머무는 기도로 자연스럽게 가라앉도록 구성했습니다.',
    ],
    worshipBridgeClosing: [
      '설교가 전한 주님의 따뜻한 초대에 응답하며, 무거운 염려와 수고의 짐을 십자가 앞에 내려놓고 주님의 친절한 팔 안에서 참 쉼을 고백하는 찬양으로 마무리합니다.',
    ],
    summary: '수고하고 무거운 짐을 진 영혼을 온유하게 부르시며 참된 안식과 동행을 약속하시는 예수님께 나아가는 예배입니다.',
  },
  '사도행전 20장': {
    title: '은혜의 복음을 증언하는 달려갈 길, 생명을 아끼지 않는 사명자의 고백',
    keyVerses: [
      '내가 달려갈 길과 주 예수께 받은 사명 곧 하나님의 은혜의 복음을 증언하는 일을 마치려 함에는 나의 생명조차 조금도 귀한 것으로 여기지 아니하노라 (행 20:24)',
    ],
    core: [
      '사도행전 20장은 바울이 예루살렘에서 기다리는 결박과 환난을 알면서도 밀레도에서 에베소 장로들과 눈물로 작별하며 남긴 사명의 유언입니다. 바울이 죽음 앞에서도 흔들리지 않았던 이유는 스스로의 의지가 강해서가 아니라, 자신이 받은 사명의 본질이 "하나님의 은혜의 복음"을 증언하는 일임을 분명히 알았기 때문입니다. 그는 성령에 매여 걸어가는 길 위에서 세상의 안전이나 명예보다 주 예수께 받은 부르심을 완주하는 것을 인생 최고의 영광으로 고백합니다. 또한 교회를 하나님이 자기 피로 사신 양 떼로 맡기며, 끝까지 은혜의 말씀에 의탁해 깨어 섬길 것을 당부합니다.',
    ],
    application: [
      '편안함과 안정을 최우선으로 삼기 쉬운 시대 속에서, 내가 지금 달려가고 있는 삶의 방향이 주님께 받은 사명과 맞닿아 있는지 정직하게 돌아보아야 합니다. 작은 일상과 공동체의 자리에서도 은혜의 복음을 말과 삶으로 증언하며, 주님이 부르신 곳으로 기꺼이 나아가는 헌신과 파송의 결단이 필요합니다.',
    ],
    worshipBridgeConti: [
      '복음의 능력과 부르심의 기쁨을 힘 있게 선포하는 경배로 시작해, 주님의 뜻을 구하며 자신을 드리는 고백을 거쳐, 세상으로 보냄 받는 사명자의 결단으로 이어지도록 설계했습니다.',
    ],
    worshipBridgeClosing: [
      '바울의 고백처럼 주 예수께 받은 은혜의 복음과 달려갈 길을 가슴에 새기며, 나의 생명과 일상을 주님의 부르심 앞에 온전히 드리는 헌신·파송의 찬양으로 화답합니다.',
    ],
    summary: '주 예수께 받은 은혜의 복음을 증언하는 사명을 붙들고, 부르심의 길을 끝까지 완주하기로 결단하는 파송의 예배입니다.',
  },
  '시편 139편': {
    title: '나를 감찰하시고 빚으신 하나님, 어디서나 함께하시는 주의 임재',
    keyVerses: [
      '여호와여 주께서 나를 살펴 보셨으므로 나를 아시나이다 (시 139:1)',
      '하나님이여 나를 살피사 내 마음을 아시며 나를 시험하사 내 뜻을 아옵소서 (시 139:23)',
    ],
    core: [
      '시편 139편은 나의 앉고 일어섬과 멀리서도 생각을 통촉하시는 하나님의 전지하심과, 하늘 끝과 바다 끝에 거할지라도 먼저 와 계시는 하나님의 편재하심을 경외감으로 노래합니다. 다윗은 모태에서부터 나를 조직하시고 기묘하게 지으신 창조주의 손길을 기억하며, 내가 우연히 버려진 존재가 아니라 하나님의 세밀한 뜻과 사랑 안에 빚어진 존재임을 고백합니다. 어둠조차 주 앞에서는 빛과 같다는 선언은 아무도 모르는 외로움과 숨겨진 상처마저 주님의 시선 안에 안전하게 품어져 있음을 보여줍니다. 그래서 시편은 도망침이 아니라 "나를 살피사 영원한 길로 인도하소서"라는 가장 정직한 자기 개방과 순종의 기도로 절정을 이룹니다.',
    ],
    application: [
      '남들 앞에서는 괜찮은 척하지만 내면의 연약함과 외로움, 감추고 싶은 죄책감 때문에 흔들리는 마음을 주님 앞에 숨김없이 열어드려야 합니다. 나를 가장 깊이 아시면서도 여전히 사랑으로 동행하시는 하나님의 시선 아래 거하며, 악한 길을 떠나 영원한 길로 인도해 달라고 간구합시다.',
    ],
    worshipBridgeConti: [
      '만물과 나를 지으신 창조주 하나님의 크심을 높이는 경배로 시작해, 숨김없이 주님 앞에 서는 진실한 고백과 회개를 지나, 주의 손에 붙들려 영원한 길로 걷는 친밀한 기도로 이어집니다.',
    ],
    worshipBridgeClosing: [
      '내 마음 깊은 곳까지 아시는 주님 앞에 모든 가면을 벗고 나아가, 주의 빛 가운데 정결하게 하시고 영원한 길로 인도해 달라는 진실한 고백의 찬양을 올립니다.',
    ],
    summary: '나를 가장 깊이 아시고 어디서나 동행하시는 하나님의 임재 앞에 정직히 서서 영원한 길로 인도받기를 구하는 예배입니다.',
  },
  '여호수아 1장': {
    title: '강하고 담대하라, 말씀과 동행의 약속을 붙들고 건너는 요단강',
    keyVerses: [
      '강하고 담대하라 두려워하지 말며 놀라지 말라 네가 어디로 가든지 네 하나님 여호와가 너와 함께 하느니라 (수 1:9)',
    ],
    core: [
      '여호수아 1장은 위대한 지도자 모세가 떠난 뒤 약속의 땅을 눈앞에 두고 깊은 두려움에 선 여호수아와 이스라엘에게 주신 하나님의 새 출발 명령입니다. 하나님은 여호수아에게 세 번이나 "강하고 담대하라"고 말씀하시지만, 그 담대함의 근거는 인간의 역량이나 군사력이 아니라 "내가 모세와 함께 있었던 것 같이 너와 함께 있을 것임이라"는 언약적 동행입니다. 또한 율법책을 입에서 떠나지 말게 하고 주야로 묵상하며 지켜 행하라는 말씀은, 믿음의 승리가 감정의 흥분이 아니라 매일 말씀 앞에 머무는 순종에서 비롯됨을 일깨웁니다. 두려운 새 계절의 문턱에서도 하나님의 약속을 붙들고 발을 내딛을 때 비로소 요단강이 갈라지는 역사가 시작됩니다.',
    ],
    application: [
      '익숙한 의지가 사라지고 새로운 도전이나 불확실한 미래 앞에서 위축되어 있는 성도들이 두려움의 시선을 하나님의 동행 약속으로 옮겨야 합니다. 막연한 용기가 아니라 매일 하나님의 말씀을 가까이하며 작은 순종의 한 걸음을 오늘 시작하는 담대한 결단이 필요합니다.',
    ],
    worshipBridgeConti: [
      '두려움을 깨뜨리고 하나님의 능력과 승리를 선포하는 역동적인 경배로 시작해, 생명의 말씀을 사모하는 고백을 거쳐, 주님과 함께 새 땅을 향해 나아가는 담대한 결단으로 연결했습니다.',
    ],
    worshipBridgeClosing: [
      '두려움과 주저함을 내려놓고 "어디로 가든지 함께하신다"는 약속과 말씀을 붙들고 삶의 현장으로 담대히 나아가는 결단의 찬양으로 마칩니다.',
    ],
    summary: '불확실한 앞길 앞에서 말씀 묵상과 하나님의 변함없는 동행 약속을 붙들고 담대히 발걸음을 내딛는 예배입니다.',
  },
}

const THEME_MEDITATIONS = {
  은혜: {
    title: '값없이 부어주신 하나님의 은혜, 당연함을 넘어 감격의 고백으로',
    core: [
      '성경이 말하는 은혜는 우리가 받을 자격이 전혀 없을 때 하나님께서 거저 베풀어 주시는 구원과 돌봄의 선물입니다. 인간의 공로와 조건이 무너지는 바로 그 자리에서 십자가의 은혜가 가장 선명하게 빛나며, 우리의 존재와 일상의 모든 호흡이 사실은 주님의 붙드심 위에 서 있음을 깨닫게 합니다. 은혜를 깊이 깨달은 영혼은 더 이상 자기 의를 자랑하거나 실패에 절망하지 않고, 날마다 새롭게 베푸시는 주님의 자비 안에서 자유와 기쁨을 누립니다.',
    ],
    application: [
      '바쁜 일상 속에서 당연하게 여겼던 건강과 관계, 예배의 자리마저 하나님의 은혜였음을 감사로 되새겨 봅시다. 내 힘으로 애쓰다 지친 영역을 주님께 맡기고, 받은 은혜를 가정과 이웃에게 흘려보내는 삶으로 응답해야 합니다.',
    ],
    worshipBridge: [
      '구원의 은혜를 기쁨으로 선포하며 예배를 열고, 지나온 모든 걸음이 주님의 은혜였음을 진솔하게 고백한 뒤 감사와 헌신의 기도로 이어갑니다.',
    ],
    summary: '자격 없는 우리에게 거저 주어진 십자가와 일상의 은혜를 깊이 되새기며 감사로 응답하는 예배입니다.',
  },
  용서: {
    title: '십자가 보혈로 덮으시는 하나님의 용서와 깨어진 관계의 회복',
    core: [
      '하나님의 용서는 죄를 가볍게 눈감아 주시는 타협이 아니라, 예수 그리스도께서 십자가에서 죄의 대가를 온전히 치르심으로 이루어 낸 값비싼 은혜입니다. 주님 앞에 정직하게 죄를 자백할 때 하나님은 미쁘시고 의로우셔서 모든 불의에서 우리를 깨끗하게 씻으시며, 끊어졌던 하나님과의 관계를 다시 회복시키십니다. 이처럼 먼저 크고 조건 없는 용서를 경험한 성도만이 정죄의 사슬을 끊고 타인을 향한 긍휼과 화해의 통로가 될 수 있습니다.',
    ],
    application: [
      '감추어 두었던 허물과 반복되는 연약함을 변명 없이 십자가 보혈 앞에 내려놓고 정결케 하시는 은혜를 구합시다. 또한 내 안에 굳어진 미움과 판단의 마음을 내려놓고, 주님께 받은 용서로 이웃을 품는 회복의 첫걸음을 결단해야 합니다.',
    ],
    worshipBridge: [
      '정결하게 하시는 보혈의 능력을 신뢰하며 회개와 돌이킴의 고백으로 마음을 열고, 용서하신 아버지의 사랑 안에서 자유와 회복을 노래하는 흐름으로 구성했습니다.',
    ],
    summary: '십자가 보혈의 온전한 용서 앞에 회개로 나아가고, 회복된 은혜로 화해의 삶을 결단하는 예배입니다.',
  },
  치유: {
    title: '상한 갈대를 꺾지 않으시는 주님의 공감과 영혼의 온전한 치유',
    core: [
      '하나님은 우리의 아픔과 눈물을 멀리서 지켜보시는 분이 아니라, 친히 인간의 고통을 짊어지시고 상한 마음을 어루만지시는 치유의 주님이십니다. 성경은 주님께서 상한 갈대를 꺾지 아니하시고 꺼져가는 등불을 끄지 아니하시며, 애통하는 자의 눈물을 주의 병에 담으신다고 약속합니다. 육체와 마음의 상처가 깊을수록 주님의 임재 안에서 참된 위로와 새 생명의 회복이 시작되며, 치유된 상처는 또 다른 아픈 영혼을 품는 은혜의 통로로 변화됩니다.',
    ],
    application: [
      '아무에게도 말하지 못한 채 오래 곪아 있던 마음의 상처와 슬픔, 지친 눈물을 억누르지 말고 주님 앞에 있는 모습 그대로 꺼내어 놓읍시다. 나 혼자가 아니라 주님이 함께 아파하시며 다시 일으키신다는 믿음으로 위로와 회복의 자리에 머무는 시간이 되길 바랍니다.',
    ],
    worshipBridge: [
      '우리의 눈물에 공감하시는 주님의 따뜻한 임재 안으로 회중을 초대하고, 상처를 어루만지시는 위로의 찬양을 거쳐 다시 소망을 품고 일어서는 회복의 고백으로 이어갑니다.',
    ],
    summary: '아픔과 눈물에 깊이 공감하시며 상한 영혼을 어루만져 회복시키시는 주님의 치유를 경험하는 예배입니다.',
  },
  헌신: {
    title: '나를 드리는 산 제사, 주님의 뜻에 삶을 맞추는 온전한 헌신',
    core: [
      '참된 헌신은 억지 의무감이나 두려움에서 나오는 수고가 아니라, 나를 위해 생명을 내어주신 하나님의 크신 자비하심에 감격해 드리는 자발적인 사랑의 응답입니다. 로마서 12장이 말하듯 우리의 몸과 일상 전체를 하나님이 기뻐하시는 거룩한 산 제사로 드릴 때, 예배는 주일 한 시간을 넘어 삶의 모든 자리로 확장됩니다. 내 뜻과 계획을 내려놓고 토기장이 되신 주님의 손에 나를 맡길 때, 하나님은 우리의 작은 순종을 통해 주의 나라를 아름답게 이루십니다.',
    ],
    application: [
      '신앙을 삶의 한 부분으로만 제한하고 주인 되신 주님께 내어드리지 못했던 영역(시간, 재정, 관계, 진로)이 무엇인지 정직하게 점검해 봅시다. 오늘 말씀을 통해 부르시는 그 자리에서 "주님의 뜻대로 이루소서"라고 응답하는 구체적인 순종을 결단해야 합니다.',
    ],
    worshipBridge: [
      '우리를 먼저 부르신 하나님의 사랑과 주권을 높이며 시작해, 나의 모습과 소유를 주께 드리는 진실한 고백과 삶의 결단으로 깊어지도록 구성했습니다.',
    ],
    summary: '우리를 먼저 사랑하신 주님의 자비하심에 감격해 삶의 모든 영역을 산 제사로 드리는 헌신의 예배입니다.',
  },
  결단: {
    title: '말씀에 삶으로 화답하는 믿음의 결단과 새로운 걸음',
    core: [
      '하나님의 말씀은 듣는 것으로 완성되지 않고, 들은 진리 앞에 마음을 돌이켜 순종의 첫걸음을 내딛을 때 살아 움직이는 능력이 됩니다. 성경 속 모든 부흥과 회복의 순간에는 막연한 감동을 넘어 "내가 여기 있나이다 나를 보내소서"라고 응답한 구체적인 결단이 있었습니다. 우리의 결단이 흔들리지 않는 이유는 내 의지가 강해서가 아니라, 순종하기로 마음먹은 자에게 능력과 길을 열어 주시는 하나님의 신실하심 때문입니다.',
    ],
    application: [
      '오늘 들은 말씀 중에서 내 삶의 습관이나 태도를 바꾸도록 촉구하시는 한 가지 음성에 집중해 봅시다. 예배당 문을 나서는 순간부터 가정과 일터에서 그 말씀을 실제로 살아내는 작은 결단을 주님 앞에 올려드려야 합니다.',
    ],
    worshipBridge: [
      '말씀의 진리를 선포하며 마음을 모으고, 흔들리던 시선을 다시 주님께 고정한 뒤, 주님의 뜻에 순종하겠다는 단단한 결단의 고백으로 예배를 맺습니다.',
    ],
    summary: '들은 말씀을 마음에 새기고 내 힘 대신 주님의 신실하심을 의지해 순종의 걸음을 내딛는 결단의 예배입니다.',
  },
  소망: {
    title: '어둠을 이기는 산 소망, 메마른 땅에도 새 일을 행하시는 하나님',
    core: [
      '성경이 약속하는 소망은 막연한 낙관주의가 아니라, 죽음을 이기고 부활하신 예수 그리스도와 신실하신 하나님의 약속에 뿌리를 둔 흔들리지 않는 확신입니다. 광야에 길을 내시고 사막에 강을 내시는 하나님은 인간의 계산이 끝나는 지점에서도 새 일을 행하시며, 메마른 심령에 생명의 꽃을 피우십니다. 현재의 현실이 어둡고 기다림이 길어 보일지라도, 하늘의 푯대를 바라보며 인내하는 성도에게는 결코 부끄럽지 않은 영광의 소망이 예비되어 있습니다.',
    ],
    application: [
      '반복되는 어려움과 불확실한 미래 앞에서 냉소하거나 포기하려던 마음을 다시 일으켜 하나님의 약속을 바라봅시다. 눈에 보이는 환경보다 크신 주님을 신뢰하며, 오늘의 자리에서 소망의 노래를 먼저 부르는 믿음의 선택이 필요합니다.',
    ],
    worshipBridge: [
      '어둠을 깨뜨리고 새 일을 행하시는 주님을 힘차게 선포하며 예배를 열고, 기다림의 시간을 붙드시는 하나님께 소망의 시선을 고정하는 찬양으로 이어갑니다.',
    ],
    summary: '현실의 어둠과 한계를 넘어 새 일을 행하시는 하나님의 약속을 붙들고 다시 일어서는 소망의 예배입니다.',
  },
  감사: {
    title: '범사에 올려드리는 감사의 제사, 주님의 선하심을 기억하는 기쁨',
    core: [
      '성경에서 감사는 모든 일이 내 뜻대로 풀릴 때만 나오는 반응이 아니라, 어떤 계절 속에서도 변함없이 선하시고 인자하신 하나님을 기억하는 믿음의 선포입니다. 시편 기자가 "감사함으로 그의 문에 들어가며 찬송함으로 그의 궁정에 들어가라"고 외치듯, 감사는 우리 마음을 원망과 염려에서 건져 하나님의 임재로 이끄는 가장 강력한 통로입니다. 지나온 걸음 속에 숨어 있던 크고 작은 은혜를 헤아릴 때, 평범한 일상이 하나님이 베푸신 기적의 자리로 새롭게 열립니다.',
    ],
    application: [
      '아직 해결되지 않은 문제에 시선을 빼앗겨 이미 받은 수많은 은혜를 잊고 지내지는 않았는지 돌아봅시다. 오늘 구체적인 감사의 제목을 마음속으로 세어 보며, 불평 대신 기쁨과 감사의 고백으로 한 주를 살아가기로 결단합시다.',
    ],
    worshipBridge: [
      '감사함으로 주의 문에 들어가는 활기찬 경배로 예배를 열고, 지나온 날을 지키신 주님의 선하심을 깊이 묵상하며 기쁨의 감사를 드리는 흐름으로 짰습니다.',
    ],
    summary: '지나온 모든 걸음을 선하게 인도하신 하나님의 은혜를 기억하며 기쁨으로 감사의 제사를 드리는 예배입니다.',
  },
  파송: {
    title: '세상의 빛과 소금으로 보냄 받는 예배자, 삶의 현장으로의 파송',
    core: [
      '예배의 마침은 끝이 아니라 하나님 나라의 증인으로 세상 한복판에 보냄 받는 새로운 시작입니다. 예수님께서 "아버지께서 나를 보내신 것 같이 나도 너희를 보내노라"고 말씀하셨듯, 구원받은 성도는 예배당 안에 머무는 존재가 아니라 어두운 세상에 복음의 빛과 사랑을 전하는 대사로 부름 받았습니다. 우리의 약함에도 불구하고 성령께서 권능으로 함께하시기에, 우리가 발 딛는 가정과 일터, 열방이 곧 하나님 나라가 임하는 선교의 현장이 됩니다.',
    ],
    application: [
      '예배 시간에 받은 은혜가 감동으로만 머물지 않도록, 이번 주 내가 만나야 할 이웃과 섬겨야 할 삶의 현장을 떠올려 봅시다. 두려움 없이 주님의 이름으로 나아가 작은 친절과 정직한 삶, 복음의 증언으로 주의 빛을 비추는 파송의 결단이 필요합니다.',
    ],
    worshipBridge: [
      '온 열방의 왕 되신 하나님을 힘차게 높이며 마음을 열고, 우리를 부르신 사명을 깊이 새긴 뒤 세상 속으로 담대히 걸어 나가는 파송 찬양으로 예배를 완성합니다.',
    ],
    summary: '예배에서 받은 은혜와 성령의 능력을 힘입어 가정과 일터, 세상의 빛으로 담대히 나아가는 파송의 예배입니다.',
  },
  고백: {
    title: '형식을 넘어 중심을 드리는 참된 예배와 진실한 신앙 고백',
    core: [
      '하나님께서 찾으시는 예배자는 화려한 외형이나 완벽한 실력을 갖춘 사람이 아니라, 영과 진리로 자기 중심을 숨김없이 드리는 진실한 영혼입니다. 시편의 수많은 고백들이 증명하듯, 하나님은 우리의 기쁨뿐 아니라 흔들림과 눈물, 연약함까지도 진실한 언어로 아뢸 때 기꺼이 만나 주십니다. 주님 한 분만으로 충분하다는 고백이 입술을 넘어 마음 깊은 곳에서 터져 나올 때, 우리의 예배는 세상이 줄 수 없는 친밀한 기쁨으로 채워집니다.',
    ],
    application: [
      '습관적으로 흘려보냈던 찬양 가사와 기도의 말들을 오늘 다시 내 삶의 진실한 고백으로 되찾아야 합니다. 사람의 시선이 아닌 오직 하나님 한 분 앞에 서서, 내 마음의 중심과 첫사랑을 회복하는 고백의 시간을 가집시다.',
    ],
    worshipBridge: [
      '주님의 이름을 높이는 경배로 시선을 모은 뒤, 마음의 중심을 열어드리는 진실한 고백과 주님 한 분만으로 충분하다는 친밀한 기도로 깊어지게 설계했습니다.',
    ],
    summary: '습관과 형식을 넘어 마음의 중심을 주님 앞에 온전히 열어드리는 진실한 고백과 친밀함의 예배입니다.',
  },
}

export function buildDeepFallbackMeditation(text, profile, mode = 'conti') {
  const refLabel = profile.passageRefs?.[0] || ''
  if (refLabel && PASSAGE_MEDITATIONS[refLabel]) {
    const p = PASSAGE_MEDITATIONS[refLabel]
    return {
      title: p.title,
      core: p.core,
      application: p.application,
      worshipBridge: mode === 'closing' ? p.worshipBridgeClosing : p.worshipBridgeConti,
      keyVerses: p.keyVerses,
      summary: p.summary,
    }
  }

  // Check matching core theme presets (in priority order of user input words)
  const themeOrder = [
    ...profile.inputThemeWords,
    ...profile.displayKeywords,
  ]
  const themeAliasMap = {
    회개: '용서',
    회복: '치유',
    위로: '치유',
    아픔: '치유',
    사명: '파송',
    선교: '파송',
    순종: '결단',
    예배: '고백',
    평안: '치유',
    기쁨: '감사',
  }

  for (const rawWord of themeOrder) {
    const presetKey = THEME_MEDITATIONS[rawWord]
      ? rawWord
      : THEME_MEDITATIONS[themeAliasMap[rawWord]]
        ? themeAliasMap[rawWord]
        : null
    if (presetKey) {
      const t = THEME_MEDITATIONS[presetKey]
      return {
        title: t.title,
        core: t.core,
        application: t.application,
        worshipBridge: t.worshipBridge,
        keyVerses: [],
        summary: t.summary,
      }
    }
  }

  // Thoughtful general fallback (NO mechanical "OO·OO 가운데 일하시는" template; proper Hangul josa!)
  const kws = (profile.displayKeywords || []).filter(Boolean)
  const mainKw = kws[0] || '은혜'
  const subKw = kws[1] || '믿음'
  const thirdKw = kws[2] || '동행'
  const snippet = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 64)
  const refPrefix = refLabel
    ? `${refLabel} 본문`
    : snippet
      ? `나누어 주신 말씀("${snippet}${text.length > 64 ? '…' : ''}")`
      : '오늘의 말씀'

  return {
    title: `${attachJosa(mainKw, '과', '와')} ${attachJosa(subKw, '으로', '로')} 부르시는 하나님의 말씀`,
    core: [
      `${refPrefix}은 우리의 시선을 눈앞의 불안과 한계에서 돌려, 변함없이 약속을 지키시는 하나님께 고정하도록 초대합니다. 성경이 증언하는 ${attachJosa(mainKw, '은', '는')} 인간의 노력으로 얻어내는 보상이 아니라, 십자가와 부활을 통해 우리에게 먼저 다가오신 하나님의 신실한 선물입니다. 주님은 우리가 스스로 길을 열려 애쓰다 지칠 때에도 ${attachJosa(subKw, '과', '와')} ${attachJosa(thirdKw, '을', '를')} 통해 영혼을 다시 일으키시고, 말씀의 진리 위에 삶을 단단히 세워 가십니다.`,
    ],
    application: [
      `한 주 동안 마음에 쌓여 있던 염려와 분주함을 잠시 내려놓고, 오늘 말씀이 비추는 ${attachJosa(mainKw, '의', '의')} 자리 앞에 정직하게 서 보아야 합니다. 이해되지 않는 현실 속에서도 주님의 ${attachJosa(thirdKw, '을', '를')} 신뢰하며, 들은 진리를 가정과 일터에서 작은 순종으로 살아내는 결단이 필요합니다.`,
    ],
    worshipBridge: [
      mode === 'closing'
        ? `설교가 전한 ${attachJosa(mainKw, '과', '와')} ${subKw}의 메시지를 마음 깊이 새기며, 자기 의를 내려놓고 주님의 인도하심에 삶으로 응답하는 고백과 결단의 찬양으로 마무리합니다.`
        : `하나님의 신실하심을 기쁨으로 선포하는 경배로 마음을 열고, ${attachJosa(mainKw, '을', '를')} 깊이 묵상하는 고백을 거쳐 말씀 앞에 순종을 다짐하는 기도로 자연스럽게 이어지도록 설계했습니다.`,
    ],
    keyVerses: [],
    summary: `본문이 비추는 ${attachJosa(mainKw, '과', '와')} ${subKw}의 약속을 붙들고, 예배와 삶으로 화답하도록 이끄는 선곡입니다.`,
  }
}

export function buildFallbackSongLinkAndTip(song, meditation, profile, mode = 'conti') {
  const kws = (profile.displayKeywords || []).slice(0, 2)
  const kwPhrase = kws.length > 0 ? kws.join('·') : '은혜·신뢰'
  const hook = song.lyricHook
    ? `"${song.lyricHook}"`
    : `${kwPhrase}의 신앙 고백을 담은 가사`
  const medTitle = meditation?.title || `${kwPhrase} 묵상`

  const meditationLink = `${medTitle}의 메시지와 ${hook}가 직접 맞닿아, 본문의 진리를 회중의 입술로 자연스럽게 고백하게 합니다.`

  let leadingTip = ''
  if (song.tempo === '빠름') {
    leadingTip = `Key ${song.key || 'G'}(${song.bpm || 122} BPM)의 경쾌한 리듬으로 인트로에서 회중의 시선을 모으고, 후렴에서는 박수와 힘 있는 선포로 예배의 문을 열어 주세요.`
  } else if (song.tempo === '느림') {
    leadingTip =
      mode === 'closing'
        ? `Key ${song.key || 'G'}의 잔잔한 건반 패드로 설교의 여운을 이어받아 1절을 차분히 부른 뒤, 마지막 후렴을 반복하며 결단 기도로 자연스럽게 연결해 보세요.`
        : `Key ${song.key || 'G'}에서 악기 편성을 줄여 가사 한 줄 한 줄을 또렷하게 전달하고, 후렴 반복 구간에서 빌드업 후 조용히 기도로 마무리하면 좋습니다.`
  } else if (song.category === '찬송가') {
    leadingTip = `세대 모두가 익숙한 찬송가 선율(${song.source || '찬송가'})이므로 1·2절은 안정된 템포로 함께 호흡하고, 마지막 절 후렴에서 다이내믹을 높여 고백을 모아 주세요.`
  } else {
    leadingTip = `Key ${song.key || 'G'}의 안정된 미디엄 템포로 가사의 핵심 고백을 또렷이 세우고, 브릿지나 후렴 반복에서 점진적으로 빌드업해 예배 흐름을 이어가세요.`
  }

  return { meditationLink, leadingTip }
}


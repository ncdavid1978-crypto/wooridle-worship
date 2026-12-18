// Shared filter for live YouTube worship updates (used by both Vercel/Node API and browser client)
// Blocks YouTube Shorts and videos that do not contain an actual song/worship title.

const SHORTS_TEXT_RE = /(?:#\s*shorts?\b|#\s*쇼츠|\bshorts\b|유튜브\s*쇼츠|쇼츠\s*영상)/i

const PODCAST_TITLE_RE =
  /(?:\bpodcasts?\b|#\s*podcasts?\b|팟캐스트|#\s*팟캐스트|보이는\s*라디오|라디오\s*방송|\bep\.?\s*0?\d+\b|\bepisode\s*0?\d+\b|에피소드\s*\d+)/i

const PODCAST_DESC_RE = /(?:\bpodcasts?\b|#\s*podcasts?\b|팟캐스트|#\s*팟캐스트)/i

const NON_SONG_TITLE_RE = new RegExp(
  [
    // Shorts, podcasts, teasers, trailers, promos, announcements
    '(?:#\\s*shorts?\\b|#\\s*쇼츠|\\bshorts\\b|쇼츠)',
    '(?:\\bpodcasts?\\b|#\\s*podcasts?\\b|팟캐스트|보이는\\s*라디오|라디오\\s*방송|\\bep\\.?\\s*0?\\d+\\b|\\bepisode\\s*0?\\d+\\b|에피소드\\s*\\d+)',
    '(?:티저|\\bteaser\\b|트레일러|\\btrailer\\b|예고편?|프리뷰|\\bpreview\\b|미리듣기|하이라이트\\s*영상)',
    '(?:공지|안내|초대영상|초대장|모집|신청\\s*안내|예매|티켓|\\bD-\\d+\\b|카운트다운|홍보|포스터|캠페인|후원\\s*안내|굿즈|오디션|스태프\\s*모집|봉사자|참가자)',
    // Sermons, messages, talks, interviews, vlogs, behind-the-scenes, tutorials
    '(?:설교|말씀\\s*나눔|설교\\s*영상|메시지\\s*영상|강해|특강|세미나|인터뷰|\\binterview\\b|브이로그|\\bvlog\\b|비하인드|\\bbehind\\b|메이킹|\\bmaking\\b)',
    '(?:간증|토크|\\btalk\\b|Q&A|QnA|큐앤에이|축사|인사말|근황|일상|언박싱|장비\\s*소개|세팅|\\btutorial\\b|튜토리얼|레슨|강좌|리뷰|후기|스케치|다큐)',
    '(?:설교\\s*[:：]|말씀\\s*[:：]|강사\\s*[:：]|\\S+목사(?:님)?(?:\\s|$|[|ㅣ)\\]])|\\S+전도사(?:님)?(?:\\s|$|[|ㅣ)\\]]))',
    // Clickbait / variety / compilation / playlist / MR
    '(?:결혼\\s*축가|불러준다면|한다면\\?|알아보자|이유는\\?|꿀팁|\\bTOP\\s*\\d+\\b)',
    '(?:연속\\s*듣기|연속\\s*재생|플레이리스트|\\bplaylist\\b|모음집|찬양\\s*모음|BEST\\s*찬양|1시간|2시간|기도\\s*음악|노동요|\\bmr\\b|반주\\s*mr)',
  ].join('|'),
  'i'
)

const SERVICE_DATE_RE =
  /(?:\b20\d{2}[.\-/]\s*\d{1,2}[.\-/]\s*\d{1,2}\b|\b\d{2}[.\-/]\s*\d{1,2}[.\-/]\s*\d{1,2}\b|\b\d{1,2}월\s*\d{1,2}일|\b2[0-9]{5}\b)/

const WEEKLY_SERVICE_RE =
  /(?:목요예배|목요모임|화요모임|화요예배|주일예배|정기예배|금요예배|금요철야|수요예배|연합예배|온라인\s*예배|예배\s*실황|실황\s*예배|thursday\s*worship|tuesday\s*worship|sunday\s*worship|online\s*worship|live\s*worship)/i

const EXPLICIT_SINGLE_SONG_RE =
  /(?:official\s*(?:m\/?v|mv|video|audio|lyrics?)|lyric\s*video|싱글|\bsingle\b|track\s*\d+|\b[A-G][#b♯♭]?\s*(?:key|키)\b)/i

const BOILERPLATE_STRIP_RE = new RegExp(
  [
    // Team names (Korean & English)
    '마커스워십|마커스|markers\\s*worship|markers',
    '잔치공동체|feast\\s*community',
    '아이자야\\s*씩스티원|아이자야61|isaiah\\s*6tyone|isaiah61',
    '예수전도단|서울화요모임|화요모임|ywam\\s*worship\\s*korea|ywam',
    '피아워십|f\\.?i\\.?a\\.?\\s*worship|fia',
    '예람워십|yeram\\s*worship|yeram',
    '어노인팅|anointing\\s*worship|anointing',
    '위러브|welove\\s*creative\\s*team|welove',
    '제이어스|j-?us\\s*ministry|j-?us|jus',
    '팀룩워십|팀룩|team\\s*luke\\s*worship|teamluke',
    // Dates & years
    '20\\d{2}[.\\-/]\\s*\\d{1,2}[.\\-/]\\s*\\d{1,2}',
    '\\b\\d{2}[.\\-/]\\s*\\d{1,2}[.\\-/]\\s*\\d{1,2}\\b',
    '\\d{1,2}월\\s*\\d{1,2}일',
    '\\b20\\d{2}\\b',
    // Generic worship service & video format boilerplate
    '목요예배|목요모임|화요예배|주일예배|정기예배|금요예배|수요예배|연합예배|찬양예배|온라인\\s*예배',
    '예배\\s*실황|예배실황|실황|경배와\\s*찬양|찬양\\s*모음|라이브\\s*워십|live\\s*worship|worship\\s*live|online\\s*worship|thursday\\s*worship|tuesday\\s*worship',
    '예배캠프|예배\\s*캠프|워십\\s*캠프|worship\\s*camp|컨퍼런스|수련회|집회',
    'official\\s*(?:m\\/?v|mv|video|audio|live|lyrics?)?',
    'kor\\s*sub|eng\\s*sub|subtitles?|자막|풀버전|full\\s*ver(?:sion)?|live\\s*clip|live|clip|클립|ver\\.?|버전|최신|best|new|ep\\.?\\s*\\d+',
    // Hashtags
    '#[\\w가-힣]+',
  ].join('|'),
  'gi'
)

export function isYoutubeShortsEntry({ title = '', linkHref = '', youtubeUrl = '', description = '' } = {}) {
  const urlStr = `${linkHref || ''} ${youtubeUrl || ''}`
  if (/\/shorts\//i.test(urlStr)) return true
  if (SHORTS_TEXT_RE.test(String(title || ''))) return true
  if (SHORTS_TEXT_RE.test(String(description || ''))) return true
  return false
}

export function isYoutubePodcastEntry({ title = '', linkHref = '', youtubeUrl = '', description = '' } = {}) {
  const urlStr = `${linkHref || ''} ${youtubeUrl || ''}`
  if (/\/podcasts?\//i.test(urlStr)) return true
  if (PODCAST_TITLE_RE.test(String(title || ''))) return true
  if (PODCAST_DESC_RE.test(String(description || ''))) return true
  return false
}

export function hasRealWorshipSongTitle(title = '') {
  const raw = String(title || '').trim()
  if (!raw) return false

  // Reject Shorts, podcasts, and non-song announcements/sermons/vlogs/clickbait
  if (NON_SONG_TITLE_RE.test(raw)) return false

  // Reject clickbait/Q&A/variety questions (e.g. "정기예배에서 ... 불러준다면?")
  if (raw.includes('?')) return false

  // Reject dated weekly full-service broadcasts unless explicitly tagged as a single song release
  if (SERVICE_DATE_RE.test(raw) && WEEKLY_SERVICE_RE.test(raw) && !EXPLICIT_SINGLE_SONG_RE.test(raw)) {
    return false
  }

  // Strip team names, dates, hashtags, and generic service boilerplate; require a real remaining song title
  const stripped = raw
    .replace(BOILERPLATE_STRIP_RE, ' ')
    .replace(/[^a-zA-Z0-9가-힣\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const meaningfulChars = stripped.replace(/\s+/g, '')
  if (meaningfulChars.length < 2) return false
  // Pure numbers (e.g. "261210" or "01") are not a song title
  if (/^\d+$/.test(meaningfulChars)) return false

  return true
}

export function isValidLiveWorshipSong({ title = '', linkHref = '', youtubeUrl = '', description = '' } = {}) {
  if (isYoutubeShortsEntry({ title, linkHref, youtubeUrl, description })) {
    return false
  }
  if (isYoutubePodcastEntry({ title, linkHref, youtubeUrl, description })) {
    return false
  }
  return hasRealWorshipSongTitle(title)
}

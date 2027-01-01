import React, { useMemo, useState } from 'react'
import {
  BookMarked,
  BookOpen,
  CheckCircle2,
  CloudOff,
  Download,
  Eye,
  FolderHeart,
  Footprints,
  Guitar,
  Headphones,
  HelpCircle,
  Lock,
  LogIn,
  PenTool,
  Piano,
  Presentation,
  Printer,
  Radio,
  Search,
  Share2,
  Sparkles,
  Tablet,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { FULL_WORSHIP_SONG_INDEX } from '../data/worshipSongIndex'
import TunerIcon from './TunerIcon'

const SONG_COUNT_LABEL = FULL_WORSHIP_SONG_INDEX.length.toLocaleString('ko-KR')

const GUIDE_SECTIONS = [
  {
    id: 'start',
    label: '빠른 시작',
    icon: LogIn,
    tone: 'teal',
    title: '1. 회원가입 · 로그인 & 앱처럼 설치하기',
    summary: '로그인하면 내 콘티·악보집·보관함이 안전하게 보호되고 모든 기기에서 실시간 동기화됩니다.',
    steps: [
      {
        heading: '이메일 회원가입 & 자동 로그인',
        detail:
          '상단 [로그인 · 회원가입]에서 약관·개인정보처리방침 동의 후 이메일과 비밀번호로 바로 가입하세요. 자동 로그인을 켜두면 다음부터 자동 접속되며, 로그아웃 상태에서는 개인정보 보호를 위해 이전 작업과 휴지통이 화면에서 숨겨집니다.',
      },
      {
        heading: '비로그인 체험용 콘티 보기 & 7일(1주일) 무료 체험 안내',
        detail:
          '회원가입 전에도 첫 화면의 [체험용 콘티 보기]로 샘플 주일예배 콘티·세션·보컬·방송실 뷰어를 바로 체험할 수 있습니다. 가입 후 7일간 무료로 전체 기능을 사용하며, 1년 이용권(₩15,000 / $12, 자동결제 없음)으로 계속 이용합니다. 공유 링크로 받은 팀원은 무료로 열람합니다.',
      },
      {
        heading: '아이패드 · 핸드폰 홈 화면에 무료 앱으로 설치',
        detail:
          '상단 [앱 설치] 버튼을 누르면 사파리(iPad/iPhone) 또는 크롬(안드로이드)에서 홈 화면에 워십북 아이콘을 추가하는 방법을 안내합니다. 홈 화면 앱으로 열면 주소창 없는 전체화면으로 예배할 수 있습니다.',
      },
      {
        heading: '실수로 삭제한 콘티·악보집 복원 (휴지통 30일 보관)',
        detail:
          '콘티나 나만의 악보집을 삭제해도 바로 사라지지 않고 홈 상단 [🗑 휴지통]으로 이동해 30일간 보관됩니다. 휴지통에서 [복원] 버튼 한 번으로 되돌리거나 [영구 삭제]·[휴지통 비우기]로 정리할 수 있습니다.',
      },
    ],
  },
  {
    id: 'conti',
    label: '콘티·악보집',
    icon: BookMarked,
    tone: 'amber',
    title: '2. 예배 콘티 · 나만의 악보집 & 유튜브 레퍼런스 연결',
    summary: '여러 장의 악보 사진 업로드·드래그·Ctrl+V 붙여넣기·유튜브 인앱 검색 연결로 콘티를 빠르게 만듭니다.',
    steps: [
      {
        heading: '빠른 악보 추가 (다중 파일 · 드래그 · Ctrl+V)',
        detail:
          '[내 악보 보관함]과 [나만의 악보집]에서 여러 장의 악보 이미지를 한 번에 올리거나 드래그 앤 드롭, 복사한 이미지 붙여넣기(Ctrl+V)를 지원합니다. 파일명에서 곡 제목과 키(Key)를 자동으로 인식해 정리합니다.',
      },
      {
        heading: '나만의 악보집 만들기 (로그인 전용)',
        detail:
          '[나만의 악보집]에서 주제·예배·코드별로 표지 색상을 골라 나만의 맞춤 악보집을 만들 수 있습니다. 보관함·선곡집에서 여러 곡을 체크해 한 번에 담고, 코드/가나다 정렬·예배 뷰어·A4 책자 인쇄까지 바로 가능합니다.',
      },
      {
        heading: '키(Key) · 템포(BPM) · 송폼 · 유튜브 1탭 레퍼런스 연결',
        detail:
          '악보 스튜디오 상단에서 키·BPM·송폼을 입력하면 악보 상단에 큰 글씨로 표시됩니다. [유튜브] 패널에서 링크 칸을 비운 채 [연결]을 누르면 곡 제목(키 제외)으로 유튜브 영상이 바로 검색되며, 원하는 영상을 누르면 레퍼런스 링크로 즉시 연결됩니다. 연결 후 [노래만 듣기]·[영상 보기] 전환이 가능합니다.',
      },
    ],
  },
  {
    id: 'recommended',
    label: '선곡집·실시간 찬양',
    icon: Headphones,
    tone: 'ink',
    title: `3. 추천 선곡집 (${SONG_COUNT_LABEL}곡) & 실시간 찬양 · 베스트 듣기`,
    summary: `코드별 ${SONG_COUNT_LABEL}곡 선곡집과 유튜브 신곡·주간/월간 베스트를 앱 자체 뮤직 플레이어로 바로 들으세요.`,
    steps: [
      {
        heading: `추천 찬양 선곡집 (${SONG_COUNT_LABEL}곡 코드별 · 가나다순 · 인기 예배팀)`,
        detail:
          `10개 인기 예배팀 대표 찬양과 ${SONG_COUNT_LABEL}곡 코드별 전체 곡목록을 한눈에 보고 클릭 한 번으로 콘티에 담을 수 있습니다. 유튜브 공식 채널에 새 찬양이 올라오면 선곡집 목록 상단에도 자동 추가되어 [NEW] 배지로 표시됩니다.`,
      },
      {
        heading: '실시간 찬양 · 베스트 듣기 (유튜브 신곡 / 주간 / 월간 베스트)',
        detail:
          '홈 화면의 [실시간 찬양 · 베스트 듣기]에서 쇼츠·팟캐스트·설교가 자동 제외된 공식 찬양 신곡과 조회수 기준 [주간 베스트]·[월간 베스트]를 나누어 볼 수 있습니다.',
      },
      {
        heading: '앱 자체 하단 뮤직 플레이어 (전체 · 랜덤 재생 · 화면 유지)',
        detail:
          '유튜브 앱으로 나가지 않고 [전체 재생]·[랜덤 재생]·곡 선택으로 워십북 자체 플레이어에서 연속 감상하세요. 창을 닫고 다른 메뉴로 이동해도 재생이 유지되며, 반복·재생목록·노래만/영상 전환·잠금화면 컨트롤·모바일 [화면 유지]를 지원합니다.',
      },
    ],
  },
  {
    id: 'stage',
    label: '예배 뷰어·동기화',
    icon: Eye,
    tone: 'teal',
    title: '4. 예배 전용 뷰어 · 인도자 따라가기 · 역할별 뷰 · 발판 · 오프라인',
    summary: '무대 연주에 필요한 오프라인 저장, 블루투스 발판, 실시간 인도자 따라가기, 역할별 화면을 모두 담았습니다.',
    steps: [
      {
        heading: '오프라인 완전 저장 (예배당 와이파이 대비)',
        detail:
          '콘티를 열면 전곡 악보가 기기에 자동 캐싱되어 상단에 [오프라인 준비 ✓]로 표시됩니다. 예배당 인터넷이 끊겨도 저장된 콘티·악보·개인 필기(공유 링크 포함)로 끊김 없이 예배를 진행할 수 있습니다.',
      },
      {
        heading: '블루투스 페이지 터너(발판) & 빠른 스와이프',
        detail:
          '뷰어 상단 [발판 ON] 상태에서 AirTurn·PageFlip·Donner·Lekato 등 블루투스 발판의 표준 키(←/→, ↑/↓, PgUp/PgDn, Space/Enter)를 모두 지원합니다. 발판 버튼을 우클릭(길게)하면 좌/우 방향을 반전할 수 있습니다.',
      },
      {
        heading: '인도자 따라가기 (실시간 곡 · 사인 동기화)',
        detail:
          '뷰어 상단 [인도자 동기화]에서 인도자는 [인도자 송출], 팀원·방송실은 [인도자 따라가기]를 켜세요. 인도자가 곡을 넘기면 팀원 화면이 자동으로 따라가고, [후렴 반복]·[브릿지]·[조용히(기도)]·[엔딩] 실시간 사인도 즉시 전달됩니다.',
      },
      {
        heading: '역할별 뷰 모드 (세션 / 보컬 가사 전체화면 / 방송실 송출)',
        detail:
          '뷰어 상단에서 [세션](A4 악보·펜슬 필기·손바닥 방지), [보컬](큰 Key·송폼·가사만 보기 전체화면 모드), [방송실](2줄 자동 분할 16:9 자막 송출·블랙 화면 단축키 B) 모드를 기기별로 전환하세요. 모바일·아이패드 전체화면에서도 [돌아가기] 버튼으로 언제든 쉽게 빠져나올 수 있습니다.',
      },
    ],
  },
  {
    id: 'team',
    label: '팀·보관함 공유',
    icon: Users,
    tone: 'amber',
    title: '5. 찬양팀 실시간 공유 & 내 악보 보관함 공유',
    summary: '콘티는 원하는 찬양팀에만 선택 공유하고, 내가 모은 악보 보관함은 링크·QR·파일로 나눌 수 있습니다.',
    steps: [
      {
        heading: '찬양팀 만들기 & 1탭 팀원 승인',
        detail:
          '[찬양팀 · 계정]에서 팀을 만들고 초대 코드를 카톡으로 공유하세요. 팀원이 가입 신청하면 인도자 홈 화면 상단에 알림 카드가 뜨며 [바로 승인] 한 번으로 승인할 수 있습니다.',
      },
      {
        heading: '콘티별 공유 팀 선택 & 팀/개인 필기 분리',
        detail:
          '각 콘티 카드에서 [나만 보기] 또는 [특정 찬양팀]을 고를 수 있습니다. [팀 공유 노트]는 팀원 전체에 실시간 반영되고, [나만 보기] 필기는 본인 기기에만 따로 저장됩니다.',
      },
      {
        heading: '내 악보 보관함 정리 · 다중 담기 & 보관함 공유',
        detail:
          '[내 악보 보관함]에서 코드(음계/5도권)·제목·오래 안 부른 순으로 정리하고, 여러 곡을 체크해 콘티나 나만의 악보집에 일괄 추가할 수 있습니다. 상단 [내 보관함 공유]로 링크·PIN·QR·파일(.json) 공유도 가능합니다.',
      },
    ],
  },
  {
    id: 'ppt',
    label: '가사·PPT·인쇄',
    icon: Presentation,
    tone: 'ink',
    title: '6. 가사 자동 찾기 · 이미지 추출 · PPT 세밀 조절 & A4 출력',
    summary: '빈 곡 가사를 자동으로 먼저 찾아 채우고, 위치·크기를 직접 맞춰 방송실용 PPT를 만듭니다.',
    steps: [
      {
        heading: '가사 자동 찾기 → 이미지 추출 (OCR) & 2줄 정리',
        detail:
          '[가사 · PPT 생성]을 열면 ① 저장·보관함 가사를 즉시 불러오고, ② 비어 있는 곡은 공개 가사 DB에서 자동으로 찾아 2줄 정리까지 채웁니다. 없는 곡은 [이미지 가사 추출](AI OCR) 또는 [네이버] 버튼으로 빠르게 채울 수 있습니다.',
      },
      {
        heading: 'PPT 가사 위치 · 크기 세밀 조절 (드래그 + 슬라이더)',
        detail:
          '미리보기 화면의 가사 상자를 마우스·터치로 드래그해 옮기거나, 글자 크기(18~72pt, ±1pt 미세조정)·세로/가로 위치(X/Y)·상자 너비·줄 간격·정렬·반투명 배경 띠를 직접 조절할 수 있습니다. 설정은 자동 저장되며 다운로드되는 .pptx에 1:1 반영됩니다.',
      },
      {
        heading: 'A4 악보 출력 & 저작권 준수 안내',
        detail:
          '[A4 악보 출력]으로 콘티 표지·전곡 악보·필기 포함 여부를 골라 인쇄하거나 PDF로 저장할 수 있습니다. 업로드하는 악보·가사는 정식 구매 또는 CCLI 라이선스 등 적법한 이용 권한이 있는 자료를 사용해 주세요.',
      },
    ],
  },
  {
    id: 'tools',
    label: '연주 도구',
    icon: Guitar,
    tone: 'teal',
    title: '7. 연주 도구 (기타 튜너 · 피아노 건반 · 기타 코드표)',
    summary: '예배 전·리허설 중 홈 화면에서 바로 열 수 있는 오프라인 연주 보조 도구 모음입니다.',
    steps: [
      {
        heading: '기타 튜너 (마이크 자동 감지 & 6현 기준음)',
        detail:
          '홈 화면의 [기타 튜너](바늘형 다이얼 아이콘)를 누르면 마이크 자동 음정 감지와 E-A-D-G-B-e 6현 기준음 재생으로 빠르게 조율할 수 있습니다. 도구 창 상단 탭에서 피아노·코드표로 바로 전환할 수 있습니다.',
      },
      {
        heading: '피아노 건반 (2옥타브 코드 하이라이트 & 소리 재생)',
        detail:
          '홈 화면 [피아노]를 열면 C3~C5 2옥타브 건반을 직접 눌러 단음을 듣거나, 근음(C~B)과 코드 종류(Major, m, 7, maj7, m7, sus4, add9, dim, 6)를 골라 구성음 위치(진한 초록색 점=근음)·계이름·코드 소리를 오프라인에서도 바로 확인할 수 있습니다.',
      },
      {
        heading: '기타 코드표 (운지 다이어그램 · 슬래시 코드 · 스트럼 듣기)',
        detail:
          '홈 화면 [기타 코드]에서 모르는 코드를 검색하거나 근음·종류별로 찾을 수 있습니다. 예배 필수 슬래시 코드(D/F#, G/B, C/E, A/C# 등)까지 바레·프렛 번호·손가락 번호·개방현(○)/뮤트(×)로 표시하며 [스트럼 듣기]로 소리를 확인할 수 있습니다.',
      },
    ],
  },
]

const FAQ_ITEMS = [
  {
    q: '유튜브 레퍼런스를 일일이 링크 복사하지 않고 연결할 수 있나요?',
    a: '네! 악보 스튜디오에서 [유튜브]를 열고 링크 칸이 비어 있는 상태에서 [연결]을 누르면 노래 제목(키 제외)으로 유튜브 영상을 바로 검색해 1탭으로 레퍼런스에 연결할 수 있습니다.',
  },
  {
    q: '가사 PPT를 만들 때 일일이 타이핑해야 하나요?',
    a: '아니요! [가사 · PPT 생성]을 열면 보관함에 저장된 가사를 먼저 불러오고, 비어 있는 곡은 공개 가사 DB에서 자동으로 찾아 2줄 정리까지 채워줍니다. 검색되지 않는 곡만 [이미지 가사 추출]이나 [네이버] 검색으로 보완하시면 됩니다.',
  },
  {
    q: '공유 링크로 콘티를 받은 팀원도 결제를 해야 하나요?',
    a: '아니요! 콘티를 만들어 관리하는 인도자만 7일(1주일) 무료 체험 후 1년 이용권(₩15,000 / $12, 자동결제 없음)이 필요하며, 공유 링크로 받은 팀원들은 무료로 열람할 수 있습니다.',
  },
  {
    q: '실수로 콘티나 악보집을 삭제했어요. 되돌릴 수 있나요?',
    a: '네! 삭제한 콘티와 나만의 악보집은 홈 상단의 [🗑 휴지통]에 30일간 보관됩니다. 휴지통을 열어 [복원]을 누르면 곡과 필기 그대로 되돌아옵니다.',
  },
  {
    q: '예배당 와이파이가 약하거나 끊겨도 악보를 볼 수 있나요?',
    a: '네! 예배 전에 콘티를 한 번 열어 상단에 [오프라인 준비 ✓]가 표시되면 기기에 악보가 캐싱됩니다. 이후 인터넷이 끊겨도 뷰어에서 전곡 악보와 개인 필기를 그대로 사용할 수 있습니다.',
  },
  {
    q: '모바일에서 실시간 찬양을 들을 때 화면이 꺼지면 멈춰요.',
    a: '모바일 브라우저는 화면이 잠기면 YouTube 재생을 자동으로 일시정지할 수 있습니다. 하단 플레이어의 [화면 유지] 버튼을 켜두시면 화면이 꺼지지 않고 연속 재생되며, 잠금화면 컨트롤도 지원됩니다.',
  },
  {
    q: '로그아웃하면 내가 작업했던 콘티나 악보가 삭제되나요?',
    a: '아니요! 공용 아이패드 등에서 보이지 않도록 비로그인 상태에서만 화면에 숨겨집니다. 본인 계정으로 다시 로그인하면 기존 콘티·악보집·보관함·휴지통이 그대로 복원됩니다.',
  },
]

export default function UserGuideModal({
  isOpen,
  onClose,
  user,
  onOpenAuth,
  onOpenInstallGuide,
  onOpenRecommended,
}) {
  const [selectedCategory, setSelectedCategory] = useState('all')

  const visibleSections = useMemo(() => {
    if (selectedCategory === 'all') return GUIDE_SECTIONS
    if (selectedCategory === 'faq') return []
    return GUIDE_SECTIONS.filter((s) => s.id === selectedCategory)
  }, [selectedCategory])

  if (!isOpen) return null

  return (
    <div
      id="user-guide-modal"
      className="modal-backdrop no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-guide-title"
    >
      <div className="modal-panel modal-xl user-guide-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <div className="modal-title-status-row">
              <h2 id="user-guide-title">
                <HelpCircle size={19} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                워십북 (Worship-Book) 사용설명서
              </h2>
            </div>
            <p className="modal-subtitle">
              찬양 인도자 · 악기팀 · 보컬 · 방송실을 위한 최신 기능 안내서입니다.
            </p>
          </div>
          <button
            id="btn-close-user-guide"
            type="button"
            className="icon-btn-subtle"
            onClick={onClose}
            aria-label="사용설명서 닫기"
          >
            <X size={20} />
          </button>
        </header>

        <div className="modal-body user-guide-body">
          {/* Quick Action Shortcut Banner */}
          <div className="guide-quick-strip">
            <div className="guide-quick-strip-text">
              <Sparkles size={15} />
              <span>
                {user
                  ? `${user.name}님 환영합니다! 원하는 항목을 눌러 최신 기능을 확인해 보세요.`
                  : '처음 오셨나요? 먼저 로그인하시면 콘티·악보집·보관함이 안전하게 저장됩니다.'}
              </span>
            </div>
            <div className="guide-quick-strip-btns">
              {!user && onOpenAuth && (
                <button
                  type="button"
                  className="btn-primary-sm"
                  onClick={() => {
                    onClose()
                    onOpenAuth()
                  }}
                >
                  <LogIn size={13} />
                  <span>로그인 · 회원가입</span>
                </button>
              )}
              {onOpenInstallGuide && (
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => {
                    onClose()
                    onOpenInstallGuide()
                  }}
                >
                  <Download size={13} />
                  <span>홈 화면 앱 설치</span>
                </button>
              )}
              {onOpenRecommended && (
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => {
                    onClose()
                    onOpenRecommended()
                  }}
                >
                  <BookOpen size={13} />
                  <span>추천 찬양 선곡집</span>
                </button>
              )}
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="guide-cat-pills" role="tablist" aria-label="사용설명서 목차">
            <button
              id="guide-cat-all"
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'all'}
              className={`guide-cat-pill ${selectedCategory === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedCategory('all')}
            >
              전체 보기
            </button>
            {GUIDE_SECTIONS.map((sec) => (
              <button
                key={sec.id}
                id={`guide-cat-${sec.id}`}
                type="button"
                role="tab"
                aria-selected={selectedCategory === sec.id}
                className={`guide-cat-pill ${selectedCategory === sec.id ? 'active' : ''}`}
                onClick={() => setSelectedCategory(sec.id)}
              >
                {sec.label}
              </button>
            ))}
            <button
              id="guide-cat-faq"
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'faq'}
              className={`guide-cat-pill ${selectedCategory === 'faq' ? 'active' : ''}`}
              onClick={() => setSelectedCategory('faq')}
            >
              자주 묻는 질문 (FAQ)
            </button>
          </div>

          {/* Step-by-Step Guide Cards */}
          {visibleSections.length > 0 && (
            <div className="guide-sections-grid">
              {visibleSections.map((sec) => {
                const Icon = sec.icon
                return (
                  <article key={sec.id} className={`guide-section-card tone-${sec.tone}`}>
                    <div className="guide-section-head">
                      <span className="guide-section-icon" aria-hidden="true">
                        <Icon size={18} />
                      </span>
                      <div>
                        <h3>{sec.title}</h3>
                        <p>{sec.summary}</p>
                      </div>
                    </div>
                    <ol className="guide-step-list">
                      {sec.steps.map((step, idx) => (
                        <li key={step.heading}>
                          <span className="guide-step-num">{idx + 1}</span>
                          <div>
                            <strong>{step.heading}</strong>
                            <p>{step.detail}</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </article>
                )
              })}
            </div>
          )}

          {/* FAQ Section */}
          {(selectedCategory === 'all' || selectedCategory === 'faq') && (
            <section className="guide-faq-section" aria-label="자주 묻는 질문">
              <div className="guide-faq-head">
                <CheckCircle2 size={16} />
                <h3>자주 묻는 질문 (FAQ)</h3>
              </div>
              <div className="guide-faq-list">
                {FAQ_ITEMS.map((faq) => (
                  <div key={faq.q} className="guide-faq-item">
                    <strong>Q. {faq.q}</strong>
                    <p>A. {faq.a}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Bottom Quick Reference Icon Legend */}
          <div className="guide-footer-legend">
            <span><Lock size={12} /> 비로그인 시 이전 작업 비공개 보호</span>
            <span><CloudOff size={12} /> 오프라인 자동 저장</span>
            <span><Footprints size={12} /> 블루투스 발판 지원</span>
            <span><Radio size={12} /> 인도자 따라가기 · 역할별 뷰</span>
            <span><Trash2 size={12} /> 휴지통 30일 복원</span>
            <span><Tablet size={12} /> iPad · 폰 · PC 최적화</span>
            <span><FolderHeart size={12} /> 나만의 악보집 &amp; 보관함 공유</span>
            <span><Share2 size={12} /> 팀 실시간 동기화</span>
            <span><Printer size={12} /> A4 인쇄 &amp; PPT 제작</span>
            <span><TunerIcon size={12} /> 기타 튜너</span>
            <span><Piano size={12} /> 피아노 건반</span>
            <span><Guitar size={12} /> 기타 코드표</span>
          </div>

          <p className="guide-feedback-note">
            개선하고 싶은 점이 있으면{' '}
            <a href="mailto:ncdavid1978@gmail.com">ncdavid1978@gmail.com</a>으로 메일 주시면 추후 반영할 수 있도록 하겠습니다.
          </p>
        </div>
      </div>
    </div>
  )
}

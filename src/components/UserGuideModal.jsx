import React, { useMemo, useState } from 'react'
import {
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  FolderHeart,
  HelpCircle,
  Lock,
  LogIn,
  PenTool,
  Presentation,
  Printer,
  Search,
  Share2,
  Sparkles,
  Tablet,
  Users,
  X,
} from 'lucide-react'

const GUIDE_SECTIONS = [
  {
    id: 'start',
    label: '빠른 시작',
    icon: LogIn,
    tone: 'teal',
    title: '1. 회원가입 · 로그인 & 앱처럼 설치하기',
    summary: '로그인해야 내 콘티와 악보 보관함이 안전하게 보호되고 모든 기기에서 실시간 동기화됩니다.',
    steps: [
      {
        heading: '이메일 회원가입 & 자동 로그인',
        detail:
          '상단 [로그인 · 회원가입] 버튼을 눌러 이메일과 비밀번호로 바로 가입하세요. 자동 로그인을 켜두면 다음부터 다시 입력할 필요가 없고, 로그아웃 상태에서는 개인정보 보호를 위해 이전 작업 내용이 화면에 보이지 않습니다.',
      },
      {
        heading: '아이패드 · 핸드폰 홈 화면에 무료 앱으로 설치',
        detail:
          '상단 [앱 설치] 버튼을 누르면 사파리(iPad/iPhone) 또는 크롬(안드로이드)에서 홈 화면에 워십북 아이콘을 추가하는 방법을 안내합니다. 홈 화면 앱으로 열면 주소창 없는 전체화면으로 예배할 수 있습니다.',
      },
      {
        heading: '새 기능이 추가되었을 때 업데이트 방법',
        detail:
          '홈 화면 바로가기 앱에서 최신 기능을 반영하려면 화면을 아래로 살짝 당겨 새로고침하거나, 앱을 완전히 닫았다가 다시 여시면 즉시 최신 버전이 적용됩니다.',
      },
    ],
  },
  {
    id: 'conti',
    label: '콘티·악보',
    icon: Search,
    tone: 'amber',
    title: '2. 예배 콘티 만들기 & 악보 추가 · 정리',
    summary: '웹 이미지 검색, 사진/PDF 업로드, 내 악보 보관함에서 1초 만에 A4 악보를 채워 넣을 수 있습니다.',
    steps: [
      {
        heading: '새 콘티 만들고 악보 넣기',
        detail:
          '[새 예배 콘티 만들기]를 누른 뒤 [악보 검색 · 추가]에서 곡명을 검색해 클릭 한 번으로 추가하거나, 직접 찍은 악보 사진·PDF 파일을 올릴 수 있습니다.',
      },
      {
        heading: '키(Key) · 템포(BPM) · 송폼(Song Form) 입력',
        detail:
          '악보 스튜디오 상단에서 곡의 키(Key)와 BPM을 수정할 수 있습니다. 곡 송폼(Intro → V1 → C → B 등)은 필요할 때 [송폼] 버튼을 눌러 직접 입력하면 악보 상단에 큰 글씨로 깔끔하게 표시됩니다.',
      },
      {
        heading: '유튜브 레퍼런스 연결 (영상 보기 · 소리만 듣기)',
        detail:
          '곡마다 유튜브 링크를 연결해 두면 팀원들이 악보를 보면서 바로 원곡을 들을 수 있습니다. [소리만] 모드로 전환하면 영상 화면을 숨기고 악보를 넓게 보면서 10초 이동·배속(0.75x~1.25x)으로 연습할 수 있습니다.',
      },
    ],
  },
  {
    id: 'recommended',
    label: '추천 선곡집',
    icon: BookOpen,
    tone: 'ink',
    title: '3. 추천 찬양 선곡집 (인기 예배팀 · 405곡 곡목록)',
    summary: '콘티 짤 때 곡이 떠오르지 않을 때, 인기 예배팀별·가나다순·코드별로 훑어보고 바로 담아보세요.',
    steps: [
      {
        heading: '인기 예배팀별 (10팀) & 실시간 신곡 자동 업데이트',
        detail:
          '마커스워십 · 잔치공동체 · 아이자야61 · 예수전도단 · 피아워십 · 예람워십 · 위러브 · 제이어스 · 팀룩워십 · 어노인팅 10개 팀의 대표곡과 공식 유튜브 최신곡이 자동으로 업데이트됩니다. 목록은 제목만 깔끔하게 보이며, 곡을 누르면 바로 들을 수 있습니다.',
      },
      {
        heading: '곡목록만 보기 (405곡)',
        detail:
          '옛날 종이 찬양집 목차처럼 코드(Key) + 노래 제목만 2열로 한눈에 볼 수 있습니다. 가나다순(ㄱ~ㅎ), 코드(Key)별, 최신 찬양만 필터로 빠르게 찾고 [+ 담기]로 콘티에 바로 추가하세요.',
      },
      {
        heading: '가사·주제별 & 추천 4곡 세트',
        detail:
          '떠오르는 가사 한 줄(예: "당연한 것", "광야")로 검색하거나, 키 흐름과 템포가 맞춰진 [4곡 세트]를 클릭 한 번으로 통째로 콘티에 담을 수 있습니다.',
      },
    ],
  },
  {
    id: 'pencil',
    label: '아이패드 필기',
    icon: PenTool,
    tone: 'teal',
    title: '4. 애플 펜슬 필기 & 예배 전용 전체화면 뷰어',
    summary: '11인치 · 13인치 아이패드에서 종이 악보처럼 필기하고, 예배 시간에는 메뉴 없이 전체화면으로 보세요.',
    steps: [
      {
        heading: '펜슬 전용 모드 (손바닥 터치 방지)',
        detail:
          '하단 필기 툴바에서 [펜슬 전용]을 켜면 손바닥이 화면에 닿아도 텍스트 선택이나 오터치가 발생하지 않고 오직 애플 펜슬로만 매끄럽게 필기할 수 있습니다. 스탬프(반복, 빌드업, 조용히 등)와 형광펜도 지원합니다.',
      },
      {
        heading: '팀 공유 노트 vs 나만 보기 개인 노트',
        detail:
          '필기할 때 [팀 공유 노트]를 선택하면 같은 찬양팀원 기기에 실시간으로 공유되고, [나만 보기]를 선택하면 내 기기에만 따로 저장됩니다. (예: 건반 코드 메모는 나만 보기, 전체 반복 표시는 팀 공유!)',
      },
      {
        heading: '예배 전용 뷰어 & 무대 다크모드',
        detail:
          '[예배 전용 뷰어]를 누르면 편집 메뉴가 모두 숨겨지고 A4 악보만 화면 가득 표시됩니다. 좌우 스와이프로 곡을 넘기고, 어두운 예배당에서는 달(🌙) 아이콘으로 무대 다크모드를 켜보세요.',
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
          '[찬양팀 · 계정]에서 팀을 만들고 초대 코드를 카톡으로 공유하세요. 팀원이 초대 코드로 가입 신청하면 인도자 홈 화면 맨 위에 알림 카드가 뜨며 [바로 승인] 버튼 한 번으로 승인할 수 있습니다.',
      },
      {
        heading: '콘티별 공유 팀 선택 & 수정 권한 보호',
        detail:
          '홈 화면 각 콘티 카드의 [공유 팀]에서 [나만 보기(개인)] 또는 [특정 찬양팀]을 선택하세요. 콘티 곡 추가·삭제는 만든 인도자만 가능하며, 팀원은 안전하게 열람하고 팀 공유 노트를 남길 수 있습니다.',
      },
      {
        heading: '내 악보 보관함 정리 & 보관함 공유하기',
        detail:
          '사용한 악보는 [내 악보 보관함]에 자동 정리되어 코드(음계/5도권)·제목·오래 안 부른 순으로 정렬하고 크게 미리볼 수 있습니다. 상단 [내 보관함 공유]를 누르면 링크 · PIN · QR 코드 · 카카오톡 안내문 · 파일(.json)로 다른 사람에게 보관함을 통째로 공유할 수 있습니다.',
      },
    ],
  },
  {
    id: 'ppt',
    label: '가사·PPT·인쇄',
    icon: Presentation,
    tone: 'ink',
    title: '6. 가사 고속 추출 · 방송실 PPT 제작 & A4 출력',
    summary: '완성된 콘티에서 가사를 뽑아 방송실용 PPT 파일을 자동 생성하고, 표지 포함 A4 악보를 인쇄하세요.',
    steps: [
      {
        heading: '가사 추출 · 가사 검색 & 2줄 자동 정리',
        detail:
          '[가사 · PPT 생성]에서 [가사 추출]을 누르면 이미지 악보의 가사를 빠르게 읽어옵니다. 한 번 저장된 가사는 내 악보 보관함에 기억되어 다음 예배 때는 0초 만에 불러옵니다. [가사 검색]과 [2줄 정리]로 방송 자막용 줄바꿈도 1초 만에 정리됩니다.',
      },
      {
        heading: '방송실 PPT (.pptx) 원클릭 다운로드',
        detail:
          '배경 테마(다크/네이비/화이트 등), 화면 비율(16:9 / 4:3), 슬라이드당 줄 수(2줄/4줄), 글자 크기를 미리보기로 확인한 뒤 [PPT 다운로드]를 누르면 바로 방송실에서 쓸 수 있는 파워포인트 파일이 생성됩니다.',
      },
      {
        heading: 'A4 악보 출력',
        detail:
          '[A4 악보 출력]을 누르면 콘티 순서 표지 + 전곡 악보 + 필기 표시 포함 여부를 골라 A4 세로 규격에 맞춰 깔끔하게 인쇄하거나 PDF로 저장할 수 있습니다.',
      },
    ],
  },
]

const FAQ_ITEMS = [
  {
    q: '로그아웃하면 내가 작업했던 콘티나 악보가 삭제되나요?',
    a: '아니요! 공용 아이패드나 다른 사람이 볼 수 없도록 비로그인 상태에서만 화면에 숨겨집니다. 본인 계정으로 다시 로그인하면 기존 콘티와 내 악보 보관함이 그대로 복원됩니다.',
  },
  {
    q: '다른 찬양팀원에게 콘티를 링크로만 잠깐 보여주고 싶어요.',
    a: '[팀 공유 · 초대] 메뉴에서 [비밀번호(PIN) 전용] 또는 [하이브리드]를 선택해 링크와 PIN 4자리를 카카오톡으로 보내면, 회원가입 없는 객원 세션도 전용 뷰어로 악보를 볼 수 있습니다.',
  },
  {
    q: '계속 무료로 사용할 수 있나요?',
    a: '네! 웹 브라우저 접속과 아이패드·핸드폰 홈 화면 앱 설치 모두 무료로 사용하실 수 있습니다.',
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
              찬양 인도자 · 악기팀 · 싱어 · 방송실을 위한 핵심 기능 안내서입니다.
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
                  ? `${user.name}님 환영합니다! 원하는 항목을 눌러 바로 확인해 보세요.`
                  : '처음 오셨나요? 먼저 로그인하시면 콘티와 악보 보관함이 안전하게 저장됩니다.'}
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
            <span><Tablet size={12} /> iPad 11·13인치 · 폰 · PC 최적화</span>
            <span><Eye size={12} /> 예배 전용 전체화면 뷰어</span>
            <span><FolderHeart size={12} /> 내 악보 보관함 공유</span>
            <span><Share2 size={12} /> 팀 실시간 동기화</span>
            <span><Printer size={12} /> A4 인쇄 & PPT 제작</span>
          </div>
        </div>
      </div>
    </div>
  )
}

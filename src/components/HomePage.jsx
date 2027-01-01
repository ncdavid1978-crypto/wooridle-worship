import React, { useEffect, useMemo, useState } from 'react'
import {
  Bell,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Cloud,
  CloudOff,
  Copy,
  Crown,
  Download,
  Eye,
  FolderHeart,
  Guitar,
  Headphones,
  HelpCircle,
  Lock,
  LogIn,
  Moon,
  Music2,
  PenTool,
  Piano,
  Plus,
  Presentation,
  Printer,
  RefreshCw,
  Search,
  Share2,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react'
import { isSupabaseConfigured } from '../utils/authApi'
import { getContiStageMeta } from '../utils/storage'
import MusicToolsModal from './MusicToolsModal'
import TunerIcon from './TunerIcon'
import { InstallAppBanner } from './InstallAppGuide'

const ROSTER_ROLES = [
  { key: 'leader', label: '인도' },
  { key: 'keys', label: '건반' },
  { key: 'guitar', label: '기타' },
  { key: 'bass', label: '베이스' },
  { key: 'drums', label: '드럼' },
  { key: 'vocal', label: '싱어' },
]

const CONTI_TEMPLATES = ['주일예배', '금요기도회', '청년·학생부']

export default function HomePage({
  contis,
  songbooks = [],
  activeConti,
  user,
  teams = [],
  activeTeam,
  pendingCount,
  pendingRequests = [],
  approvalBusy = false,
  syncStatus = 'idle',
  syncError = '',
  needsTeamColumnSql = false,
  libraryCount = 0,
  recommendedCount = 0,
  newReleaseCount = 0,
  stageDark,
  pwa,
  onManualSync,
  onCopyTeamSyncSql,
  onToggleStageDark,
  onOpenEditor,
  onOpenViewer,
  onOpenDemoViewer,
  onOpenSearch,
  onOpenLibrary,
  onOpenSongbooks,
  onOpenRecommended,
  onOpenLiveWorship,
  onOpenSermonRecommend,
  onOpenLyricsPpt,
  onOpenShare,
  onOpenPrint,
  onOpenTeam,
  onOpenInstallGuide,
  onOpenUserGuide,
  onQuickMemberAction,
  onApproveAllPending,
  onRefreshTeams,
  onCreateConti,
  onDuplicateConti,
  onTogglePracticeCheck,
  onUpdateContiRoster,
  onDeleteConti,
  trashCount = 0,
  onOpenTrash,
  onOpenLegal,
  entitlement = null,
  onOpenUpgrade,
  isOwner = false,
  onOpenAdmin,
  onChangeContiTeam,
  onSelectContiAndOpen,
}) {
  const [appShareCopied, setAppShareCopied] = useState(false)
  const [contiQuery, setContiQuery] = useState('')
  const [openRosterId, setOpenRosterId] = useState('')
  const [activeToolTab, setActiveToolTab] = useState('') // '' | 'tuner' | 'piano' | 'guitar'
  const [rosterDraft, setRosterDraft] = useState({})
  const [expandedContiIds, setExpandedContiIds] = useState({})
  const toggleExpandConti = (contiId) =>
    setExpandedContiIds((prev) => ({ ...prev, [contiId]: !prev[contiId] }))
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  )

  useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const filteredContis = useMemo(() => {
    const q = contiQuery.trim().toLowerCase()
    if (!q) return contis
    return contis.filter((c) => {
      const hay = [
        c.title,
        c.date,
        c.leader,
        c.theme,
        ...(c.songs || []).map((s) => `${s.title} ${s.key}`),
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [contis, contiQuery])

  const songCountLabel = Number(recommendedCount || 0).toLocaleString('ko-KR')

  const handleShareApp = async () => {
    const shareUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://worshipbook.app/'
    const shareText = `📖 워십북 (Worship-Book)\n찬양 콘티 · 코드별 선곡집(${songCountLabel}곡) · 나만의 악보집 · 애플 펜슬 필기 · PPT 가사 제작까지 한 번에!\n👉 ${shareUrl}`

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: '워십북 (Worship-Book) — 찬양팀 예배 콘티·악보 앱',
          text: `찬양 콘티 · 코드별 선곡집(${songCountLabel}곡) · 나만의 악보집 앱`,
          url: shareUrl,
        })
        return
      } catch (err) {
        if (err?.name === 'AbortError') return
      }
    }

    let ok = false
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText)
        ok = true
      }
    } catch {
      ok = false
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea')
        ta.value = shareText
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        ok = document.execCommand('copy')
        document.body.removeChild(ta)
      } catch {
        ok = false
      }
    }
    if (ok) {
      setAppShareCopied(true)
      setTimeout(() => setAppShareCopied(false), 2000)
    }
  }

  // Balanced 2-group launcher (4 + 6 = 10 items — even rows on mobile/tablet/desktop, zero duplicate Team tile)
  const worshipMenuItems = [
    {
      id: 'menu-studio',
      title: '악보 스튜디오',
      description: '콘티 편집 · 송폼 · 애플 펜슬 필기',
      icon: PenTool,
      tone: 'ink',
      onClick: onOpenEditor,
    },
    {
      id: 'menu-viewer',
      title: '예배 전용 뷰어',
      description: '오프라인 · 발판 · 인도자 동기화 · 역할별 뷰',
      icon: Eye,
      tone: 'teal',
      onClick: onOpenViewer,
    },
    {
      id: 'menu-search',
      title: '악보 검색 · 추가',
      description: '내 보관함 · 웹 검색 · 사진/파일 추가',
      icon: Search,
      tone: 'amber',
      onClick: onOpenSearch,
    },
    {
      id: 'menu-songbooks',
      title: '나만의 악보집',
      description: user
        ? '맞춤 악보집 제작 · 코드 정렬 · 책자 인쇄'
        : '로그인 후 나만의 맞춤 찬양 악보집 만들기',
      icon: BookMarked,
      tone: 'amber',
      badge: user && songbooks.length > 0 ? `${songbooks.length}권` : null,
      onClick: onOpenSongbooks,
    },
  ]

  const discoveryMenuItems = [
    {
      id: 'menu-library',
      title: '내 악보 보관함',
      description: '다중 업로드 · 코드/제목 정렬 · 보관함 공유',
      icon: FolderHeart,
      tone: 'teal',
      badge: user && libraryCount > 0 ? libraryCount : null,
      onClick: onOpenLibrary,
    },
    {
      id: 'menu-recommended',
      title: '추천 찬양 선곡집',
      description: `인기 예배팀 · 코드별 곡목록(${songCountLabel}곡)`,
      icon: BookOpen,
      tone: 'ink',
      badge: recommendedCount > 0 ? songCountLabel : null,
      onClick: onOpenRecommended,
    },
    {
      id: 'menu-live-worship',
      title: '실시간 찬양 · 베스트 듣기',
      description: '유튜브 신곡 · 주간/월간 베스트 · 앱 플레이어',
      icon: Headphones,
      tone: 'teal',
      badge: newReleaseCount > 0 ? `NEW ${newReleaseCount}` : null,
      onClick: onOpenLiveWorship,
    },
    {
      id: 'menu-sermon-recommend',
      title: '말씀 · 설교 찬양 추천',
      description: '콘티·결단찬양 추천 · 최근 찬양집회 콘티',
      icon: Sparkles,
      tone: 'amber',
      badge: 'AI',
      onClick: onOpenSermonRecommend,
    },
    {
      id: 'menu-lyrics-ppt',
      title: '가사 · PPT 생성',
      description: '콘티 가사 추출 · 방송실 PPT 자동 제작',
      icon: Presentation,
      tone: 'amber',
      onClick: onOpenLyricsPpt,
    },
    {
      id: 'menu-share',
      title: '팀 공유 · 초대',
      description: '공유 링크 · PIN 잠금 · 카카오톡 복사',
      icon: Share2,
      tone: 'teal',
      onClick: onOpenShare,
    },
    {
      id: 'menu-print',
      title: 'A4 악보 출력',
      description: '콘티 표지 포함 전곡 A4 세로 인쇄',
      icon: Printer,
      tone: 'ink',
      onClick: onOpenPrint,
    },
  ]

  const openRosterEditor = (conti) => {
    if (openRosterId === conti.id) {
      setOpenRosterId('')
      return
    }
    const meta = getContiStageMeta(conti)
    setRosterDraft(meta.roster || {})
    setOpenRosterId(conti.id)
  }

  const saveRosterEditor = (contiId) => {
    onUpdateContiRoster?.(contiId, rosterDraft)
    setOpenRosterId('')
  }

  const renderContisSection = () => (
    <section className="home-section" aria-labelledby="home-contis-heading">
      <div className="home-section-head home-contis-head">
        <div>
          <h2 id="home-contis-heading">
            내 예배 콘티 {user ? `(${contis.length})` : ''}
          </h2>
          <p>
            {user
              ? '이번 주 예배 콘티를 바로 열거나 복제·연습 체크·봉사자 배정을 관리하세요'
              : '로그인하시면 내 콘티와 팀 공유 콘티가 안전하게 표시됩니다'}
          </p>
        </div>
        {user && (
          <div className="home-contis-head-actions">
            {onOpenTrash && (
              <button
                id="btn-home-trash"
                type="button"
                className="btn-secondary-sm"
                onClick={onOpenTrash}
                title="삭제한 콘티·악보집을 30일간 보관하는 휴지통"
              >
                <Trash2 size={14} />
                <span>휴지통 ({trashCount})</span>
              </button>
            )}
            <button
              id="btn-home-new-conti"
              type="button"
              className="btn-primary-sm home-new-btn"
              onClick={() => onCreateConti?.()}
            >
              <Plus size={15} />
              <span>새 콘티</span>
            </button>
          </div>
        )}
      </div>

      {/* Quick Search + Worship Templates (when logged in) */}
      {user && (
        <div className="home-conti-toolbar">
          <div className="home-conti-search">
            <Search size={14} />
            <input
              id="input-home-conti-search"
              type="search"
              value={contiQuery}
              onChange={(e) => setContiQuery(e.target.value)}
              placeholder="콘티 제목 · 날짜 · 수록곡으로 빠른 검색..."
            />
          </div>
          <div className="home-template-pills" role="group" aria-label="예배 템플릿으로 바로 만들기">
            {CONTI_TEMPLATES.map((tpl) => (
              <button
                key={tpl}
                type="button"
                className="home-template-pill"
                onClick={() => onCreateConti?.(tpl)}
                title={`오늘 날짜의 「${tpl}」 콘티 바로 만들기`}
              >
                + {tpl}
              </button>
            ))}
          </div>
        </div>
      )}

      {!user ? (
        <div id="home-login-gate-card" className="home-empty-contis home-login-gate-card">
          <Lock size={26} />
          <strong>로그인 후 내 콘티와 팀 공유 콘티를 확인하세요</strong>
          <p>
            비로그인 상태에서는 개인정보 보호를 위해 이전 작업과 보관함이 표시되지 않습니다.
          </p>
        </div>
      ) : filteredContis.length === 0 ? (
        <div className="home-empty-contis">
          <Music2 size={28} />
          <strong>{contiQuery ? '검색 결과가 없습니다' : '아직 저장된 예배 콘티가 없습니다'}</strong>
          <p>
            {contiQuery
              ? '다른 제목이나 곡명으로 검색해 보세요.'
              : '새 콘티를 만들고 찬양 악보를 추가해 팀원들과 공유해 보세요.'}
          </p>
          {!contiQuery && (
            <button type="button" className="btn-primary" onClick={() => onCreateConti?.()}>
              <Plus size={16} />
              <span>첫 예배 콘티 만들기</span>
            </button>
          )}
        </div>
      ) : (
        <div className="home-conti-grid">
          {filteredContis.map((conti) => {
            const isCurrent = conti.id === activeConti?.id
            const sharedTeam = teams.find((t) => t.id === conti.teamId) || null
            const isReadOnlyTeamConti = Boolean(user?.id && conti.ownerId && conti.ownerId !== user.id)
            const stageMeta = getContiStageMeta(conti)
            const practicedList = stageMeta.practiced || []
            const myPracticed = Boolean(
              user &&
                practicedList.some(
                  (p) => (p.id && p.id === user.id) || (p.name && p.name === user.name)
                )
            )
            const rosterEntries = ROSTER_ROLES.filter((r) => String(stageMeta.roster?.[r.key] || '').trim())
            const isRosterOpen = openRosterId === conti.id
            const isExpanded = Boolean(expandedContiIds[conti.id])
            const visibleSongs = isExpanded ? conti.songs : conti.songs.slice(0, 5)

            return (
              <article
                key={conti.id}
                className={`home-conti-card ${isCurrent ? 'is-active' : ''}`}
              >
                <div className="home-conti-card-head">
                  <div className="home-conti-card-top">
                    <span className="home-conti-date">{conti.date || '날짜 미정'}</span>
                    <span className="home-conti-count">{conti.songs.length}곡</span>
                  </div>
                  <h3 className="home-conti-title">{conti.title}</h3>
                  {conti.songs.length > 0 && (
                    <ol className="home-conti-song-list">
                      {visibleSongs.map((song, sIdx) => (
                        <li key={song.id || sIdx} className="home-conti-song-row">
                          <span className="home-conti-song-num">{sIdx + 1}</span>
                          {song.key && <span className="home-conti-song-key">{song.key}</span>}
                          <span className="home-conti-song-name">{song.title}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  {conti.songs.length > 5 && (
                    <button
                      type="button"
                      className="home-conti-song-more"
                      onClick={() => toggleExpandConti(conti.id)}
                    >
                      {isExpanded
                        ? '접기 ▲'
                        : `전체 ${conti.songs.length}곡 보기 (+${conti.songs.length - 5}곡) ▼`}
                    </button>
                  )}
                </div>

                {/* Practice Check-in + Weekly Roster Summary Row */}
                <div className="home-conti-collab-row">
                  {onTogglePracticeCheck && (
                    <button
                      type="button"
                      className={`home-practice-chip ${myPracticed ? 'is-checked' : ''}`}
                      onClick={() => onTogglePracticeCheck(conti.id)}
                      title={
                        practicedList.length > 0
                          ? `연습 완료: ${practicedList.map((p) => p.name).join(', ')}`
                          : '악보 확인 및 연습 완료 체크'
                      }
                    >
                      <CheckCircle2 size={13} />
                      <span>
                        {myPracticed ? '연습 완료 ✓' : '연습 체크'}
                        {practicedList.length > 0 ? ` (${practicedList.length})` : ''}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    className={`home-roster-chip ${rosterEntries.length > 0 ? 'has-data' : ''}`}
                    onClick={() => openRosterEditor(conti)}
                    title="주차별 봉사자(인도·건반·기타·베이스·드럼·싱어) 배정표 보기/수정"
                  >
                    <ClipboardList size={13} />
                    <span>
                      {rosterEntries.length > 0 ? `봉사자 ${rosterEntries.length}파트` : '봉사자 배정'}
                    </span>
                  </button>
                </div>

                {/* Compact Roster Badges (when assigned) */}
                {rosterEntries.length > 0 && !isRosterOpen && (
                  <div className="home-roster-summary">
                    {rosterEntries.map((r) => (
                      <span key={r.key} className="home-roster-tag">
                        <em>{r.label}</em> {stageMeta.roster[r.key]}
                      </span>
                    ))}
                  </div>
                )}

                {/* Inline Roster Editor Pop-down */}
                {isRosterOpen && (
                  <div className="home-roster-editor">
                    <div className="home-roster-grid">
                      {ROSTER_ROLES.map((r) => (
                        <label key={r.key} className="home-roster-field">
                          <span>{r.label}</span>
                          <input
                            type="text"
                            disabled={isReadOnlyTeamConti}
                            value={rosterDraft[r.key] || ''}
                            onChange={(e) =>
                              setRosterDraft((prev) => ({ ...prev, [r.key]: e.target.value }))
                            }
                            placeholder="이름"
                          />
                        </label>
                      ))}
                    </div>
                    <div className="home-roster-actions">
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        onClick={() => setOpenRosterId('')}
                      >
                        닫기
                      </button>
                      {!isReadOnlyTeamConti && (
                        <button
                          type="button"
                          className="btn-primary-sm"
                          onClick={() => saveRosterEditor(conti.id)}
                        >
                          배정 저장
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Per-Conti Team Share Selector */}
                <div className="home-conti-team-row">
                  <span className="home-conti-team-label">
                    <Users size={12} /> 공유 팀
                  </span>
                  {isReadOnlyTeamConti ? (
                    <span className="home-conti-team-badge is-shared">
                      {sharedTeam ? `${sharedTeam.name} 공유 콘티` : '팀 공유 콘티'} · 열람·노트
                    </span>
                  ) : teams.length > 0 ? (
                    <select
                      className="home-conti-team-select"
                      value={conti.teamId || ''}
                      onChange={(e) => onChangeContiTeam?.(conti.id, e.target.value || null)}
                      aria-label={`${conti.title} 공유할 찬양팀 선택`}
                    >
                      <option value="">🔒 나만 보기 (개인 콘티)</option>
                      {teams.map((t) => {
                        const approvedCount = (t.members || []).filter((m) => m.status === 'approved').length
                        return (
                          <option key={t.id} value={t.id}>
                            👥 {t.name} ({approvedCount}명)
                          </option>
                        )
                      })}
                    </select>
                  ) : (
                    <button
                      type="button"
                      className="home-conti-team-setup"
                      onClick={onOpenTeam}
                    >
                      찬양팀 만들고 공유
                    </button>
                  )}
                </div>

                <div className={`home-conti-footer ${isReadOnlyTeamConti ? '' : 'has-delete'}`}>
                  <button
                    type="button"
                    className="home-conti-action primary"
                    onClick={() => onSelectContiAndOpen(conti.id, 'editor')}
                  >
                    <PenTool size={13} />
                    <span>{isReadOnlyTeamConti ? '노트 · 열기' : '편집'}</span>
                  </button>
                  <button
                    type="button"
                    className="home-conti-action"
                    onClick={() => onSelectContiAndOpen(conti.id, 'viewer')}
                  >
                    <Eye size={13} />
                    <span>뷰어</span>
                  </button>
                  {onDuplicateConti && (
                    <button
                      type="button"
                      className="home-conti-action"
                      onClick={() => onDuplicateConti(conti.id)}
                      title="이 콘티를 복사해 새 예배 콘티 만들기"
                    >
                      <Copy size={13} />
                      <span>복제</span>
                    </button>
                  )}
                  {!isReadOnlyTeamConti && (
                    <button
                      type="button"
                      className="home-conti-action danger"
                      onClick={() => onDeleteConti(conti.id)}
                      title="휴지통으로 이동 (30일 보관)"
                      aria-label={`${conti.title} 삭제`}
                    >
                      <Trash2 size={13} />
                      <span>삭제</span>
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )

  const workflowSteps = [
    {
      step: '①',
      title: '콘티 짜기 · 선곡',
      description: `${songCountLabel}곡 코드별 선곡집과 악보 스튜디오로 주일 예배 콘티를 빠르게 만드세요.`,
      actionLabel: '선곡집 둘러보기',
      icon: ClipboardList,
      tone: 'amber',
      onClick: onOpenRecommended,
    },
    {
      step: '②',
      title: '팀 실시간 공유',
      description: '공유 링크 한 개로 팀원에게 전달하세요. 공유받은 팀원은 무료로 바로 열람합니다.',
      actionLabel: '팀 공유 안내 보기',
      icon: Share2,
      tone: 'teal',
      onClick: onOpenShare,
    },
    {
      step: '③',
      title: '예배 전용 뷰어 · PPT',
      description: '세션 악보, 보컬 가사 전체화면, 방송실 자막 송출과 PPT 제작까지 한 번에 연결됩니다.',
      actionLabel: '체험용 뷰어 열기',
      icon: Eye,
      tone: 'ink',
      onClick: () => (onOpenDemoViewer ? onOpenDemoViewer() : onOpenViewer?.()),
    },
  ]

  const allMenuItems = [...worshipMenuItems, ...discoveryMenuItems]

  const renderMenuSection = () => {
    if (!user) {
      return (
        <>
          <section
            className="home-section home-workflow-section"
            aria-labelledby="home-workflow-heading"
          >
            <div className="home-section-head">
              <div>
                <h2 id="home-workflow-heading">예배 준비는 딱 3단계면 충분합니다</h2>
                <p>인도자부터 세션, 보컬, 방송실까지 하나의 콘티 흐름으로 이어집니다</p>
              </div>
            </div>

            <div className="home-workflow-grid">
              {workflowSteps.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.step}
                    type="button"
                    className={`home-step-card tone-${item.tone}`}
                    onClick={item.onClick}
                  >
                    <div className="home-step-head">
                      <span className="home-step-num">{item.step}</span>
                      <span className="home-step-icon" aria-hidden="true">
                        <Icon size={18} />
                      </span>
                    </div>
                    <strong className="home-step-title">{item.title}</strong>
                    <p className="home-step-desc">{item.description}</p>
                    <span className="home-step-link">
                      {item.actionLabel}
                      <ChevronRight size={14} aria-hidden="true" />
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          <section
            className="home-section home-secondary-tools"
            aria-labelledby="home-tools-heading"
          >
            <div className="home-section-head">
              <div>
                <h2 id="home-tools-heading">전체 도구 둘러보기</h2>
                <p>필요한 찬양·악보·방송실 도구를 바로 열어볼 수 있습니다</p>
              </div>
            </div>

            <div className="home-launcher-grid is-compact">
              {allMenuItems.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.id}
                    id={item.id}
                    type="button"
                    className={`home-launcher-tile is-compact tone-${item.tone}`}
                    onClick={item.onClick}
                  >
                    <div className="home-tile-compact-head">
                      <span className="home-tile-icon is-compact" aria-hidden="true">
                        <Icon size={17} />
                      </span>
                      <strong className="home-tile-title">{item.title}</strong>
                      {item.badge != null && (
                        <span className="home-menu-badge is-compact">{item.badge}</span>
                      )}
                    </div>
                    <span className="home-tile-desc">{item.description}</span>
                  </button>
                )
              })}
            </div>
          </section>
        </>
      )
    }

    return (
      <section className="home-section" aria-labelledby="home-menu-heading">
        <div className="home-section-head">
          <div>
            <h2 id="home-menu-heading">예배 · 악보 메뉴</h2>
            <p>자주 쓰는 핵심 기능과 선곡·방송실 도구를 정리했습니다</p>
          </div>
        </div>

        <div className="home-launcher-grid home-grid-4">
          {worshipMenuItems.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                id={item.id}
                type="button"
                className={`home-launcher-tile tone-${item.tone}`}
                onClick={item.onClick}
              >
                <div className="home-tile-top">
                  <span className="home-tile-icon" aria-hidden="true">
                    <Icon size={22} />
                  </span>
                  <div className="home-tile-top-right">
                    {item.badge != null && <span className="home-menu-badge">{item.badge}</span>}
                    <ChevronRight size={17} className="home-menu-arrow" aria-hidden="true" />
                  </div>
                </div>
                <strong className="home-tile-title">{item.title}</strong>
                <span className="home-tile-desc">{item.description}</span>
              </button>
            )
          })}
        </div>

        <div className="home-menu-sublabel">선곡 · 공유 · 방송실 도구</div>

        <div className="home-launcher-grid home-grid-3">
          {discoveryMenuItems.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                id={item.id}
                type="button"
                className={`home-launcher-tile tone-${item.tone}`}
                onClick={item.onClick}
              >
                <div className="home-tile-top">
                  <span className="home-tile-icon" aria-hidden="true">
                    <Icon size={22} />
                  </span>
                  <div className="home-tile-top-right">
                    {item.badge != null && <span className="home-menu-badge">{item.badge}</span>}
                    <ChevronRight size={17} className="home-menu-arrow" aria-hidden="true" />
                  </div>
                </div>
                <strong className="home-tile-title">{item.title}</strong>
                <span className="home-tile-desc">{item.description}</span>
              </button>
            )
          })}
        </div>
      </section>
    )
  }

  return (
    <div className={`app-shell home-shell ${stageDark ? 'stage-dark' : ''}`}>
      {/* Slimmer, Uncluttered App Topbar */}
      <header className="app-topbar home-topbar no-print">
        <div className="topbar-left">
          <div className="brand-lockup">
            <span className="brand-mark brand-mark-logo" aria-hidden="true">
              <img src="/logo.png" alt="워십북 로고" className="brand-logo-img" />
            </span>
            <div className="brand-text">
              <span className="brand-title-text">워십북</span>
              <span>Worship-Book · 찬양팀 예배 앱</span>
            </div>
          </div>
        </div>

        <div className="topbar-right">
          {isSupabaseConfigured && user && (
            <button
              id="btn-home-live-sync"
              type="button"
              className={`home-cloud-chip is-${syncStatus}`}
              onClick={() => onManualSync?.()}
              title={
                syncError
                  ? `동기화 오류: ${syncError} (눌러서 다시 시도)`
                  : '클라우드 실시간 동기화 상태 (누르면 즉시 최신 콘티·팀 정보 불러오기)'
              }
            >
              <Cloud size={13} />
              <span>
                {syncStatus === 'saving'
                  ? '동기화 중...'
                  : syncStatus === 'error'
                    ? '동기화 오류 · 재시도'
                    : '동기화됨 ✓'}
              </span>
            </button>
          )}

          {user && entitlement && onOpenUpgrade && (
            <button
              id="btn-home-plan"
              type="button"
              className={`home-plan-pill is-${entitlement.plan}`}
              onClick={onOpenUpgrade}
              title="7일(1주일) 무료 체험 · 1년 이용권(₩15,000 / $12) 안내 및 이용 코드 등록"
            >
              <Crown size={13} />
              <span>{entitlement.badgeLabel}</span>
            </button>
          )}

          {isOwner && onOpenAdmin && (
            <button
              id="btn-home-admin"
              type="button"
              className="home-admin-pill"
              onClick={onOpenAdmin}
              title="관리자 전용: 회원 무료 권한 부여 및 이용 코드 발급"
            >
              <Shield size={13} />
              <span>관리자</span>
            </button>
          )}

          <button
            id="btn-home-guide"
            type="button"
            className="btn-secondary-sm btn-home-guide"
            onClick={onOpenUserGuide}
            title="워십북 사용설명서 보기"
          >
            <HelpCircle size={14} />
            <span>사용설명서</span>
          </button>

          {!pwa?.isStandalone && (
            <button
              id="btn-home-install"
              type="button"
              className="btn-secondary-sm btn-home-install"
              onClick={onOpenInstallGuide}
              title="홈 화면에 무료 앱으로 설치하거나 찬양팀원에게 설치 방법 공유"
            >
              <Download size={14} />
              <span>앱 설치</span>
            </button>
          )}

          <button
            type="button"
            className="icon-btn-subtle"
            onClick={onToggleStageDark}
            title="무대 다크모드 전환"
            aria-label="무대 다크모드 전환"
          >
            {stageDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>

          <button
            id="btn-home-team"
            type="button"
            className={`team-account-pill ${user ? 'signed' : ''}`}
            onClick={onOpenTeam}
            title="로그인 · 회원가입 및 찬양팀 관리"
          >
            {user ? <Users size={14} /> : <LogIn size={14} />}
            <span>{user ? activeTeam?.name || '나만 보기' : '로그인 · 회원가입'}</span>
            {pendingCount > 0 && <em className="pending-dot">{pendingCount}</em>}
          </button>
        </div>
      </header>

      {/* Main Scrollable App Entry Hub */}
      <main className="home-main no-print">
        <div className="home-container">
          {!isOnline && (
            <div id="home-offline-banner" className="offline-mode-banner" role="status">
              <CloudOff size={15} />
              <span>
                오프라인 모드 — 인터넷이 끊겨도 이 기기에 저장된 콘티·악보·개인 필기로 예배를 계속 진행할 수 있습니다.
              </span>
            </div>
          )}

          {syncStatus === 'error' && syncError && isOnline && (
            <div id="home-sync-error" className="sync-error-banner home-sync-error" role="alert">
              <span>클라우드 동기화 오류: {syncError}</span>
              <button type="button" onClick={() => onManualSync?.()}>
                지금 다시 동기화
              </button>
            </div>
          )}

          {needsTeamColumnSql && isSupabaseConfigured && user && teams.length > 0 && (
            <div id="home-team-sql-banner" className="sql-upgrade-banner home-sql-banner" role="status">
              <span>
                찬양팀원 기기에도 콘티가 실시간 공유되려면 Supabase SQL을 한 번만 실행해 주세요.
              </span>
              <div className="sql-upgrade-actions">
                <button type="button" className="primary" onClick={() => onCopyTeamSyncSql?.()}>
                  SQL 복사
                </button>
                <a
                  href="https://supabase.com/dashboard/project/yobeshbohoawjscibudu/sql/new"
                  target="_blank"
                  rel="noreferrer"
                >
                  Supabase SQL 열기
                </a>
                <button type="button" onClick={() => onManualSync?.()}>
                  적용 완료 · 확인
                </button>
              </div>
            </div>
          )}

          <InstallAppBanner pwa={pwa} onOpenGuide={onOpenInstallGuide} />

          {/* 1-Tap Pending Team Join Approvals Card */}
          {pendingRequests.length > 0 && (
            <section
              id="home-pending-approvals"
              className="home-approval-card"
              aria-label="새 팀 가입 승인 요청"
            >
              <div className="home-approval-head">
                <div className="home-approval-title">
                  <span className="home-approval-bell">
                    <Bell size={16} />
                  </span>
                  <div>
                    <strong>새 찬양팀 가입 신청이 도착했습니다 ({pendingRequests.length}명)</strong>
                    <span>바로 승인 버튼을 누르면 팀원이 즉시 콘티를 볼 수 있습니다.</span>
                  </div>
                </div>
                <div className="home-approval-head-actions">
                  {onRefreshTeams && (
                    <button
                      type="button"
                      className="team-refresh-btn"
                      disabled={approvalBusy}
                      onClick={() => onRefreshTeams()}
                      title="신청 목록 새로고침"
                    >
                      <RefreshCw size={13} />
                      <span>새로고침</span>
                    </button>
                  )}
                  {pendingRequests.length > 1 && onApproveAllPending && (
                    <button
                      id="btn-home-approve-all"
                      type="button"
                      className="btn-approve-now"
                      disabled={approvalBusy}
                      onClick={onApproveAllPending}
                    >
                      <UserCheck size={14} />
                      <span>{approvalBusy ? '승인 중...' : `${pendingRequests.length}명 모두 승인`}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="home-approval-list">
                {pendingRequests.map(({ teamId, teamName, member }) => (
                  <div key={`${teamId}-${member.userId}`} className="approval-item-row">
                    <div className="approval-item-info">
                      <strong>
                        {member.name}
                        <span className="approval-inst-tag">{member.instrument || '팀원'}</span>
                      </strong>
                      <span>
                        {teamName} · {member.email}
                      </span>
                    </div>
                    <div className="approval-item-actions">
                      <button
                        type="button"
                        className="btn-approve-now"
                        disabled={approvalBusy}
                        onClick={() => onQuickMemberAction?.(teamId, member.userId, 'approve', member.name)}
                      >
                        <UserCheck size={14} />
                        <span>바로 승인</span>
                      </button>
                      <button
                        type="button"
                        className="btn-reject-now"
                        disabled={approvalBusy}
                        onClick={() => onQuickMemberAction?.(teamId, member.userId, 'remove', member.name)}
                      >
                        <UserX size={14} />
                        <span>거절</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Hero: Conversion-focused split hero with iPad preview for guests; compact hub for signed-in users */}
          {!user ? (
            <section
              className="home-welcome-card home-hero-split"
              aria-label="워십북 시작 화면"
            >
              <div className="home-hero-left">
                <span className="home-eyebrow">워십북 · WORSHIP-BOOK</span>
                <h1 className="home-welcome-title home-hero-headline">
                  찬양 콘티부터 팀 공유까지,
                  <br />
                  예배 준비를 가장 깔끔하게
                </h1>
                <p className="home-welcome-sub home-hero-sub">
                  {songCountLabel}곡 코드별 선곡집, A4 악보, 애플 펜슬 필기, 보컬 가사 전체화면과 방송실 자막 송출까지 찬양팀에 필요한 흐름을 하나로 담았습니다.
                </p>

                <div className="home-hero-cta-row">
                  <button
                    id="btn-home-auth-cta"
                    type="button"
                    className="btn-primary home-hero-primary-btn"
                    onClick={onOpenTeam}
                  >
                    <span>무료로 첫 콘티 짜보기</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                  <button
                    id="btn-home-demo-viewer"
                    type="button"
                    className="btn-secondary home-hero-secondary-btn"
                    onClick={() => (onOpenDemoViewer ? onOpenDemoViewer() : onOpenViewer?.())}
                    title="로그인 없이 샘플 주일예배 콘티와 뷰어 화면을 바로 체험합니다"
                  >
                    <Eye size={15} />
                    <span>체험용 콘티 보기</span>
                  </button>
                </div>

                <div className="home-hero-meta-row">
                  <span className="home-hero-meta-note">
                    7일(1주일) 무료 체험 · 공유받은 팀원은 무료 열람
                  </span>
                  <div className="home-hero-util-links">
                    <button
                      id="btn-home-tuner"
                      type="button"
                      className="home-hero-util-btn"
                      onClick={() => setActiveToolTab('tuner')}
                      title="마이크 자동 음정 감지 & 6현 기준음 기타 튜너 열기"
                    >
                      <TunerIcon size={13} />
                      <span>기타 튜너</span>
                    </button>
                    <button
                      id="btn-home-piano"
                      type="button"
                      className="home-hero-util-btn"
                      onClick={() => setActiveToolTab('piano')}
                      title="피아노 건반으로 코드 구성음과 소리를 바로 확인합니다"
                    >
                      <Piano size={13} />
                      <span>피아노</span>
                    </button>
                    <button
                      id="btn-home-guitar-chords"
                      type="button"
                      className="home-hero-util-btn"
                      onClick={() => setActiveToolTab('guitar')}
                      title="기타 코드 운지표와 스트럼 소리를 바로 확인합니다"
                    >
                      <Guitar size={13} />
                      <span>기타 코드</span>
                    </button>
                    <button
                      id="btn-home-share-app"
                      type="button"
                      className="home-hero-util-btn"
                      onClick={handleShareApp}
                      title="워십북 앱 주소를 카카오톡·문자로 팀원들에게 바로 공유합니다"
                    >
                      {appShareCopied ? <Check size={13} /> : <Share2 size={13} />}
                      <span>{appShareCopied ? '복사됨 ✓' : '앱 공유'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="home-hero-right">
                <button
                  type="button"
                  className="home-ipad-mockup"
                  onClick={() => (onOpenDemoViewer ? onOpenDemoViewer() : onOpenViewer?.())}
                  aria-label="체험용 콘티 뷰어 미리보기 열기"
                  title="클릭하면 로그인 없이 체험용 콘티 뷰어를 바로 열어볼 수 있습니다"
                >
                  <span className="ipad-camera-dot" aria-hidden="true" />
                  <div className="ipad-screen">
                    <div className="ipad-topbar">
                      <div className="ipad-topbar-title">
                        <span className="ipad-live-dot" aria-hidden="true" />
                        <strong>체험용 주일예배</strong>
                      </div>
                      <div className="ipad-role-pills" aria-hidden="true">
                        <span className="is-active">세션</span>
                        <span>보컬</span>
                        <span>방송실</span>
                      </div>
                    </div>

                    <div className="ipad-song-strip">
                      <span className="ipad-song-pill is-active">1. 주님의 은혜 안에</span>
                      <span className="ipad-song-pill">2. 기쁨의 노래</span>
                      <span className="ipad-song-pill">3. 평안으로</span>
                    </div>

                    <div className="ipad-sheet-page">
                      <div className="ipad-sheet-meta">
                        <div>
                          <span className="ipad-sheet-kicker">WORSHIP SHEET · PREVIEW</span>
                          <strong className="ipad-sheet-title">주님의 은혜 안에 (샘플)</strong>
                        </div>
                        <div className="ipad-sheet-badges">
                          <span className="ipad-badge-key">Key G</span>
                          <span className="ipad-badge-bpm">74 BPM</span>
                        </div>
                      </div>

                      <div className="ipad-form-row">
                        <span className="ipad-form-tag">Intro</span>
                        <span className="ipad-form-tag is-active">V1</span>
                        <span className="ipad-form-tag">C</span>
                        <span className="ipad-form-tag">V2</span>
                        <span className="ipad-form-tag">C</span>
                        <span className="ipad-form-tag">Bridge</span>
                      </div>

                      <div className="ipad-chord-lines">
                        <div className="ipad-chord-block">
                          <span className="ipad-chord-row">G &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; D/F# &nbsp;&nbsp;&nbsp;&nbsp; Em7 &nbsp;&nbsp;&nbsp;&nbsp; C2</span>
                          <span className="ipad-lyric-row">오늘도 주님의 은혜 안에 두 손 들어 찬양합니다</span>
                        </div>
                        <div className="ipad-chord-block">
                          <span className="ipad-chord-row">G &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; D &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Em7 → D &nbsp; C2</span>
                          <span className="ipad-lyric-row">주를 찬양해 온 맘 다해 나의 구주 예수님</span>
                        </div>
                        <div className="ipad-cue-note">
                          인도자 메모: 인트로 건반 패드로 시작 · 2절 후 드럼 빌드업
                        </div>
                      </div>
                    </div>

                    <div className="ipad-bottom-bar">
                      <span>오프라인 준비됨</span>
                      <span className="ipad-preview-cta">눌러서 직접 체험하기 →</span>
                    </div>
                  </div>
                </button>
              </div>
            </section>
          ) : (
            <section className="home-welcome-card" aria-label="워십북 시작 화면">
              <div className="home-welcome-brand-row">
                <img src="/logo.png" alt="워십북 (Worship-Book) 로고" className="home-welcome-logo" />
                <div className="home-welcome-text">
                  <span className="home-eyebrow">워십북 · WORSHIP-BOOK</span>
                  <h1 className="home-welcome-title">
                    {`${user.name}님, 오늘의 예배를 준비하세요`}
                  </h1>
                  <p className="home-welcome-sub">
                    {activeTeam
                      ? `${activeTeam.church ? `${activeTeam.church} · ` : ''}${activeTeam.name} 찬양팀 공간`
                      : `내 찬양 공간 · 나만 보기 · ${songCountLabel}곡 선곡집 · 실시간 동기화`}
                  </p>
                </div>
              </div>

              <div className="home-welcome-actions">
                {activeConti && (
                  <button
                    id="btn-home-quick-viewer"
                    type="button"
                    className="btn-primary home-quick-btn"
                    onClick={onOpenViewer}
                    title={`최근 콘티 「${activeConti.title}」를 예배 뷰어로 바로 열기`}
                  >
                    <Eye size={15} />
                    <span>최근 콘티 뷰어 열기</span>
                  </button>
                )}

                <button
                  id="btn-home-tuner"
                  type="button"
                  className="btn-secondary home-quick-btn"
                  onClick={() => setActiveToolTab('tuner')}
                  title="마이크 자동 음정 감지 & 6현 기준음 기타 튜너 열기"
                >
                  <TunerIcon size={15} />
                  <span>기타 튜너</span>
                </button>

                <button
                  id="btn-home-piano"
                  type="button"
                  className="btn-secondary home-quick-btn"
                  onClick={() => setActiveToolTab('piano')}
                  title="피아노 건반으로 코드 구성음과 소리를 바로 확인합니다"
                >
                  <Piano size={15} />
                  <span>피아노</span>
                </button>

                <button
                  id="btn-home-guitar-chords"
                  type="button"
                  className="btn-secondary home-quick-btn"
                  onClick={() => setActiveToolTab('guitar')}
                  title="기타 코드 운지표와 스트럼 소리를 바로 확인합니다"
                >
                  <Guitar size={15} />
                  <span>기타 코드</span>
                </button>

                <button
                  id="btn-home-share-app"
                  type="button"
                  className="btn-secondary home-quick-btn"
                  onClick={handleShareApp}
                  title="워십북 앱 주소를 카카오톡·문자로 팀원들에게 바로 공유합니다"
                >
                  {appShareCopied ? <Check size={15} /> : <Share2 size={15} />}
                  <span>{appShareCopied ? '공유 링크 복사됨 ✓' : '앱 공유'}</span>
                </button>
              </div>
            </section>
          )}

          {/* Smart Ordering: Signed-in users see "내 예배 콘티" FIRST; guests see menus FIRST */}
          {user ? (
            <>
              {renderContisSection()}
              {renderMenuSection()}
            </>
          ) : (
            <>
              {renderMenuSection()}
              {renderContisSection()}
            </>
          )}

          <footer className="home-legal-footer">
            <div className="home-legal-links">
              <span>© 2026 워십북 (Worship-Book)</span>
              <span className="home-legal-dot" aria-hidden="true">·</span>
              <button
                id="btn-home-copyright"
                type="button"
                className="home-legal-link"
                onClick={() => onOpenLegal?.('copyright')}
              >
                이용약관 · 저작권 안내
              </button>
              <span className="home-legal-dot" aria-hidden="true">·</span>
              <button
                id="btn-home-privacy"
                type="button"
                className="home-legal-link"
                onClick={() => onOpenLegal?.('privacy')}
              >
                개인정보처리방침
              </button>
              <span className="home-legal-dot" aria-hidden="true">·</span>
              <button
                id="btn-home-refund"
                type="button"
                className="home-legal-link"
                onClick={() => onOpenLegal?.('refund')}
              >
                요금 · 환불 정책
              </button>
            </div>
            <p className="home-legal-note">
              워십북은 찬양팀 예배 준비 도구이며, 업로드하는 악보·가사의 저작권(CCLI·정식 구매 등) 준수 책임은 이용자에게 있습니다.
            </p>
            <p className="home-legal-feedback">
              개선하고 싶은 점이 있으면{' '}
              <a href="mailto:ncdavid1978@gmail.com">ncdavid1978@gmail.com</a>으로 메일 주시면 추후 반영할 수 있도록 하겠습니다.
            </p>
          </footer>
        </div>
      </main>

      <MusicToolsModal
        isOpen={Boolean(activeToolTab)}
        initialTab={activeToolTab || 'tuner'}
        onChangeTab={setActiveToolTab}
        onClose={() => setActiveToolTab('')}
      />
    </div>
  )
}

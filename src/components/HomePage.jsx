import React, { useEffect, useState } from 'react'
import {
  Bell,
  BookMarked,
  BookOpen,
  Check,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  Eye,
  FolderHeart,
  HelpCircle,
  Lock,
  LogIn,
  Moon,
  Music2,
  PenTool,
  Plus,
  Presentation,
  Printer,
  Radio,
  RefreshCw,
  Search,
  Share2,
  Sun,
  Trash2,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react'
import { isSupabaseConfigured } from '../utils/authApi'
import { InstallAppBanner } from './InstallAppGuide'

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
  onOpenSearch,
  onOpenLibrary,
  onOpenSongbooks,
  onOpenRecommended,
  onOpenLiveWorship,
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
  onDeleteConti,
  trashCount = 0,
  onOpenTrash,
  onOpenLegal,
  onChangeContiTeam,
  onSelectContiAndOpen,
}) {
  const [appShareCopied, setAppShareCopied] = useState(false)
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

  const handleShareApp = async () => {
    const shareUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}${window.location.pathname || '/'}`
        : 'https://wooridle-worship-ukjf.vercel.app/'
    const shareTitle = '워십북 (Worship-Book) · 찬양팀 예배 앱'
    const shareText = `📖 워십북 (Worship-Book)\n찬양 콘티 · 코드별 선곡집(${recommendedCount || 1255}곡) · 나만의 악보집 · 애플 펜슬 필기 · PPT 가사 제작까지 한 번에!\n👉 ${shareUrl}`

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: `찬양 콘티 · 코드별 선곡집(${recommendedCount || 1255}곡) · 나만의 악보집 앱`,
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

  const menuItems = [
    {
      id: 'menu-studio',
      title: '악보 스튜디오',
      description: '콘티 편집 · 키 이조 · 애플 펜슬 필기',
      icon: PenTool,
      tone: 'ink',
      onClick: onOpenEditor,
    },
    {
      id: 'menu-viewer',
      title: '예배 전용 뷰어',
      description: '패드 · 핸드폰 무대 보기 & 팀/개인 필기',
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
        ? '맞춤 악보집 제작 · 코드 정렬 · 뷰어 · 책자 인쇄'
        : '로그인 후 나만의 맞춤 찬양 악보집 만들기',
      icon: BookMarked,
      tone: 'amber',
      badge: user && songbooks.length > 0 ? `${songbooks.length}권` : null,
      onClick: onOpenSongbooks,
    },
    {
      id: 'menu-library',
      title: '내 악보 보관함',
      description: '저장된 악보 정리 · 코드/제목 정렬 · 보관함 공유',
      icon: FolderHeart,
      tone: 'teal',
      badge: user && libraryCount > 0 ? libraryCount : null,
      onClick: onOpenLibrary,
    },
    {
      id: 'menu-recommended',
      title: '추천 찬양 선곡집',
      description: `인기 예배팀 바로 듣기 · 코드별 곡목록(${recommendedCount}곡)`,
      icon: BookOpen,
      tone: 'ink',
      badge: recommendedCount > 0 ? recommendedCount : null,
      onClick: onOpenRecommended,
    },
    {
      id: 'menu-live-worship',
      title: '실시간 찬양 · 베스트',
      description: '유튜브 신곡 · 주간 베스트 · 월간 베스트',
      icon: Radio,
      tone: 'teal',
      badge: newReleaseCount > 0 ? `NEW ${newReleaseCount}` : null,
      onClick: onOpenLiveWorship,
    },
    {
      id: 'menu-lyrics-ppt',
      title: '가사 · PPT 생성',
      description: '콘티 가사 고속 추출 · 방송실 PPT 자동 제작',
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
    {
      id: 'menu-team',
      title: '찬양팀 · 계정',
      description: user
        ? `${activeTeam?.name || user.name} 팀원 및 권한 관리`
        : '이메일 회원가입 · 로그인 · 팀 생성',
      icon: Users,
      tone: 'amber',
      badge: pendingCount > 0 ? pendingCount : null,
      onClick: onOpenTeam,
    },
  ]

  return (
    <div className={`app-shell home-shell ${stageDark ? 'stage-dark' : ''}`}>
      {/* Clean App Topbar */}
      <header className="app-topbar home-topbar no-print">
        <div className="topbar-left">
          <div className="brand-lockup">
            <span className="brand-mark brand-mark-logo" aria-hidden="true">
              <img src="./logo.png" alt="워십북 로고" className="brand-logo-img" />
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

          {user && onOpenTrash && (
            <button
              id="btn-home-trash"
              type="button"
              className="btn-secondary-sm"
              onClick={onOpenTrash}
              title="삭제한 콘티·악보집을 30일간 보관하는 휴지통"
            >
              <span>🗑 휴지통 ({trashCount})</span>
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

          <button
            id="btn-home-install"
            type="button"
            className="btn-secondary-sm btn-home-install"
            onClick={onOpenInstallGuide}
            title="홈 화면에 무료 앱으로 설치하거나 찬양팀원에게 설치 방법 공유"
          >
            <Download size={14} />
            <span>{pwa?.isStandalone ? '설치 안내' : '앱 설치'}</span>
          </button>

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
            <span>{user ? activeTeam?.name || user.name : '로그인 · 회원가입'}</span>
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

          {/* 1-Tap Pending Team Join Approvals Card (Live Auto-Synced) */}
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

          {/* App Welcome Header */}
          <section className="home-welcome-card" aria-label="워십북 시작 화면">
            <div className="home-welcome-brand-row">
              <img src="./logo.png" alt="워십북 (Worship-Book) 로고" className="home-welcome-logo" />
              <div className="home-welcome-text">
                <span className="home-eyebrow">워십북 · WORSHIP-BOOK</span>
                <h1 className="home-welcome-title">
                  {user ? `${user.name}님, 오늘의 예배를 준비하세요` : '워십북 (Worship-Book)'}
                </h1>
                <p className="home-welcome-sub">
                  {user && activeTeam
                    ? `${activeTeam.church ? `${activeTeam.church} · ` : ''}${activeTeam.name} 찬양팀 공간`
                    : '모든 찬양팀을 위한 예배 콘티 · A4 악보 · 추천 선곡집 · 애플 펜슬 필기'}
                </p>
              </div>
            </div>

            <div className="home-welcome-actions">
              {!user ? (
                <button
                  id="btn-home-auth-cta"
                  type="button"
                  className="btn-primary home-quick-btn"
                  onClick={onOpenTeam}
                >
                  <LogIn size={15} />
                  <span>로그인 · 회원가입</span>
                </button>
              ) : (
                <>
                  <button
                    id="btn-home-new-conti-top"
                    type="button"
                    className="btn-primary home-quick-btn"
                    onClick={onCreateConti}
                  >
                    <Plus size={15} />
                    <span>새 예배 콘티 만들기</span>
                  </button>
                  <button
                    id="btn-home-open-editor"
                    type="button"
                    className="btn-secondary home-quick-btn"
                    onClick={onOpenEditor}
                  >
                    <PenTool size={15} />
                    <span>스튜디오 열기</span>
                  </button>
                </>
              )}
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

          {/* Representative App Menu Tiles (Front & Center) */}
          <section className="home-section" aria-labelledby="home-menu-heading">
            <div className="home-section-head">
              <div>
                <h2 id="home-menu-heading">대표 메뉴</h2>
                <p>원하는 메뉴를 눌러 바로 들어가세요</p>
              </div>
            </div>

            <div className="home-launcher-grid">
              {menuItems.map((item) => {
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

          {/* Saved Worship Contis List (Hidden when logged out for privacy!) */}
          <section className="home-section" aria-labelledby="home-contis-heading">
            <div className="home-section-head">
              <div>
                <h2 id="home-contis-heading">
                  내 예배 콘티 {user ? `(${contis.length})` : ''}
                </h2>
                <p>
                  {user
                    ? '콘티를 선택해 악보를 편집하거나 예배 뷰어로 바로 열 수 있습니다'
                    : '로그인하시면 이전에 작업했던 내 콘티와 팀 공유 콘티가 안전하게 표시됩니다'}
                </p>
              </div>
              {user && (
                <button
                  id="btn-home-new-conti"
                  type="button"
                  className="btn-secondary-sm home-new-btn"
                  onClick={onCreateConti}
                >
                  <Plus size={15} />
                  <span>새 콘티</span>
                </button>
              )}
            </div>

            {!user ? (
              <div id="home-login-gate-card" className="home-empty-contis home-login-gate-card">
                <Lock size={28} />
                <strong>로그인 후 내 작업 내용을 확인하세요</strong>
                <p>
                  로그인이 되지 않은 상태에서는 개인정보 보호를 위해 이전에 작업했던 콘티와 악보 보관함이 표시되지 않습니다.
                  로그인하면 기존에 작업하던 콘티가 그대로 불러와집니다.
                </p>
                <div className="home-login-gate-actions">
                  <button
                    id="btn-home-login-to-view"
                    type="button"
                    className="btn-primary"
                    onClick={onOpenTeam}
                  >
                    <LogIn size={16} />
                    <span>로그인 · 회원가입</span>
                  </button>
                </div>
              </div>
            ) : contis.length === 0 ? (
              <div className="home-empty-contis">
                <Music2 size={28} />
                <strong>아직 저장된 예배 콘티가 없습니다</strong>
                <p>새 콘티를 만들고 찬양 악보를 추가해 팀원들과 공유해 보세요.</p>
                <button type="button" className="btn-primary" onClick={onCreateConti}>
                  <Plus size={16} />
                  <span>첫 예배 콘티 만들기</span>
                </button>
              </div>
            ) : (
              <div className="home-conti-grid">
                {contis.map((conti) => {
                  const isSelected = activeConti?.id === conti.id
                  const isReadOnlyTeamConti = Boolean(
                    user?.id && conti.ownerId && conti.ownerId !== user.id
                  )
                  const sharedTeam = teams.find((t) => t.id === conti.teamId) || null
                  return (
                    <article
                      key={conti.id}
                      className={`home-conti-card ${isSelected ? 'is-active' : ''}`}
                    >
                      <button
                        type="button"
                        className="home-conti-main-hit"
                        onClick={() => onSelectContiAndOpen(conti.id, 'editor')}
                      >
                        <div className="home-conti-top">
                          <span className="home-conti-date">{conti.date || '날짜 미정'}</span>
                          <span className="home-conti-count">{conti.songs.length}곡</span>
                        </div>
                        <h3 className="home-conti-title">{conti.title}</h3>
                        <p className="home-conti-meta">
                          {conti.leader || '찬양 인도자'}
                          {conti.theme ? ` · ${conti.theme}` : ''}
                        </p>
                        {conti.songs.length > 0 && (
                          <div className="home-conti-keys">
                            {conti.songs.slice(0, 5).map((song, idx) => (
                              <span key={song.id} className="home-mini-key">
                                {idx + 1}. {song.title} <em>{song.key}</em>
                              </span>
                            ))}
                          </div>
                        )}
                      </button>

                      {/* Per-Conti Worship Team Share Selector */}
                      <div className={`home-conti-team-row ${sharedTeam ? 'is-shared' : ''}`}>
                        <span className="home-conti-team-label">
                          {sharedTeam || isReadOnlyTeamConti ? <Users size={12} /> : <Lock size={12} />}
                          <span>공유 팀</span>
                        </span>
                        {isReadOnlyTeamConti ? (
                          <span className="home-conti-team-readonly">
                            {sharedTeam?.name || '팀 공유 콘티'} (공유받음)
                          </span>
                        ) : teams.length > 0 ? (
                          <select
                            className="home-conti-team-select"
                            value={conti.teamId || ''}
                            onChange={(e) => onChangeContiTeam?.(conti.id, e.target.value || null)}
                            aria-label={`${conti.title} 공유할 찬양팀 선택`}
                          >
                            <option value="">🔒 나만 보기 (개인)</option>
                            {teams.map((t) => {
                              const approvedCount = (t.members || []).filter(
                                (m) => m.status === 'approved'
                              ).length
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
                            {user ? '찬양팀 만들고 공유' : '로그인 · 팀 연결'}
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
                        {!isReadOnlyTeamConti && (
                          <button
                            type="button"
                            className="home-conti-action danger"
                            onClick={() => onDeleteConti(conti.id)}
                            title="이 콘티 삭제"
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
            </div>
            <p className="home-legal-note">
              워십북은 찬양팀 예배 준비 도구이며, 업로드하는 악보·가사의 저작권(CCLI·정식 구매 등) 준수 책임은 이용자에게 있습니다.
            </p>
          </footer>
        </div>
      </main>
    </div>
  )
}

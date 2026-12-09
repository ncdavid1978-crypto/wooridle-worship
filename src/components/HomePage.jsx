import React from 'react'
import {
  BookOpen,
  Calendar,
  ChevronRight,
  Eye,
  Moon,
  Music2,
  PenTool,
  Plus,
  Printer,
  Search,
  Share2,
  Sun,
  User,
  Users,
} from 'lucide-react'

export default function HomePage({
  contis,
  activeConti,
  user,
  activeTeam,
  pendingCount,
  stageDark,
  onToggleStageDark,
  onOpenEditor,
  onOpenEditorWithSong,
  onOpenViewer,
  onOpenSearch,
  onOpenShare,
  onOpenPrint,
  onOpenTeam,
  onCreateConti,
  onSelectContiAndOpen,
}) {
  const menuItems = [
    {
      id: 'menu-studio',
      title: '악보 편집 스튜디오',
      description: '콘티 순서 편집 · 키 이조 · 애플 펜슬 필기',
      icon: PenTool,
      tone: 'ink',
      onClick: onOpenEditor,
    },
    {
      id: 'menu-viewer',
      title: '예배 전용 뷰어',
      description: '패드 · 핸드폰 무대 보기 & 내 개인 필기',
      icon: Eye,
      tone: 'teal',
      onClick: onOpenViewer,
    },
    {
      id: 'menu-search',
      title: '악보 검색 · 추가',
      description: '실시간 악보 검색 및 이미지 업로드',
      icon: Search,
      tone: 'amber',
      onClick: onOpenSearch,
    },
    {
      id: 'menu-share',
      title: '팀 공유 · 링크 초대',
      description: '카카오톡 복사 · PIN 잠금 · 팀 전용 공유',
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
      title: '인도자 · 팀 관리',
      description: user
        ? `${activeTeam?.name || user.name} 팀원 및 권한 관리`
        : '인도자 로그인 · 찬양팀 생성 · 멤버 승인',
      icon: Users,
      tone: 'amber',
      badge: pendingCount > 0 ? pendingCount : null,
      onClick: onOpenTeam,
    },
  ]

  const previewSongs = activeConti?.songs?.slice(0, 4) || []

  return (
    <div className={`app-shell home-shell ${stageDark ? 'stage-dark' : ''}`}>
      {/* Clean Top App Bar */}
      <header className="app-topbar home-topbar no-print">
        <div className="topbar-left">
          <div className="brand-lockup">
            <span className="brand-mark" aria-hidden="true">
              <BookOpen size={17} />
            </span>
            <div className="brand-text">
              <span className="brand-title-text">Wooridle Worship</span>
              <span>찬양 악보 · 예배 콘티</span>
            </div>
          </div>
        </div>

        <div className="topbar-right">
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
            title="인도자 로그인 및 찬양팀 멤버 권한 관리"
          >
            <Users size={14} />
            <span>{user ? activeTeam?.name || user.name : '인도자 · 팀 관리'}</span>
            {pendingCount > 0 && <em className="pending-dot">{pendingCount}</em>}
          </button>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="home-main no-print">
        <div className="home-container">
          {/* Featured Active Conti Hero */}
          <section className="home-hero-card" aria-label="현재 선택된 예배 콘티">
            <div className="home-hero-content">
              <span className="home-eyebrow">WOORIDLE WORSHIP · ACTIVE CONTI</span>
              <h1 className="home-hero-title">
                {activeConti ? activeConti.title : '새 예배 찬양 콘티를 시작해 보세요'}
              </h1>

              {activeConti ? (
                <>
                  <div className="home-hero-meta">
                    <span>
                      <Calendar size={14} />
                      {activeConti.date || '날짜 미정'}
                    </span>
                    <span>
                      <User size={14} />
                      {activeConti.leader || '찬양 인도자'}
                    </span>
                    <span>
                      <Music2 size={14} />
                      총 {activeConti.songs.length}곡 · A4 {activeConti.songs.length}p
                    </span>
                  </div>

                  {activeConti.theme && <p className="home-hero-theme">{activeConti.theme}</p>}

                  {previewSongs.length > 0 && (
                    <div className="home-song-chips" aria-label="수록 찬양 미리보기">
                      {previewSongs.map((song, idx) => (
                        <button
                          key={song.id}
                          type="button"
                          className="home-song-chip"
                          onClick={() => onOpenEditorWithSong(activeConti.id, song.id)}
                          title={`${song.title} 악보 바로 열기`}
                        >
                          <span className="home-song-chip-num">{String(idx + 1).padStart(2, '0')}</span>
                          <span className="home-song-chip-title">{song.title}</span>
                          <span className="home-song-chip-key">{song.key}</span>
                        </button>
                      ))}
                      {activeConti.songs.length > 4 && (
                        <button
                          type="button"
                          className="home-song-chip more"
                          onClick={onOpenEditor}
                        >
                          +{activeConti.songs.length - 4}곡 더보기
                        </button>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <p className="home-hero-empty">
                  찬양 순서를 구성하고 패드·핸드폰·A4 용지에 맞춰 팀원들과 바로 공유하세요.
                </p>
              )}
            </div>

            <div className="home-hero-actions">
              <button
                id="btn-home-open-editor"
                type="button"
                className="btn-primary home-cta-btn"
                onClick={onOpenEditor}
              >
                <PenTool size={16} />
                <span>악보 스튜디오 들어가기</span>
                <ChevronRight size={16} />
              </button>
              <button
                id="btn-home-open-viewer"
                type="button"
                className="btn-secondary home-cta-btn"
                onClick={onOpenViewer}
              >
                <Eye size={16} />
                <span>예배 뷰어 바로 보기</span>
              </button>
            </div>
          </section>

          {/* Primary App Menu Grid */}
          <section className="home-section" aria-labelledby="home-menu-heading">
            <div className="home-section-head">
              <div>
                <h2 id="home-menu-heading">메뉴</h2>
                <p>원하는 기능을 선택해 바로 들어가세요</p>
              </div>
            </div>

            <div className="home-menu-grid">
              {menuItems.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.id}
                    id={item.id}
                    type="button"
                    className={`home-menu-card tone-${item.tone}`}
                    onClick={item.onClick}
                  >
                    <span className="home-menu-icon" aria-hidden="true">
                      <Icon size={20} />
                    </span>
                    <div className="home-menu-text">
                      <div className="home-menu-title-row">
                        <strong>{item.title}</strong>
                        {item.badge != null && <span className="home-menu-badge">{item.badge}</span>}
                      </div>
                      <span>{item.description}</span>
                    </div>
                    <ChevronRight size={17} className="home-menu-arrow" aria-hidden="true" />
                  </button>
                )
              })}
            </div>
          </section>

          {/* Saved Contis List */}
          <section className="home-section" aria-labelledby="home-contis-heading">
            <div className="home-section-head">
              <div>
                <h2 id="home-contis-heading">내 예배 콘티 ({contis.length})</h2>
                <p>콘티를 선택해 악보를 편집하거나 예배 뷰어로 바로 열 수 있습니다</p>
              </div>
              <button
                id="btn-home-new-conti"
                type="button"
                className="btn-secondary-sm home-new-btn"
                onClick={onCreateConti}
              >
                <Plus size={15} />
                <span>새 콘티 만들기</span>
              </button>
            </div>

            <div className="home-conti-grid">
              {contis.map((conti) => {
                const isSelected = activeConti?.id === conti.id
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

                    <div className="home-conti-footer">
                      <button
                        type="button"
                        className="home-conti-action primary"
                        onClick={() => onSelectContiAndOpen(conti.id, 'editor')}
                      >
                        <PenTool size={13} />
                        <span>편집 열기</span>
                      </button>
                      <button
                        type="button"
                        className="home-conti-action"
                        onClick={() => onSelectContiAndOpen(conti.id, 'viewer')}
                      >
                        <Eye size={13} />
                        <span>뷰어 보기</span>
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}

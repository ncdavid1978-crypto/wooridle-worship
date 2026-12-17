import React, { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  FileText,
  Lock,
  Music2,
  Plus,
  Search,
  Trash2,
  User,
  Users,
  X,
  CirclePlay,
} from 'lucide-react'
import { MUSICAL_KEYS } from '../utils/transpose'
import { buildYoutubeSearchUrl, normalizeYoutubeUrl } from '../utils/youtube'

export default function ContiSidebar({
  contis,
  activeConti,
  activeSongId,
  teams = [],
  user = null,
  onSelectConti,
  onCreateConti,
  onUpdateContiMeta,
  onChangeContiTeam,
  onOpenTeamModal,
  onSelectSong,
  onUpdateSong,
  onMoveSong,
  onDeleteSong,
  onOpenSearchModal,
  isOpenMobile = false,
  onCloseMobile,
}) {
  const [editingMeta, setEditingMeta] = useState(false)

  if (!activeConti) return null

  const isReadOnlyTeamConti = Boolean(
    user?.id && activeConti.ownerId && activeConti.ownerId !== user.id
  )
  const sharedTeam = teams.find((t) => t.id === activeConti.teamId) || null

  return (
    <aside className={`conti-sidebar no-print ${isOpenMobile ? 'mobile-open' : ''}`} aria-label="예배 콘티 목록">
      <div className="sidebar-top-header">
        <div className="conti-select-row">
          <select
            id="conti-switcher"
            className="conti-select"
            value={activeConti.id}
            onChange={(e) => onSelectConti(e.target.value)}
            aria-label="콘티 선택"
          >
            {contis.map((c) => (
              <option key={c.id} value={c.id}>
                {c.date ? `[${c.date.slice(5)}] ` : ''}
                {c.title}
              </option>
            ))}
          </select>
          <button
            id="btn-new-conti"
            type="button"
            className="icon-btn-subtle"
            onClick={onCreateConti}
            title="새 예배 콘티 만들기"
            aria-label="새 콘티 만들기"
          >
            <Plus size={17} />
          </button>
          {onCloseMobile && (
            <button
              type="button"
              className="icon-btn-subtle mobile-only-close"
              onClick={onCloseMobile}
              aria-label="콘티 닫기"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Worship Service Metadata Card */}
        <div className="service-meta-card">
          {!editingMeta || isReadOnlyTeamConti ? (
            <>
              <div className="service-meta-head">
                <h2>{activeConti.title}</h2>
                {!isReadOnlyTeamConti && (
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => setEditingMeta(true)}
                  >
                    편집
                  </button>
                )}
              </div>
              <div className="service-meta-chips">
                <span>
                  <Calendar size={12} /> {activeConti.date || '날짜 미정'}
                </span>
                <span>
                  <User size={12} /> {activeConti.leader || '인도자 미정'}
                </span>
              </div>
              {activeConti.theme && <p className="service-theme">{activeConti.theme}</p>}
              {activeConti.notes && <p className="service-notes">{activeConti.notes}</p>}

              {/* Per-Conti Worship Team Sharing Selector */}
              <div className={`conti-team-share-row ${sharedTeam ? 'is-shared' : ''}`}>
                <span className="conti-team-share-label">
                  {sharedTeam || isReadOnlyTeamConti ? <Users size={12} /> : <Lock size={12} />}
                  <span>공유 팀</span>
                </span>
                {isReadOnlyTeamConti ? (
                  <span className="conti-team-readonly">
                    {sharedTeam?.name || '팀 공유 콘티'} (공유받음)
                  </span>
                ) : teams.length > 0 ? (
                  <select
                    id="sidebar-conti-team-select"
                    className="conti-team-select"
                    value={activeConti.teamId || ''}
                    onChange={(e) => onChangeContiTeam?.(activeConti.id, e.target.value || null)}
                    aria-label="이 콘티를 공유할 찬양팀 선택"
                  >
                    <option value="">🔒 나만 보기 (개인 콘티)</option>
                    {teams.map((t) => {
                      const approvedCount = (t.members || []).filter((m) => m.status === 'approved').length
                      return (
                        <option key={t.id} value={t.id}>
                          👥 {t.name} (팀원 {approvedCount}명)
                        </option>
                      )
                    })}
                  </select>
                ) : (
                  <button
                    type="button"
                    className="conti-team-setup-btn"
                    onClick={() => onOpenTeamModal?.()}
                  >
                    {user ? '찬양팀 만들고 공유하기' : '로그인 · 팀 연결하기'}
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="service-meta-form">
              <input
                type="text"
                value={activeConti.title}
                onChange={(e) => onUpdateContiMeta({ title: e.target.value })}
                placeholder="예배명 (예: 주일 2부 예배)"
              />
              <div className="meta-two-col">
                <input
                  type="date"
                  value={activeConti.date || ''}
                  onChange={(e) => onUpdateContiMeta({ date: e.target.value })}
                />
                <input
                  type="text"
                  value={activeConti.leader || ''}
                  onChange={(e) => onUpdateContiMeta({ leader: e.target.value })}
                  placeholder="인도자"
                />
              </div>
              <input
                type="text"
                value={activeConti.theme || ''}
                onChange={(e) => onUpdateContiMeta({ theme: e.target.value })}
                placeholder="말씀 / 찬양 주제"
              />
              <textarea
                rows={2}
                value={activeConti.notes || ''}
                onChange={(e) => onUpdateContiMeta({ notes: e.target.value })}
                placeholder="전체 콘티 흐름 / 연결 메모"
              />
              {!isReadOnlyTeamConti && teams.length > 0 && (
                <select
                  value={activeConti.teamId || ''}
                  onChange={(e) => onChangeContiTeam?.(activeConti.id, e.target.value || null)}
                  aria-label="공유할 찬양팀 선택"
                >
                  <option value="">🔒 나만 보기 (개인 콘티)</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      👥 {t.name}과 공유
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                className="btn-primary-sm"
                onClick={() => setEditingMeta(false)}
              >
                저장 완료
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Add Song via Search Engine Primary CTA (Creator Only) */}
      <div className="sidebar-add-wrap">
        {isReadOnlyTeamConti ? (
          <div id="sidebar-readonly-notice" className="sidebar-readonly-notice">
            <Users size={14} />
            <span>
              곡 추가·삭제는 콘티를 만든 인도자만 가능합니다. 악보에 <strong>팀 공유</strong> 또는{' '}
              <strong>나만 보기</strong> 노트를 자유롭게 남겨 보세요!
            </span>
          </div>
        ) : (
          <button
            id="btn-add-song-search"
            type="button"
            className="btn-search-add"
            onClick={onOpenSearchModal}
          >
            <Search size={16} />
            <span>검색엔진으로 노래 · 악보 추가</span>
          </button>
        )}
      </div>

      {/* Setlist Song Items */}
      <div className="sidebar-song-list">
        <div className="song-list-heading">
          <span>찬양 순서 ({activeConti.songs.length}곡)</span>
          <span className="a4-badge">A4 {activeConti.songs.length}p</span>
        </div>

        {activeConti.songs.length === 0 ? (
          <div className="empty-song-box">
            <Music2 size={24} />
            <p>등록된 찬양이 없습니다.</p>
            {!isReadOnlyTeamConti && (
              <button type="button" className="btn-secondary-sm" onClick={onOpenSearchModal}>
                검색으로 악보 추가하기
              </button>
            )}
          </div>
        ) : (
          activeConti.songs.map((song, idx) => {
            const isActive = song.id === activeSongId
            const sharedCount =
              (song.annotations?.shared?.strokes?.length || 0) +
              (song.annotations?.shared?.stamps?.length || 0) +
              (song.annotations?.shared?.texts?.length || 0)

            return (
              <div
                key={song.id}
                className={`song-card ${isActive ? 'active' : ''}`}
                onClick={() => {
                  onSelectSong(song.id)
                  onCloseMobile?.()
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelectSong(song.id)
                    onCloseMobile?.()
                  }
                }}
              >
                <div className="song-card-top">
                  <span className="song-order-num">{String(idx + 1).padStart(2, '0')}</span>
                  <div className="song-card-title-wrap">
                    <div className="song-card-title">{song.title}</div>
                    <div className="song-card-sub">
                      <span>{song.bpm || 76} BPM</span>
                      {sharedCount > 0 && <span className="mark-count-dot">공유 노트 {sharedCount}</span>}
                      {song.youtubeUrl && (
                        <span className="song-yt-dot" title="유튜브 레퍼런스 연결됨">
                          <CirclePlay size={10} /> 유튜브
                        </span>
                      )}
                    </div>
                    {song.arrangement && (
                      <div className="song-card-form-preview" title={song.arrangement}>
                        {song.arrangement}
                      </div>
                    )}
                  </div>
                  {isReadOnlyTeamConti ? (
                    <span className="song-key-readonly" aria-label={`키 ${song.key}`}>
                      {song.key}
                    </span>
                  ) : (
                    <select
                      className="song-key-select"
                      value={song.key}
                      aria-label={`${song.title} 키 변경`}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onUpdateSong(song.id, { key: e.target.value })}
                    >
                      {MUSICAL_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {isActive && !isReadOnlyTeamConti && (
                  <div className="song-card-expanded" onClick={(e) => e.stopPropagation()}>
                    <div className="song-note-input-wrap">
                      <FileText size={13} />
                      <input
                        type="text"
                        className="song-note-input"
                        value={song.leaderNote || ''}
                        onChange={(e) => onUpdateSong(song.id, { leaderNote: e.target.value })}
                        placeholder="인도자 메모 (전조, 반복, 연결 멘트...)"
                      />
                    </div>
                    <div className="song-note-input-wrap song-yt-input-wrap">
                      <CirclePlay size={13} />
                      <input
                        type="text"
                        className="song-note-input"
                        value={song.youtubeUrl || ''}
                        onChange={(e) =>
                          onUpdateSong(song.id, { youtubeUrl: normalizeYoutubeUrl(e.target.value) })
                        }
                        placeholder="유튜브 레퍼런스 링크 붙여넣기..."
                      />
                      <a
                        href={buildYoutubeSearchUrl(song.title, song.key, song.artist)}
                        target="_blank"
                        rel="noreferrer"
                        className="song-yt-find-link"
                        title="유튜브에서 이 찬양 찾기"
                      >
                        찾기
                      </a>
                    </div>
                    <div className="song-card-controls">
                      <label className="bpm-inline-label">
                        BPM
                        <input
                          type="number"
                          min={40}
                          max={200}
                          value={song.bpm || 76}
                          onChange={(e) => onUpdateSong(song.id, { bpm: Number(e.target.value) || 76 })}
                        />
                      </label>
                      <div className="song-move-btns">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMoveSong(idx, idx - 1)}
                          title="위로 이동"
                          aria-label="곡 순서 위로 이동"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === activeConti.songs.length - 1}
                          onClick={() => onMoveSong(idx, idx + 1)}
                          title="아래로 이동"
                          aria-label="곡 순서 아래로 이동"
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          className="danger"
                          onClick={() => onDeleteSong(song.id)}
                          title="콘티에서 제거"
                          aria-label="곡 삭제"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                {isActive && isReadOnlyTeamConti && song.leaderNote && (
                  <div className="song-card-expanded readonly">
                    <div className="song-note-readonly">
                      <FileText size={12} />
                      <span>{song.leaderNote}</span>
                    </div>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </aside>
  )
}

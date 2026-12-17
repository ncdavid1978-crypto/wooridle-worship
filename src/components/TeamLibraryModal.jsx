import React, { useMemo, useState } from 'react'
import {
  Calendar,
  Check,
  ExternalLink,
  FolderHeart,
  Music2,
  Plus,
  Search,
  Trash2,
  X,
  CirclePlay,
} from 'lucide-react'
import { cloneLibrarySongForConti, formatLastUsedLabel } from '../utils/songLibrary'
import { MUSICAL_KEYS } from '../utils/transpose'
import { buildYoutubeWatchUrl } from '../utils/youtube'

export default function TeamLibraryModal({
  isOpen,
  onClose,
  librarySongs = [],
  activeConti,
  canAddToActiveConti = true,
  onAddSongToConti,
  onCreateContiWithSong,
  onRemoveArchivedSong,
}) {
  const [query, setQuery] = useState('')
  const [keyFilter, setKeyFilter] = useState('')
  const [onlyYoutube, setOnlyYoutube] = useState(false)
  const [sortBy, setSortBy] = useState('recent') // 'recent' | 'popular' | 'title'
  const [justAddedKey, setJustAddedKey] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = librarySongs.filter((item) => {
      if (keyFilter && String(item.key || '').toUpperCase() !== keyFilter.toUpperCase()) return false
      if (onlyYoutube && !item.youtubeUrl) return false
      if (!q) return true
      const hay = [
        item.title,
        item.artist,
        item.subtitle,
        item.key,
        item.leaderNote,
        item.arrangement,
        item.teamName,
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })

    return [...list].sort((a, b) => {
      if (sortBy === 'popular') {
        return (b.usageCount || 0) - (a.usageCount || 0)
      }
      if (sortBy === 'title') {
        return String(a.title || '').localeCompare(String(b.title || ''), 'ko')
      }
      return String(b.lastUsedDate || b.archivedAt || '').localeCompare(
        String(a.lastUsedDate || a.archivedAt || '')
      )
    })
  }, [librarySongs, query, keyFilter, onlyYoutube, sortBy])

  if (!isOpen) return null

  const handleReuse = (item) => {
    const freshSong = cloneLibrarySongForConti(item)
    if (canAddToActiveConti && activeConti) {
      onAddSongToConti?.(freshSong)
    } else {
      onCreateContiWithSong?.(freshSong)
    }
    setJustAddedKey(item.libraryKey)
    setTimeout(() => setJustAddedKey(''), 1500)
  }

  return (
    <div
      className="modal-backdrop no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-library-title"
    >
      <div className="modal-panel modal-xl team-library-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <div className="modal-title-status-row">
              <h2 id="team-library-title">
                <FolderHeart size={19} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                우리 팀 악보 보관함 ({librarySongs.length}곡)
              </h2>
            </div>
            <p className="modal-subtitle">
              우리 팀 콘티에서 사용했던 악보·키·BPM·유튜브 레퍼런스가 자동 보관되어 1탭으로 다시 콘티에 넣을 수 있습니다.
            </p>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        <div className="modal-body team-library-body">
          {/* Search & Filter Toolbar */}
          <div className="library-toolbar">
            <div className="library-search-box">
              <Search size={15} />
              <input
                id="input-library-search"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="곡명, 아티스트, 메모로 보관함 검색..."
              />
              {query && (
                <button type="button" className="icon-btn-subtle" onClick={() => setQuery('')} aria-label="검색어 지우기">
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="library-filter-row">
              <select
                className="library-select"
                value={keyFilter}
                onChange={(e) => setKeyFilter(e.target.value)}
                aria-label="키 필터"
              >
                <option value="">전체 Key</option>
                {MUSICAL_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {k} Key
                  </option>
                ))}
              </select>

              <select
                className="library-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="정렬 기준"
              >
                <option value="recent">최근 사용순</option>
                <option value="popular">자주 부른 순</option>
                <option value="title">가나다순</option>
              </select>

              <button
                type="button"
                className={`library-yt-filter-btn ${onlyYoutube ? 'active' : ''}`}
                onClick={() => setOnlyYoutube((v) => !v)}
              >
                <CirclePlay size={13} />
                <span>유튜브 있음만</span>
              </button>
            </div>
          </div>

          {/* Library Grid */}
          {filtered.length === 0 ? (
            <div className="library-empty">
              <Music2 size={28} />
              <strong>조건에 맞는 보관 악보가 없습니다</strong>
              <p>
                콘티에 악보를 추가하면 자동으로 이 보관함에 쌓여 다음 예배 때도 바로 꺼내 쓸 수 있습니다.
              </p>
            </div>
          ) : (
            <div className="library-grid">
              {filtered.map((item) => {
                const ytWatch = buildYoutubeWatchUrl(item.youtubeUrl)
                const isJustAdded = justAddedKey === item.libraryKey
                return (
                  <article key={item.libraryKey} className="library-card">
                    <div className="library-card-main">
                      {item.imageUrl ? (
                        <div className="library-thumb-wrap">
                          <img src={item.imageUrl} alt={item.title} loading="lazy" />
                        </div>
                      ) : (
                        <div className="library-thumb-placeholder">
                          <Music2 size={20} />
                          <span>{item.sheetType === 'vector' ? '벡터 악보' : '코드 악보'}</span>
                        </div>
                      )}

                      <div className="library-card-info">
                        <div className="library-card-top">
                          <strong className="library-card-title">{item.title}</strong>
                          <span className="library-key-badge">{item.key}</span>
                        </div>
                        <div className="library-card-meta">
                          <span>{item.artist || '찬양팀 악보'}</span>
                          <span>· {item.bpm || 76} BPM</span>
                          {item.teamName && <span className="library-team-tag">{item.teamName}</span>}
                        </div>

                        <div className="library-usage-row">
                          <span className="library-date-chip">
                            <Calendar size={11} />
                            <span>{formatLastUsedLabel(item.lastUsedDate)}</span>
                          </span>
                          {item.usageCount > 0 && (
                            <span className="library-count-chip">사용 {item.usageCount}회</span>
                          )}
                          {ytWatch && (
                            <a
                              href={ytWatch}
                              target="_blank"
                              rel="noreferrer"
                              className="library-yt-chip"
                              title="연결된 유튜브 레퍼런스 열기"
                            >
                              <CirclePlay size={11} />
                              <span>유튜브</span>
                              <ExternalLink size={10} />
                            </a>
                          )}
                        </div>

                        {item.leaderNote && <p className="library-note-preview">{item.leaderNote}</p>}
                      </div>
                    </div>

                    <div className="library-card-footer">
                      <button
                        type="button"
                        className={`btn-library-add ${isJustAdded ? 'added' : ''}`}
                        onClick={() => handleReuse(item)}
                      >
                        {isJustAdded ? (
                          <>
                            <Check size={13} />
                            <span>추가됨!</span>
                          </>
                        ) : (
                          <>
                            <Plus size={13} />
                            <span>
                              {canAddToActiveConti && activeConti
                                ? `「${activeConti.title.slice(0, 12)}」에 추가`
                                : '새 콘티에 넣기'}
                            </span>
                          </>
                        )}
                      </button>

                      {item.fromArchiveOnly && onRemoveArchivedSong && (
                        <button
                          type="button"
                          className="icon-btn-subtle library-remove-btn"
                          onClick={() => onRemoveArchivedSong(item.libraryKey)}
                          title="보관함에서 삭제"
                          aria-label="보관함에서 삭제"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

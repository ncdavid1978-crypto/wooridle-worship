import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  Check,
  CirclePlay,
  Layers,
  ListMusic,
  Music2,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import {
  getRecommendedSongById,
  RECOMMENDED_CONTI_SETS,
  RECOMMENDED_WORSHIP_SONGS,
  WORSHIP_THEMES,
} from '../data/recommendedWorshipSongs'
import { createBlankSong } from '../data/worshipCatalog'
import {
  getKoreanInitialGroup,
  getTempoCategory,
  sortLibrarySongs,
} from '../utils/songLibrary'
import { MUSICAL_KEYS } from '../utils/transpose'
import { buildYoutubeSearchUrl } from '../utils/youtube'

const REC_SORT_OPTIONS = [
  { id: 'key-asc', label: '코드(Key) 음계순 (C→B)' },
  { id: 'key-fifth', label: '코드 5도권순 (C→G→D→A)' },
  { id: 'title-asc', label: '노래 제목순 (ㄱ→ㅎ)' },
  { id: 'bpm-desc', label: '빠른 찬양순 (BPM 높은 순)' },
  { id: 'bpm-asc', label: '느린 경배순 (BPM 낮은 순)' },
  { id: 'artist', label: '아티스트·팀별순' },
]

const KEY_RIBBON_ORDER = ['C', 'D', 'Eb', 'E', 'F', 'G', 'A', 'Bb', 'B', 'Db', 'Ab', 'F#']

export default function RecommendedSongsModal({
  isOpen,
  onClose,
  editableContis = [],
  activeConti,
  canAddToActiveConti = true,
  onAddSongsToTargetConti,
  onOpenTargetConti,
  onSearchSheetForSong,
}) {
  const [activeTab, setActiveTab] = useState('songs') // 'songs' | 'sets'
  const [query, setQuery] = useState('')
  const [selectedKey, setSelectedKey] = useState('')
  const [selectedTheme, setSelectedTheme] = useState('')
  const [tempoFilter, setTempoFilter] = useState('all') // 'all' | 'fast' | 'medium' | 'slow'
  const [groupBy, setGroupBy] = useState('key') // 'key' | 'theme' | 'initial' | 'none'
  const [sortBy, setSortBy] = useState('key-asc')
  const [justAddedId, setJustAddedId] = useState('')
  const [toastMsg, setToastMsg] = useState('')
  const [sessionAddedCount, setSessionAddedCount] = useState(0)

  const defaultTargetId = useMemo(() => {
    if (canAddToActiveConti && activeConti?.id) return activeConti.id
    if (editableContis.length > 0) return editableContis[0].id
    return '__NEW__'
  }, [canAddToActiveConti, activeConti?.id, editableContis])

  const [selectedTargetContiId, setSelectedTargetContiId] = useState(defaultTargetId)
  const wasOpenRef = useRef(false)

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setSelectedTargetContiId(defaultTargetId)
      setToastMsg('')
      setSessionAddedCount(0)
    }
    wasOpenRef.current = isOpen
  }, [isOpen, defaultTargetId])

  const effectiveTargetId = useMemo(() => {
    if (selectedTargetContiId === '__NEW__') return '__NEW__'
    if (editableContis.some((c) => c.id === selectedTargetContiId)) return selectedTargetContiId
    return defaultTargetId
  }, [selectedTargetContiId, editableContis, defaultTargetId])

  const selectedTargetConti = useMemo(
    () =>
      effectiveTargetId === '__NEW__'
        ? null
        : editableContis.find((c) => c.id === effectiveTargetId) || null,
    [effectiveTargetId, editableContis]
  )

  const keyCounts = useMemo(() => {
    const map = {}
    for (const s of RECOMMENDED_WORSHIP_SONGS) {
      map[s.key] = (map[s.key] || 0) + 1
    }
    return map
  }, [])

  const filteredSongs = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = RECOMMENDED_WORSHIP_SONGS.filter((item) => {
      if (selectedKey && item.key.toUpperCase() !== selectedKey.toUpperCase()) return false
      if (selectedTheme && !(item.themes || []).includes(selectedTheme)) return false
      if (tempoFilter !== 'all' && getTempoCategory(item.bpm).id !== tempoFilter) return false
      if (!q) return true
      const hay = [item.title, item.key, item.lyricHook, item.artist, ...(item.themes || [])]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
    return sortLibrarySongs(list, sortBy)
  }, [query, selectedKey, selectedTheme, tempoFilter, sortBy])

  const groupedSections = useMemo(() => {
    if (groupBy === 'none') {
      return [{ id: 'all', title: '', items: filteredSongs }]
    }
    const buckets = new Map()
    for (const item of filteredSongs) {
      let bucketId = ''
      let bucketTitle = ''
      if (groupBy === 'key') {
        bucketId = item.key.toUpperCase()
        bucketTitle = `${item.key} Key`
      } else if (groupBy === 'theme') {
        const primary = item.themes?.[0] || '기타'
        bucketId = primary
        bucketTitle = primary
      } else if (groupBy === 'initial') {
        const g = getKoreanInitialGroup(item.title)
        bucketId = g
        bucketTitle = g === 'A-Z' ? '영문 (A-Z)' : g
      }
      if (!buckets.has(bucketId)) {
        buckets.set(bucketId, { id: bucketId, title: bucketTitle, items: [] })
      }
      buckets.get(bucketId).items.push(item)
    }

    const sections = Array.from(buckets.values())
    if (groupBy === 'key') {
      const order = MUSICAL_KEYS.map((k) => k.toUpperCase())
      sections.sort((a, b) => {
        const ia = order.indexOf(a.id)
        const ib = order.indexOf(b.id)
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
      })
    } else if (groupBy === 'theme') {
      sections.sort((a, b) => {
        const ia = WORSHIP_THEMES.indexOf(a.id)
        const ib = WORSHIP_THEMES.indexOf(b.id)
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
      })
    } else if (groupBy === 'initial') {
      sections.sort((a, b) => a.id.localeCompare(b.id, 'ko'))
    }
    return sections
  }, [filteredSongs, groupBy])

  if (!isOpen) return null

  const buildDraftSongFromRec = (item) =>
    createBlankSong({
      title: item.title,
      key: item.key,
      bpm: item.bpm,
      artist: item.artist,
      sheetType: 'chordchart',
      chordChartText: `[${item.themes?.[0] || 'Verse'}]\n${item.lyricHook}\n\n(※ 스튜디오에서 [악보 추가]로 악보 이미지를 연결하거나 코드를 입력해 주세요)`,
      leaderNote: `${item.themes?.join(' · ') || ''}`,
    })

  const handleAddSingleRec = (item) => {
    const newSong = buildDraftSongFromRec(item)
    const resolvedId = onAddSongsToTargetConti?.(effectiveTargetId, [newSong])
    if (resolvedId) {
      if (effectiveTargetId === '__NEW__') {
        setSelectedTargetContiId(resolvedId)
        setToastMsg(`새 콘티를 만들고 「${item.title} (${item.key})」을 담았습니다! 이어서 곡을 더 골라보세요.`)
      } else {
        const targetName = selectedTargetConti?.title || '선택한 콘티'
        setToastMsg(`「${targetName}」에 「${item.title} (${item.key})」 추가됨!`)
      }
      setSessionAddedCount((c) => c + 1)
      setJustAddedId(item.id)
      setTimeout(() => setJustAddedId(''), 1400)
    }
  }

  const handleAddSet = (setItem) => {
    const recSongs = setItem.songIds.map(getRecommendedSongById).filter(Boolean)
    if (recSongs.length === 0) return
    const draftSongs = recSongs.map(buildDraftSongFromRec)
    const resolvedId = onAddSongsToTargetConti?.(effectiveTargetId, draftSongs, {
      newContiTitle: setItem.title,
    })
    if (resolvedId) {
      if (effectiveTargetId === '__NEW__') {
        setSelectedTargetContiId(resolvedId)
      }
      setSessionAddedCount((c) => c + draftSongs.length)
      setJustAddedId(setItem.id)
      setToastMsg(`「${setItem.title}」 ${draftSongs.length}곡을 콘티에 한꺼번에 담았습니다!`)
      setTimeout(() => setJustAddedId(''), 1600)
    }
  }

  return (
    <div
      className="modal-backdrop no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="recommended-songs-title"
    >
      <div className="modal-panel modal-xl recommended-songs-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <div className="modal-title-status-row">
              <h2 id="recommended-songs-title">
                <BookOpen size={19} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                추천 찬양 선곡집 ({RECOMMENDED_WORSHIP_SONGS.length}곡)
              </h2>
            </div>
            <p className="modal-subtitle">
              콘티가 막막할 때 코드(Key)·가사 주제·템포별로 찬양을 훑어보고, 제목만 먼저 콘티에 담거나 악보를 바로 찾아보세요.
            </p>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        <div className="modal-body rec-modal-body">
          {/* Target Conti Picker Bar */}
          <div id="rec-target-conti-bar" className="library-target-conti-bar">
            <div className="library-target-conti-left">
              <span className="library-target-label">
                <ListMusic size={14} />
                <span>담을 콘티</span>
              </span>
              <select
                id="select-rec-target-conti"
                className="library-target-select"
                value={effectiveTargetId}
                onChange={(e) => setSelectedTargetContiId(e.target.value)}
                aria-label="추천 찬양을 담을 콘티 선택"
              >
                {editableContis.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.date ? `${c.date} · ` : ''}
                    {c.title} ({c.songs?.length || 0}곡)
                  </option>
                ))}
                <option value="__NEW__">+ 새 콘티 새로 만들어서 담기</option>
              </select>
            </div>
            <div className="library-target-conti-right">
              {sessionAddedCount > 0 && (
                <span className="library-session-count">+{sessionAddedCount}곡 담김</span>
              )}
              {selectedTargetConti && onOpenTargetConti && (
                <button
                  id="btn-rec-open-target-conti"
                  type="button"
                  className="btn-library-open-conti"
                  onClick={() => onOpenTargetConti(selectedTargetConti.id)}
                >
                  <span>이 콘티 열기</span>
                  <ArrowRight size={13} />
                </button>
              )}
            </div>
          </div>

          {toastMsg && (
            <div className="library-added-toast" role="status">
              <Check size={14} />
              <span>{toastMsg}</span>
            </div>
          )}

          {/* Mode Tabs: Directory vs Curated 4-Song Sets */}
          <div className="rec-mode-tabs" role="tablist">
            <button
              id="tab-rec-songs"
              type="button"
              role="tab"
              aria-selected={activeTab === 'songs'}
              className={`rec-mode-tab ${activeTab === 'songs' ? 'active' : ''}`}
              onClick={() => setActiveTab('songs')}
            >
              <Music2 size={14} />
              <span>코드별 · 가사별 목록 ({RECOMMENDED_WORSHIP_SONGS.length}곡)</span>
            </button>
            <button
              id="tab-rec-sets"
              type="button"
              role="tab"
              aria-selected={activeTab === 'sets'}
              className={`rec-mode-tab ${activeTab === 'sets' ? 'active' : ''}`}
              onClick={() => setActiveTab('sets')}
            >
              <Sparkles size={14} />
              <span>테마별 추천 4곡 콘티 세트 ({RECOMMENDED_CONTI_SETS.length}종)</span>
            </button>
          </div>

          {activeTab === 'songs' ? (
            <>
              {/* 1-Tap Musical Key Ribbon */}
              <div className="rec-key-ribbon" role="group" aria-label="코드(Key)별 빠른 선택">
                <button
                  type="button"
                  className={`rec-key-pill ${selectedKey === '' ? 'active' : ''}`}
                  onClick={() => setSelectedKey('')}
                >
                  전체 Key
                </button>
                {KEY_RIBBON_ORDER.map((k) => (
                  <button
                    key={k}
                    id={`rec-key-${k.replace('#', 'sharp')}`}
                    type="button"
                    className={`rec-key-pill ${selectedKey === k ? 'active' : ''}`}
                    onClick={() => setSelectedKey((prev) => (prev === k ? '' : k))}
                  >
                    <strong>{k}</strong>
                    <em>{keyCounts[k] || 0}</em>
                  </button>
                ))}
              </div>

              {/* 1-Tap Lyrics Theme Chips */}
              <div className="rec-theme-ribbon" role="group" aria-label="가사 주제별 필터">
                <button
                  type="button"
                  className={`rec-theme-chip ${selectedTheme === '' ? 'active' : ''}`}
                  onClick={() => setSelectedTheme('')}
                >
                  전체 주제
                </button>
                {WORSHIP_THEMES.map((theme) => (
                  <button
                    key={theme}
                    type="button"
                    className={`rec-theme-chip ${selectedTheme === theme ? 'active' : ''}`}
                    onClick={() => setSelectedTheme((prev) => (prev === theme ? '' : theme))}
                  >
                    {theme}
                  </button>
                ))}
              </div>

              {/* Search, Tempo, Group & Sort Controls */}
              <div className="library-toolbar">
                <div className="library-search-box">
                  <Search size={15} />
                  <input
                    id="input-rec-search"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="곡명, 떠오르는 가사 한 줄(예: 당연한 것, 광야), 찬양팀 검색..."
                  />
                  {query && (
                    <button
                      type="button"
                      className="icon-btn-subtle"
                      onClick={() => setQuery('')}
                      aria-label="검색어 지우기"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <div className="library-filter-row">
                  <select
                    className="library-select"
                    value={tempoFilter}
                    onChange={(e) => setTempoFilter(e.target.value)}
                    aria-label="템포 필터"
                  >
                    <option value="all">전체 템포</option>
                    <option value="fast">빠른 찬양 (105+)</option>
                    <option value="medium">미디엄 (90~104)</option>
                    <option value="slow">느린 경배 (~89)</option>
                  </select>

                  <select
                    id="select-rec-group"
                    className="library-select"
                    value={groupBy}
                    onChange={(e) => setGroupBy(e.target.value)}
                    aria-label="묶어보기 기준"
                  >
                    <option value="key">코드(Key)별 묶기</option>
                    <option value="theme">가사 주제별 묶기</option>
                    <option value="initial">가나다 초성별</option>
                    <option value="none">기본 목록</option>
                  </select>

                  <label className="library-sort-wrap">
                    <ArrowUpDown size={12} />
                    <select
                      id="select-rec-sort"
                      className="library-select library-sort-select"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                      aria-label="정렬 기준"
                    >
                      {REC_SORT_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {/* Songbook Directory Results */}
              {filteredSongs.length === 0 ? (
                <div className="library-empty">
                  <Music2 size={26} />
                  <strong>조건에 맞는 추천 찬양이 없습니다</strong>
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => {
                      setQuery('')
                      setSelectedKey('')
                      setSelectedTheme('')
                      setTempoFilter('all')
                    }}
                  >
                    필터 초기화
                  </button>
                </div>
              ) : (
                <div className="library-sections-wrap">
                  {groupedSections.map((sec) => (
                    <section key={sec.id} className="library-group-section">
                      {sec.title && (
                        <div className="library-group-header">
                          <Layers size={13} />
                          <strong>{sec.title}</strong>
                          <span>{sec.items.length}곡</span>
                        </div>
                      )}
                      <div className="rec-song-grid">
                        {sec.items.map((item) => {
                          const tempo = getTempoCategory(item.bpm)
                          const isAdded = justAddedId === item.id
                          return (
                            <article key={item.id} className="rec-song-row">
                              <div className="rec-song-main">
                                <span className="rec-song-key-badge">{item.key}</span>
                                <div className="rec-song-info">
                                  <div className="rec-song-title-line">
                                    <strong>{item.title}</strong>
                                    <span className="rec-song-artist">{item.artist}</span>
                                    <span className={`library-tempo-tag is-${tempo.id}`}>
                                      {item.bpm} BPM
                                    </span>
                                  </div>
                                  <p className="rec-song-lyric">&ldquo;{item.lyricHook}&rdquo;</p>
                                  <div className="rec-song-tags">
                                    {(item.themes || []).map((t) => (
                                      <span key={t} className="rec-mini-theme-tag">
                                        {t}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              </div>

                              <div className="rec-song-actions">
                                <button
                                  type="button"
                                  className={`rec-act-add ${isAdded ? 'added' : ''}`}
                                  onClick={() => handleAddSingleRec(item)}
                                  title="제목·키·템포를 콘티에 먼저 담습니다"
                                >
                                  {isAdded ? <Check size={12} /> : <Plus size={12} />}
                                  <span>{isAdded ? '담김!' : '콘티 담기'}</span>
                                </button>
                                {onSearchSheetForSong && (
                                  <button
                                    type="button"
                                    className="rec-act-btn"
                                    onClick={() => onSearchSheetForSong(item.title, item.key)}
                                    title="악보 검색창을 이 곡명으로 바로 엽니다"
                                  >
                                    <Search size={12} />
                                    <span>악보 찾기</span>
                                  </button>
                                )}
                                <a
                                  href={buildYoutubeSearchUrl(item.title, item.key, item.artist)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rec-act-btn is-yt"
                                  title="유튜브에서 이 찬양 들어보기"
                                >
                                  <CirclePlay size={12} />
                                  <span>듣기</span>
                                </a>
                              </div>
                            </article>
                          )
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </>
          ) : (
            /* Curated 4-Song Worship Conti Sets Tab */
            <div className="rec-sets-grid">
              {RECOMMENDED_CONTI_SETS.map((setItem) => {
                const setSongs = setItem.songIds.map(getRecommendedSongById).filter(Boolean)
                const isAdded = justAddedId === setItem.id
                return (
                  <article key={setItem.id} className="rec-set-card">
                    <div className="rec-set-head">
                      <div>
                        <h3>{setItem.title}</h3>
                        <p>{setItem.subtitle}</p>
                      </div>
                      <span className="rec-set-keyflow">{setItem.keyFlow}</span>
                    </div>

                    <div className="rec-set-meta-row">
                      <span className="rec-set-arc">{setItem.tempoArc}</span>
                    </div>

                    <ol className="rec-set-song-list">
                      {setSongs.map((s, idx) => (
                        <li key={s.id}>
                          <span className="rec-set-num">{idx + 1}</span>
                          <span className="rec-set-key">{s.key}</span>
                          <div className="rec-set-song-text">
                            <strong>{s.title}</strong>
                            <span>&ldquo;{s.lyricHook}&rdquo;</span>
                          </div>
                          <span className="rec-set-bpm">{s.bpm}</span>
                        </li>
                      ))}
                    </ol>

                    <div className="rec-set-footer">
                      <button
                        type="button"
                        className={`btn-library-add ${isAdded ? 'added' : ''}`}
                        onClick={() => handleAddSet(setItem)}
                      >
                        {isAdded ? (
                          <>
                            <Check size={14} />
                            <span>4곡 모두 담겼습니다!</span>
                          </>
                        ) : (
                          <>
                            <Plus size={14} />
                            <span>이 4곡 통째로 콘티에 담기</span>
                          </>
                        )}
                      </button>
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

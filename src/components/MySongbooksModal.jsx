import React, { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  BookMarked,
  BookOpen,
  Check,
  CheckSquare,
  Copy,
  Edit3,
  Eye,
  FileImage,
  FileText,
  FolderHeart,
  ImagePlus,
  Lock,
  LogIn,
  Music2,
  PenTool,
  Plus,
  Printer,
  Search,
  Share2,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react'
import QuickSheetBatchUploader from './QuickSheetBatchUploader'
import { createBlankSong } from '../data/worshipCatalog'
import { FULL_WORSHIP_SONG_INDEX } from '../data/worshipSongIndex'
import { cloneLibrarySongForConti, sortLibrarySongs } from '../utils/songLibrary'
import {
  encodeSongbookCoverNote,
  getSongbookCover,
  getSongbookCoverId,
  SONGBOOK_COVERS,
} from '../utils/storage'

const SONGBOOK_PRESETS = [
  { title: '주일 예배 대표 악보집', subtitle: '매주 자주 부르는 회중찬양 모음', coverId: 'teal' },
  { title: '금요 기도회 찬양집', subtitle: '깊은 기도와 임재를 위한 경배곡', coverId: 'navy' },
  { title: '청년부 워십북', subtitle: '모던 워십 · 인기 예배팀 찬양', coverId: 'amber' },
  { title: '성탄 · 절기 찬양집', subtitle: '부활절 · 추수감사 · 성탄절 대표곡', coverId: 'burgundy' },
  { title: '내 애창 찬양 모음', subtitle: '개인 묵상과 연습용 악보집', coverId: 'forest' },
]

const BOOK_SORT_OPTIONS = [
  { id: 'custom', label: '직접 정한 순서' },
  { id: 'key-asc', label: '코드(Key) 음계순 (C→B)' },
  { id: 'key-fifth', label: '코드 5도권순 (C→G→D→A)' },
  { id: 'title-asc', label: '노래 제목순 (ㄱ→ㅎ)' },
]

const QUICK_KEYS = ['A', 'Bb', 'B', 'C', 'D', 'Eb', 'E', 'F', 'G']

function normalizeKeyTitle(s = '') {
  return String(s || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9가-힣]/g, '')
}

function summarizeBookKeys(songs = []) {
  const counts = new Map()
  for (const s of songs) {
    const k = String(s?.key || '').trim()
    if (!k) continue
    counts.set(k, (counts.get(k) || 0) + 1)
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
}

export default function MySongbooksModal({
  isOpen,
  onClose,
  user,
  songbooks = [],
  librarySongs = [],
  onOpenAuth,
  onCreateSongbook,
  onUpdateSongbook,
  onDeleteSongbook,
  onAddSongsToSongbook,
  onArchiveUploadedSongs,
  onOpenSongbookInMode,
  onPrintSongbook,
  onShareSongbook,
  onSearchSheetForSongbook,
  onCopySongbookToConti,
}) {
  const [selectedBookId, setSelectedBookId] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newSubtitle, setNewSubtitle] = useState('')
  const [newCoverId, setNewCoverId] = useState('teal')

  // Detail view edit & song-adding state
  const [editingMeta, setEditingMeta] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editSubtitle, setEditSubtitle] = useState('')
  const [editCoverId, setEditCoverId] = useState('teal')

  const [addSourceTab, setAddSourceTab] = useState('') // '' | 'upload' | 'library' | 'recommended'
  const [pickerQuery, setPickerQuery] = useState('')
  const [pickerKey, setPickerKey] = useState('')
  const [selectedPickerIds, setSelectedPickerIds] = useState(() => new Set())
  const [bookSortBy, setBookSortBy] = useState('custom')
  const [bookSearchQuery, setBookSearchQuery] = useState('')
  const [toastMsg, setToastMsg] = useState('')

  const activeBook = useMemo(
    () => songbooks.find((b) => b.id === selectedBookId) || null,
    [songbooks, selectedBookId]
  )

  const activeBookTitleNorms = useMemo(() => {
    const set = new Set()
    for (const s of activeBook?.songs || []) {
      const n = normalizeKeyTitle(s.title)
      if (n) set.add(n)
    }
    return set
  }, [activeBook])

  const displayedBookSongs = useMemo(() => {
    const raw = activeBook?.songs || []
    const q = bookSearchQuery.trim().toLowerCase()
    const filtered = q
      ? raw.filter((s) =>
          [s.title, s.key, s.artist, s.leaderNote].join(' ').toLowerCase().includes(q)
        )
      : raw
    if (bookSortBy === 'custom') return filtered
    return sortLibrarySongs(filtered, bookSortBy)
  }, [activeBook, bookSearchQuery, bookSortBy])

  const filteredLibraryPicker = useMemo(() => {
    if (addSourceTab !== 'library') return []
    const q = pickerQuery.trim().toLowerCase()
    return librarySongs.filter((s) => {
      if (pickerKey && String(s.key || '').toUpperCase() !== pickerKey.toUpperCase()) return false
      if (!q) return true
      return [s.title, s.key, s.artist, s.leaderNote].join(' ').toLowerCase().includes(q)
    })
  }, [addSourceTab, librarySongs, pickerQuery, pickerKey])

  const filteredRecommendedPicker = useMemo(() => {
    if (addSourceTab !== 'recommended') return []
    const q = pickerQuery.trim().toLowerCase()
    const list = FULL_WORSHIP_SONG_INDEX.filter((s) => {
      if (pickerKey && String(s.key || '').toUpperCase() !== pickerKey.toUpperCase()) return false
      if (!q) return true
      return [s.title, s.alias, s.key, s.artist].join(' ').toLowerCase().includes(q)
    })
    return list.slice(0, 80)
  }, [addSourceTab, pickerQuery, pickerKey])

  if (!isOpen) return null

  const showToast = (msg) => {
    setToastMsg(msg)
    setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? '' : cur))
    }, 2600)
  }

  const switchAddSourceTab = (nextTab) => {
    setAddSourceTab((cur) => (cur === nextTab ? '' : nextTab))
    setPickerQuery('')
    setPickerKey('')
    setSelectedPickerIds(new Set())
  }

  const handleCreateSubmit = (e) => {
    e.preventDefault()
    const trimmed = newTitle.trim()
    if (!trimmed) return
    const createdId = onCreateSongbook?.({
      title: trimmed,
      subtitle: newSubtitle.trim(),
      coverId: newCoverId,
    })
    setNewTitle('')
    setNewSubtitle('')
    setNewCoverId('teal')
    setCreateOpen(false)
    if (createdId) {
      setSelectedBookId(createdId)
      setAddSourceTab('')
      setSelectedPickerIds(new Set())
      setBookSortBy('custom')
      showToast(`「${trimmed}」 악보집을 만들었습니다! 원하는 곡을 한꺼번에 담아보세요.`)
    }
  }

  const openBookDetail = (book) => {
    setSelectedBookId(book.id)
    setEditingMeta(false)
    setAddSourceTab('')
    setPickerQuery('')
    setPickerKey('')
    setSelectedPickerIds(new Set())
    setBookSearchQuery('')
    setBookSortBy('custom')
    setToastMsg('')
  }

  const startEditMeta = () => {
    if (!activeBook) return
    setEditTitle(activeBook.title || '')
    setEditSubtitle(activeBook.theme || '')
    setEditCoverId(getSongbookCoverId(activeBook))
    setEditingMeta(true)
  }

  const saveEditMeta = (e) => {
    e.preventDefault()
    if (!activeBook) return
    const trimmed = editTitle.trim() || activeBook.title
    onUpdateSongbook?.(activeBook.id, (prev) => ({
      ...prev,
      title: trimmed,
      theme: editSubtitle.trim(),
      notes: encodeSongbookCoverNote(editCoverId, prev.notes),
      updatedAt: new Date().toISOString(),
    }))
    setEditingMeta(false)
    showToast('악보집 표지 정보를 저장했습니다.')
  }

  const buildRecommendedDraft = (item) =>
    createBlankSong({
      title: item.title,
      key: item.key || 'G',
      bpm: item.bpm || 76,
      artist: item.artist || '',
      youtubeUrl: item.youtubeUrl || '',
      sheetType: 'chordchart',
      chordChartText: `${item.alias ? `[참고] ${item.alias}\n\n` : ''}(※ 스튜디오에서 [악보 추가]로 악보 이미지를 연결하거나 코드를 입력해 주세요)`,
      leaderNote: item.alias || item.artist || '',
    })

  const handleAddFromLibrary = (libSong) => {
    if (!activeBook) return
    const cloned = cloneLibrarySongForConti(libSong)
    onAddSongsToSongbook?.(activeBook.id, [cloned])
    showToast(`「${libSong.title} (${libSong.key || 'G'})」을 악보집에 담았습니다.`)
  }

  const handleAddFromRecommended = (item) => {
    if (!activeBook) return
    onAddSongsToSongbook?.(activeBook.id, [buildRecommendedDraft(item)])
    showToast(`「${item.title} (${item.key || 'G'})」을 악보집에 담았습니다.`)
  }

  const togglePickerSelect = (id) => {
    setSelectedPickerIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleSelectAllVisiblePicker = () => {
    const visibleIds =
      addSourceTab === 'library'
        ? filteredLibraryPicker.map((s) => s.libraryKey)
        : filteredRecommendedPicker.map((s) => s.id)
    if (visibleIds.length === 0) return
    setSelectedPickerIds((prev) => {
      const allSelected = visibleIds.every((id) => prev.has(id))
      if (allSelected) {
        const next = new Set(prev)
        visibleIds.forEach((id) => next.delete(id))
        return next
      }
      const next = new Set(prev)
      visibleIds.forEach((id) => next.add(id))
      return next
    })
  }

  const handleBatchAddPicked = () => {
    if (!activeBook || selectedPickerIds.size === 0) return
    let songsToAdd = []
    if (addSourceTab === 'library') {
      songsToAdd = librarySongs
        .filter((s) => selectedPickerIds.has(s.libraryKey))
        .map((s) => cloneLibrarySongForConti(s))
    } else if (addSourceTab === 'recommended') {
      songsToAdd = FULL_WORSHIP_SONG_INDEX
        .filter((s) => selectedPickerIds.has(s.id))
        .map((s) => buildRecommendedDraft(s))
    }
    if (songsToAdd.length === 0) return
    onAddSongsToSongbook?.(activeBook.id, songsToAdd)
    setSelectedPickerIds(new Set())
    showToast(`선택한 ${songsToAdd.length}곡을 「${activeBook.title}」에 한꺼번에 담았습니다!`)
  }

  const handleCommitQuickUploadedSongs = (uploadedSongs) => {
    if (!activeBook || !Array.isArray(uploadedSongs) || uploadedSongs.length === 0) return
    onAddSongsToSongbook?.(activeBook.id, uploadedSongs)
    onArchiveUploadedSongs?.(uploadedSongs, { sourceTitle: activeBook.title })
    setAddSourceTab('')
    showToast(
      `악보 ${uploadedSongs.length}곡을 「${activeBook.title}」에 저장하고 내 악보 보관함에도 자동 보관했습니다!`
    )
  }

  const handleMoveSong = (songId, direction) => {
    if (!activeBook) return
    onUpdateSongbook?.(activeBook.id, (prev) => {
      const list = [...(prev.songs || [])]
      const idx = list.findIndex((s) => s.id === songId)
      const target = idx + direction
      if (idx < 0 || target < 0 || target >= list.length) return prev
      const [moved] = list.splice(idx, 1)
      list.splice(target, 0, moved)
      return { ...prev, songs: list, updatedAt: new Date().toISOString() }
    })
  }

  const handleRemoveSong = (songId, songTitle) => {
    if (!activeBook) return
    onUpdateSongbook?.(activeBook.id, (prev) => ({
      ...prev,
      songs: (prev.songs || []).filter((s) => s.id !== songId),
      updatedAt: new Date().toISOString(),
    }))
    showToast(`「${songTitle}」을 악보집에서 뺐습니다.`)
  }

  const handleSaveCurrentSortOrder = () => {
    if (!activeBook || bookSortBy === 'custom') return
    onUpdateSongbook?.(activeBook.id, (prev) => ({
      ...prev,
      songs: sortLibrarySongs(prev.songs || [], bookSortBy),
      updatedAt: new Date().toISOString(),
    }))
    setBookSortBy('custom')
    showToast('정렬된 순서를 악보집 기본 순서로 저장했습니다!')
  }

  const handleDeleteBook = (book) => {
    const ok = window.confirm(
      `「${book.title}」 악보집(${book.songs?.length || 0}곡)을 삭제하시겠습니까?\n휴지통으로 이동하며 30일 안에 복원할 수 있습니다.`
    )
    if (!ok) return
    onDeleteSongbook?.(book.id)
    if (selectedBookId === book.id) {
      setSelectedBookId('')
    }
  }

  const activeCover = activeBook ? getSongbookCover(activeBook) : SONGBOOK_COVERS[0]

  return (
    <div
      className="modal-backdrop no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="my-songbooks-title"
    >
      <div className="modal-panel modal-xl my-songbooks-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <div className="modal-title-status-row">
              <h2 id="my-songbooks-title">
                <BookMarked size={19} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                {activeBook ? activeBook.title : `나만의 악보집${user ? ` (${songbooks.length}권)` : ''}`}
              </h2>
            </div>
            <p className="modal-subtitle">
              {!user
                ? '로그인하시면 주제·예배·코드별로 나만의 맞춤 악보집을 만들고 클라우드에 안전하게 보관할 수 있습니다.'
                : activeBook
                  ? `${activeBook.theme || '나만의 맞춤 찬양 악보집'} · 총 ${activeBook.songs?.length || 0}곡`
                  : '내 악보 보관함, 악보 검색·업로드, 추천 선곡집에서 원하는 곡을 모아 나만의 악보집을 제작하세요.'}
            </p>
          </div>
          <div className="library-header-actions">
            {user && !activeBook && (
              <button
                id="btn-create-new-songbook"
                type="button"
                className="btn-library-share-toggle"
                onClick={() => setCreateOpen((v) => !v)}
              >
                <Plus size={14} />
                <span>{createOpen ? '닫기' : '새 악보집 만들기'}</span>
              </button>
            )}
            <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
              <X size={20} />
            </button>
          </div>
        </header>

        <div className="modal-body songbook-modal-body">
          {/* ============================================================
              LOGGED-OUT GATE: Require login to create & view custom songbooks
              ============================================================ */}
          {!user ? (
            <div id="songbook-login-gate" className="songbook-login-gate">
              <div className="songbook-gate-icon">
                <Lock size={30} />
              </div>
              <h3>로그인 후 나만의 악보집을 만들어 보세요</h3>
              <p>
                로그인하시면 내 계정에 맞춤 악보집이 클라우드로 자동 저장되어,
                아이패드 · 핸드폰 · PC 어디서나 내가 만든 악보집을 그대로 열고 인쇄·공유할 수 있습니다.
              </p>
              <ul className="songbook-gate-features">
                <li>
                  <BookMarked size={15} />
                  <span>주일 예배 · 금요 기도회 · 절기별 등 원하는 만큼 악보집 제작</span>
                </li>
                <li>
                  <FolderHeart size={15} />
                  <span>내 악보 보관함 · 사진/PDF 악보 · 추천 선곡집(1,255곡)에서 1초 담기</span>
                </li>
                <li>
                  <Eye size={15} />
                  <span>전체화면 예배 뷰어 · 애플 펜슬 필기 · A4 악보집 책자 출력 · 링크/QR 공유</span>
                </li>
              </ul>
              <button
                id="btn-songbook-login-cta"
                type="button"
                className="btn-primary songbook-gate-cta"
                onClick={() => {
                  onClose?.()
                  onOpenAuth?.()
                }}
              >
                <LogIn size={16} />
                <span>로그인 · 회원가입하고 악보집 만들기</span>
              </button>
            </div>
          ) : !activeBook ? (
            /* ============================================================
               LOGGED-IN SHELF VIEW: Create + Browse My Custom Songbooks
               ============================================================ */
            <div className="songbook-shelf-view">
              {toastMsg && (
                <div className="library-added-toast" role="status">
                  <Check size={14} />
                  <span>{toastMsg}</span>
                </div>
              )}

              {/* Create New Songbook Form */}
              {(createOpen || songbooks.length === 0) && (
                <form
                  id="form-create-songbook"
                  className="songbook-create-card"
                  onSubmit={handleCreateSubmit}
                >
                  <div className="songbook-create-head">
                    <strong>
                      <Sparkles size={15} />
                      <span>새 악보집 만들기</span>
                    </strong>
                    <span>빠른 추천 제목을 누르거나 직접 입력해 주세요</span>
                  </div>

                  <div className="songbook-preset-row">
                    {SONGBOOK_PRESETS.map((preset) => (
                      <button
                        key={preset.title}
                        type="button"
                        className="songbook-preset-chip"
                        onClick={() => {
                          setNewTitle(preset.title)
                          setNewSubtitle(preset.subtitle)
                          setNewCoverId(preset.coverId)
                        }}
                      >
                        {preset.title}
                      </button>
                    ))}
                  </div>

                  <div className="songbook-form-grid">
                    <label className="songbook-field">
                      <span>악보집 이름 *</span>
                      <input
                        id="input-new-songbook-title"
                        type="text"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        placeholder="예: 주일 예배 대표 악보집"
                        required
                      />
                    </label>
                    <label className="songbook-field">
                      <span>부제목 / 설명 (선택)</span>
                      <input
                        id="input-new-songbook-subtitle"
                        type="text"
                        value={newSubtitle}
                        onChange={(e) => setNewSubtitle(e.target.value)}
                        placeholder="예: 우리 팀이 자주 부르는 찬양 30선"
                      />
                    </label>
                  </div>

                  <div className="songbook-cover-picker-row">
                    <span className="songbook-cover-label">표지 색상</span>
                    <div className="songbook-cover-swatches">
                      {SONGBOOK_COVERS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className={`songbook-cover-swatch ${newCoverId === c.id ? 'active' : ''}`}
                          style={{ '--cover-accent': c.accent }}
                          onClick={() => setNewCoverId(c.id)}
                          title={c.label}
                        >
                          <span className="songbook-swatch-dot" />
                          <span>{c.label}</span>
                        </button>
                      ))}
                    </div>
                    <button
                      id="btn-submit-new-songbook"
                      type="submit"
                      className="btn-primary songbook-submit-btn"
                      disabled={!newTitle.trim()}
                    >
                      <Plus size={15} />
                      <span>악보집 만들기</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Shelf Grid of User's Custom Songbooks */}
              {songbooks.length > 0 && (
                <div id="songbook-shelf-grid" className="songbook-shelf-grid">
                  {songbooks.map((book) => {
                    const cover = getSongbookCover(book)
                    const topKeys = summarizeBookKeys(book.songs)
                    const songCount = book.songs?.length || 0
                    return (
                      <article
                        key={book.id}
                        className="songbook-card"
                        style={{ '--book-accent': cover.accent, '--book-soft': cover.soft }}
                      >
                        <div className="songbook-card-spine" aria-hidden="true" />
                        <div className="songbook-card-content">
                          <button
                            type="button"
                            className="songbook-card-hit"
                            onClick={() => openBookDetail(book)}
                          >
                            <div className="songbook-card-top">
                              <span className="songbook-card-badge">
                                <BookOpen size={12} />
                                <span>{songCount}곡</span>
                              </span>
                              <span className="songbook-card-updated">
                                {book.updatedAt ? String(book.updatedAt).slice(0, 10) : '방금 생성'}
                              </span>
                            </div>
                            <h3 className="songbook-card-title">{book.title}</h3>
                            <p className="songbook-card-sub">
                              {book.theme || '원하는 찬양 악보를 담아 나만의 악보집으로 구성하세요'}
                            </p>
                            {topKeys.length > 0 ? (
                              <div className="songbook-card-keys">
                                {topKeys.map(([k, count]) => (
                                  <span key={k} className="songbook-key-chip">
                                    {k} <em>{count}</em>
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="songbook-empty-hint">아직 담긴 곡 없음 · 눌러서 곡 담기</span>
                            )}
                          </button>

                          <div className="songbook-card-actions">
                            <button
                              type="button"
                              className="songbook-act primary"
                              onClick={() => openBookDetail(book)}
                            >
                              <BookOpen size={13} />
                              <span>곡 관리</span>
                            </button>
                            <button
                              type="button"
                              className="songbook-act"
                              disabled={songCount === 0}
                              onClick={() => onOpenSongbookInMode?.(book.id, 'viewer')}
                              title="예배 전용 전체화면 뷰어로 악보집 열기"
                            >
                              <Eye size={13} />
                              <span>뷰어</span>
                            </button>
                            <button
                              type="button"
                              className="songbook-act"
                              disabled={songCount === 0}
                              onClick={() => onPrintSongbook?.(book.id)}
                              title="A4 악보집 책자 출력"
                            >
                              <Printer size={13} />
                              <span>인쇄</span>
                            </button>
                            <button
                              type="button"
                              className="songbook-act danger"
                              onClick={() => handleDeleteBook(book)}
                              title="이 악보집 삭제"
                              aria-label={`${book.title} 삭제`}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          ) : (
            /* ============================================================
               BOOK DETAIL VIEW: Manage Songs, Add Sheets, Sort, View, Print, Share
               ============================================================ */
            <div
              id="songbook-detail-view"
              className="songbook-detail-view"
              style={{ '--book-accent': activeCover.accent, '--book-soft': activeCover.soft }}
            >
              {/* Top Navigation + Actions */}
              <div className="songbook-detail-topbar">
                <button
                  id="btn-songbook-back-shelf"
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => setSelectedBookId('')}
                >
                  <ArrowLeft size={14} />
                  <span>악보집 목록</span>
                </button>

                <div className="songbook-detail-actions">
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={startEditMeta}
                  >
                    <Edit3 size={13} />
                    <span>표지 수정</span>
                  </button>
                  <button
                    id="btn-songbook-open-viewer"
                    type="button"
                    className="btn-primary-sm"
                    disabled={(activeBook.songs?.length || 0) === 0}
                    onClick={() => onOpenSongbookInMode?.(activeBook.id, 'viewer')}
                  >
                    <Eye size={13} />
                    <span>예배 뷰어</span>
                  </button>
                  <button
                    id="btn-songbook-open-editor"
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => onOpenSongbookInMode?.(activeBook.id, 'editor')}
                  >
                    <PenTool size={13} />
                    <span>스튜디오 편집</span>
                  </button>
                  <button
                    id="btn-songbook-print"
                    type="button"
                    className="btn-secondary-sm"
                    disabled={(activeBook.songs?.length || 0) === 0}
                    onClick={() => onPrintSongbook?.(activeBook.id)}
                  >
                    <Printer size={13} />
                    <span>A4 인쇄</span>
                  </button>
                  <button
                    id="btn-songbook-share"
                    type="button"
                    className="btn-secondary-sm"
                    disabled={(activeBook.songs?.length || 0) === 0}
                    onClick={() => onShareSongbook?.(activeBook.id)}
                  >
                    <Share2 size={13} />
                    <span>공유</span>
                  </button>
                  <button
                    id="btn-songbook-to-conti"
                    type="button"
                    className="btn-secondary-sm"
                    disabled={(activeBook.songs?.length || 0) === 0}
                    onClick={() => {
                      onCopySongbookToConti?.(activeBook)
                      showToast(`「${activeBook.title}」 곡들로 새 예배 콘티를 만들었습니다!`)
                    }}
                    title="이 악보집의 곡들로 새 예배 콘티를 복제합니다"
                  >
                    <Copy size={13} />
                    <span>콘티로 복사</span>
                  </button>
                </div>
              </div>

              {toastMsg && (
                <div className="library-added-toast" role="status">
                  <Check size={14} />
                  <span>{toastMsg}</span>
                </div>
              )}

              {/* Inline Book Cover Editor */}
              {editingMeta && (
                <form className="songbook-create-card" onSubmit={saveEditMeta}>
                  <div className="songbook-form-grid">
                    <label className="songbook-field">
                      <span>악보집 이름</span>
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        required
                      />
                    </label>
                    <label className="songbook-field">
                      <span>부제목 / 설명</span>
                      <input
                        type="text"
                        value={editSubtitle}
                        onChange={(e) => setEditSubtitle(e.target.value)}
                      />
                    </label>
                  </div>
                  <div className="songbook-cover-picker-row">
                    <span className="songbook-cover-label">표지 색상</span>
                    <div className="songbook-cover-swatches">
                      {SONGBOOK_COVERS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className={`songbook-cover-swatch ${editCoverId === c.id ? 'active' : ''}`}
                          style={{ '--cover-accent': c.accent }}
                          onClick={() => setEditCoverId(c.id)}
                        >
                          <span className="songbook-swatch-dot" />
                          <span>{c.label}</span>
                        </button>
                      ))}
                    </div>
                    <div className="songbook-edit-btns">
                      <button type="button" className="btn-secondary-sm" onClick={() => setEditingMeta(false)}>
                        취소
                      </button>
                      <button type="submit" className="btn-primary-sm">
                        저장
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* 4 Ways to Add Songs into This Songbook */}
              <div className="songbook-add-bar">
                <span className="songbook-add-label">
                  <Plus size={14} />
                  <span>이 악보집에 곡 담기</span>
                </span>
                <div className="songbook-add-buttons">
                  <button
                    id="btn-songbook-quick-upload"
                    type="button"
                    className={`songbook-add-tab is-quick-upload ${addSourceTab === 'upload' ? 'active' : ''}`}
                    onClick={() => switchAddSourceTab('upload')}
                  >
                    <ImagePlus size={13} />
                    <span>사진 여러 장 바로 올리기</span>
                  </button>
                  <button
                    id="btn-songbook-add-library"
                    type="button"
                    className={`songbook-add-tab ${addSourceTab === 'library' ? 'active' : ''}`}
                    onClick={() => switchAddSourceTab('library')}
                  >
                    <FolderHeart size={13} />
                    <span>내 악보 보관함 ({librarySongs.length})</span>
                  </button>
                  <button
                    id="btn-songbook-add-recommended"
                    type="button"
                    className={`songbook-add-tab ${addSourceTab === 'recommended' ? 'active' : ''}`}
                    onClick={() => switchAddSourceTab('recommended')}
                  >
                    <BookOpen size={13} />
                    <span>추천 선곡집 ({FULL_WORSHIP_SONG_INDEX.length}곡)</span>
                  </button>
                  <button
                    id="btn-songbook-add-upload"
                    type="button"
                    className="songbook-add-tab is-upload"
                    onClick={() => onSearchSheetForSongbook?.(activeBook.id)}
                  >
                    <Search size={13} />
                    <span>웹 악보 검색 · PDF</span>
                  </button>
                </div>
              </div>

              {/* Direct Multi-Photo Batch Uploader Inside Songbook */}
              {addSourceTab === 'upload' && (
                <QuickSheetBatchUploader
                  targetLabel={activeBook.title}
                  onCommitSongs={handleCommitQuickUploadedSongs}
                  onClose={() => setAddSourceTab('')}
                />
              )}

              {/* Inline Multi-Select Song Picker Drawer (Library or 1,255-Song Index) */}
              {(addSourceTab === 'library' || addSourceTab === 'recommended') && (
                <section id="songbook-picker-drawer" className="songbook-picker-drawer">
                  <div className="songbook-picker-head">
                    <div className="library-search-box songbook-picker-search">
                      <Search size={14} />
                      <input
                        id="input-songbook-picker-search"
                        type="text"
                        value={pickerQuery}
                        onChange={(e) => setPickerQuery(e.target.value)}
                        placeholder={
                          addSourceTab === 'library'
                            ? '내 악보 보관함에서 곡명·코드 검색...'
                            : '1,255곡 선곡집에서 제목·찬송가 번호·코드 검색...'
                        }
                      />
                      {pickerQuery && (
                        <button
                          type="button"
                          className="icon-btn-subtle"
                          onClick={() => setPickerQuery('')}
                          aria-label="검색어 지우기"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      onClick={() => switchAddSourceTab('')}
                    >
                      닫기
                    </button>
                  </div>

                  <div className="rec-key-ribbon">
                    <button
                      type="button"
                      className={`rec-key-pill ${pickerKey === '' ? 'active' : ''}`}
                      onClick={() => setPickerKey('')}
                    >
                      전체 Key
                    </button>
                    {QUICK_KEYS.map((k) => (
                      <button
                        key={k}
                        type="button"
                        className={`rec-key-pill ${pickerKey === k ? 'active' : ''}`}
                        onClick={() => setPickerKey((prev) => (prev === k ? '' : k))}
                      >
                        <strong>{k}</strong>
                      </button>
                    ))}
                  </div>

                  {/* Multi-select batch action bar */}
                  {((addSourceTab === 'library' && filteredLibraryPicker.length > 0) ||
                    (addSourceTab === 'recommended' && filteredRecommendedPicker.length > 0)) && (
                    <div id="songbook-picker-batch-bar" className="songbook-picker-batch-bar">
                      <div className="songbook-picker-batch-left">
                        <button
                          id="btn-songbook-picker-select-all"
                          type="button"
                          className="btn-secondary-sm"
                          onClick={handleSelectAllVisiblePicker}
                        >
                          <CheckSquare size={13} />
                          <span>표시된 곡 전체 선택</span>
                        </button>
                        {selectedPickerIds.size > 0 && (
                          <button
                            type="button"
                            className="btn-secondary-sm"
                            onClick={() => setSelectedPickerIds(new Set())}
                          >
                            선택 해제 ({selectedPickerIds.size})
                          </button>
                        )}
                        <span className="batch-hint-inline">
                          체크박스로 여러 곡을 고른 뒤 한꺼번에 담거나, 오른쪽 [담기]로 바로 추가하세요
                        </span>
                      </div>
                      <button
                        id="btn-songbook-batch-add-picked"
                        type="button"
                        className="btn-primary-sm"
                        disabled={selectedPickerIds.size === 0}
                        onClick={handleBatchAddPicked}
                      >
                        <Plus size={13} />
                        <span>
                          {selectedPickerIds.size > 0
                            ? `선택한 ${selectedPickerIds.size}곡 한꺼번에 담기`
                            : '여러 곡 체크 후 한꺼번에 담기'}
                        </span>
                      </button>
                    </div>
                  )}

                  {addSourceTab === 'library' ? (
                    filteredLibraryPicker.length === 0 ? (
                      <div className="songbook-picker-empty">
                        <span>
                          {librarySongs.length === 0
                            ? '아직 내 악보 보관함에 저장된 악보가 없습니다. [사진 여러 장 바로 올리기]로 악보를 한꺼번에 올려보세요!'
                            : '검색 조건에 맞는 보관함 악보가 없습니다.'}
                        </span>
                      </div>
                    ) : (
                      <ul className="songbook-picker-list">
                        {filteredLibraryPicker.map((s) => {
                          const alreadyIn = activeBookTitleNorms.has(normalizeKeyTitle(s.title))
                          const isChecked = selectedPickerIds.has(s.libraryKey)
                          return (
                            <li
                              key={s.libraryKey}
                              className={`songbook-picker-item ${isChecked ? 'is-checked' : ''}`}
                            >
                              <button
                                type="button"
                                className={`batch-check-btn ${isChecked ? 'checked' : ''}`}
                                onClick={() => togglePickerSelect(s.libraryKey)}
                                aria-pressed={isChecked}
                                aria-label={`${s.title} 선택`}
                              >
                                {isChecked ? <CheckSquare size={16} /> : <Square size={16} />}
                              </button>
                              <span className="rec-index-key">{s.key || 'G'}</span>
                              <button
                                type="button"
                                className="songbook-picker-text songbook-picker-hit"
                                onClick={() => togglePickerSelect(s.libraryKey)}
                              >
                                <strong>{s.title}</strong>
                                <span>
                                  {s.sheetType === 'image' ? '이미지 악보' : '코드 악보'}
                                  {s.artist ? ` · ${s.artist}` : ''}
                                </span>
                              </button>
                              <button
                                type="button"
                                className={`rec-act-add ${alreadyIn ? 'added' : ''}`}
                                onClick={() => handleAddFromLibrary(s)}
                              >
                                {alreadyIn ? <Check size={12} /> : <Plus size={12} />}
                                <span>{alreadyIn ? '또 담기' : '담기'}</span>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    )
                  ) : (
                    <ul className="songbook-picker-list">
                      {filteredRecommendedPicker.map((s) => {
                        const alreadyIn = activeBookTitleNorms.has(normalizeKeyTitle(s.title))
                        const isChecked = selectedPickerIds.has(s.id)
                        return (
                          <li
                            key={s.id}
                            className={`songbook-picker-item ${isChecked ? 'is-checked' : ''}`}
                          >
                            <button
                              type="button"
                              className={`batch-check-btn ${isChecked ? 'checked' : ''}`}
                              onClick={() => togglePickerSelect(s.id)}
                              aria-pressed={isChecked}
                              aria-label={`${s.title} 선택`}
                            >
                              {isChecked ? <CheckSquare size={16} /> : <Square size={16} />}
                            </button>
                            <span className="rec-index-key">{s.key || 'G'}</span>
                            <button
                              type="button"
                              className="songbook-picker-text songbook-picker-hit"
                              onClick={() => togglePickerSelect(s.id)}
                            >
                              <strong>
                                {s.title}
                                {s.alias ? ` (${s.alias})` : ''}
                              </strong>
                              <span>{s.isLatest ? '★ 최신 추천 찬양' : '코드별 찬양 선곡집'}</span>
                            </button>
                            <button
                              type="button"
                              className={`rec-act-add ${alreadyIn ? 'added' : ''}`}
                              onClick={() => handleAddFromRecommended(s)}
                            >
                              {alreadyIn ? <Check size={12} /> : <Plus size={12} />}
                              <span>{alreadyIn ? '담김' : '담기'}</span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </section>
              )}

              {/* Songs List Toolbar (Search + Sort + Save Order) */}
              <div className="songbook-list-toolbar">
                <div className="library-search-box songbook-list-search">
                  <Search size={14} />
                  <input
                    type="text"
                    value={bookSearchQuery}
                    onChange={(e) => setBookSearchQuery(e.target.value)}
                    placeholder={`이 악보집 안의 ${activeBook.songs?.length || 0}곡 검색...`}
                  />
                </div>
                <div className="songbook-sort-controls">
                  <label className="library-sort-wrap">
                    <ArrowUpDown size={12} />
                    <select
                      className="library-select library-sort-select"
                      value={bookSortBy}
                      onChange={(e) => setBookSortBy(e.target.value)}
                      aria-label="악보집 곡 정렬 기준"
                    >
                      {BOOK_SORT_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {bookSortBy !== 'custom' && (activeBook.songs?.length || 0) > 1 && (
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      onClick={handleSaveCurrentSortOrder}
                    >
                      <Check size={12} />
                      <span>이 순서로 저장</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Book Songs Table / List */}
              {(activeBook.songs?.length || 0) === 0 ? (
                <div className="library-empty songbook-empty-box">
                  <Music2 size={28} />
                  <strong>아직 이 악보집에 담긴 곡이 없습니다</strong>
                  <p>
                    악보 사진을 여러 장 한꺼번에 올리거나, 보관함·추천 선곡집에서 여러 곡을 체크해서 한 번에 담아보세요.
                  </p>
                  <div className="songbook-empty-quick-actions">
                    <button
                      type="button"
                      className="btn-primary-sm"
                      onClick={() => switchAddSourceTab('upload')}
                    >
                      <ImagePlus size={14} />
                      <span>사진 여러 장 바로 올리기</span>
                    </button>
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      onClick={() => switchAddSourceTab('recommended')}
                    >
                      <BookOpen size={14} />
                      <span>추천 선곡집에서 여러 곡 담기</span>
                    </button>
                    {librarySongs.length > 0 && (
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        onClick={() => switchAddSourceTab('library')}
                      >
                        <FolderHeart size={14} />
                        <span>내 악보 보관함에서 담기</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <ol id="songbook-songs-list" className="songbook-songs-list">
                  {displayedBookSongs.map((song, idx) => (
                    <li key={song.id} className="songbook-song-row">
                      <span className="songbook-track-num">{String(idx + 1).padStart(2, '0')}</span>
                      <span className="rec-index-key">{song.key || 'G'}</span>
                      <button
                        type="button"
                        className="songbook-song-main-hit"
                        onClick={() => onOpenSongbookInMode?.(activeBook.id, 'viewer', song.id)}
                        title="누르면 이 곡 악보를 뷰어로 바로 엽니다"
                      >
                        <strong>{song.title}</strong>
                        <span className="songbook-song-meta">
                          {song.sheetType === 'image' ? (
                            <span className="songbook-sheet-pill is-img">
                              <FileImage size={11} /> 악보 이미지
                            </span>
                          ) : (
                            <span className="songbook-sheet-pill">
                              <FileText size={11} /> 코드 악보
                            </span>
                          )}
                          {song.bpm ? <span>{song.bpm} BPM</span> : null}
                          {song.artist ? <span>· {song.artist}</span> : null}
                        </span>
                      </button>

                      <div className="songbook-song-actions">
                        {bookSortBy === 'custom' && !bookSearchQuery && (
                          <>
                            <button
                              type="button"
                              className="rec-idx-icon-btn"
                              disabled={idx === 0}
                              onClick={() => handleMoveSong(song.id, -1)}
                              title="위로 이동"
                              aria-label={`${song.title} 위로 이동`}
                            >
                              <ArrowUp size={12} />
                            </button>
                            <button
                              type="button"
                              className="rec-idx-icon-btn"
                              disabled={idx === displayedBookSongs.length - 1}
                              onClick={() => handleMoveSong(song.id, 1)}
                              title="아래로 이동"
                              aria-label={`${song.title} 아래로 이동`}
                            >
                              <ArrowDown size={12} />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="rec-act-btn"
                          onClick={() => onOpenSongbookInMode?.(activeBook.id, 'editor', song.id)}
                          title="악보 스튜디오에서 편집"
                        >
                          <PenTool size={11} />
                          <span>편집</span>
                        </button>
                        <button
                          type="button"
                          className="rec-idx-icon-btn songbook-del-song"
                          onClick={() => handleRemoveSong(song.id, song.title)}
                          title="악보집에서 제거"
                          aria-label={`${song.title} 제거`}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Check,
  CheckSquare,
  CirclePlay,
  Download,
  FileText,
  FolderHeart,
  KeyRound,
  ListMusic,
  Loader2,
  Lock,
  Maximize2,
  Music2,
  Square,
  Users,
  X,
} from 'lucide-react'
import { fetchViewerShare } from '../utils/authApi'
import { buildSongLibraryKey, cloneLibrarySongForConti } from '../utils/songLibrary'
import SheetMusicRenderer from './SheetMusicRenderer'

export default function SharedLibraryModal({
  shareId,
  onClose,
  user,
  onOpenAuthModal,
  onImportSongsToMyLibrary,
  onCreateContiFromSharedSongs,
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [lockedMeta, setLockedMeta] = useState(null)
  const [wrongPin, setWrongPin] = useState(false)
  const [pendingTeam, setPendingTeam] = useState(false)
  const [pinInput, setPinInput] = useState('')
  const [libraryData, setLibraryData] = useState(null)
  const [selectedKeys, setSelectedKeys] = useState(() => new Set())
  const [previewSong, setPreviewSong] = useState(null)
  const [savedCount, setSavedCount] = useState(0)

  const loadShare = useCallback(
    async (attemptPin = '') => {
      if (!shareId) return
      setLoading(true)
      setError('')
      try {
        const res = await fetchViewerShare(shareId, attemptPin)
        if (res?.authorized && res?.conti) {
          const songs = Array.isArray(res.conti.songs) ? res.conti.songs : []
          setLibraryData({
            title: res.conti.title || '공유된 악보 보관함',
            ownerName: res.conti.ownerName || res.conti.leader || '공유자',
            date: res.conti.date || '',
            songs,
          })
          setSelectedKeys(new Set(songs.map((s) => s.libraryKey || buildSongLibraryKey(s))))
          setLockedMeta(null)
          setWrongPin(false)
          setPendingTeam(false)
        } else if (res?.locked) {
          setLockedMeta(res.meta || { accessMode: 'pin' })
          setWrongPin(Boolean(res.wrongPin))
          setPendingTeam(Boolean(res.pendingTeam))
          setLibraryData(null)
        } else {
          setError('공유된 악보 보관함을 불러올 수 없습니다.')
        }
      } catch (err) {
        setError(err?.message || '공유된 악보 보관함을 찾을 수 없거나 만료되었습니다.')
      } finally {
        setLoading(false)
      }
    },
    [shareId]
  )

  useEffect(() => {
    if (!shareId) return
    setSavedCount(0)
    setPinInput('')
    setPreviewSong(null)
    loadShare('')
  }, [shareId, user?.id, loadShare])

  const songs = useMemo(
    () => (Array.isArray(libraryData?.songs) ? libraryData.songs : []),
    [libraryData]
  )

  const selectedSongs = useMemo(
    () => songs.filter((s) => selectedKeys.has(s.libraryKey || buildSongLibraryKey(s))),
    [songs, selectedKeys]
  )

  if (!shareId) return null

  const allSelected = songs.length > 0 && selectedKeys.size === songs.length

  const toggleAll = () => {
    if (allSelected) {
      setSelectedKeys(new Set())
    } else {
      setSelectedKeys(new Set(songs.map((s) => s.libraryKey || buildSongLibraryKey(s))))
    }
  }

  const toggleOne = (key) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const handleSaveToMyLibrary = () => {
    if (selectedSongs.length === 0) return
    const imported = onImportSongsToMyLibrary?.(selectedSongs, {
      sourceTitle: libraryData?.title || '공유받은 악보 보관함',
    })
    setSavedCount(imported || selectedSongs.length)
  }

  const handleCreateConti = () => {
    if (selectedSongs.length === 0) return
    const cloned = selectedSongs.map(cloneLibrarySongForConti)
    onCreateContiFromSharedSongs?.(cloned, libraryData?.title || '공유받은 악보 콘티')
    onClose?.()
  }

  const handleUnlockSubmit = (e) => {
    e.preventDefault()
    if (!pinInput.trim()) return
    loadShare(pinInput.trim())
  }

  return (
    <div
      id="shared-library-modal"
      className="modal-backdrop no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="shared-library-title"
    >
      <div className="modal-panel modal-xl shared-library-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <div className="modal-title-status-row">
              <h2 id="shared-library-title">
                <FolderHeart size={19} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                {libraryData ? libraryData.title : '공유받은 악보 보관함'}
              </h2>
            </div>
            <p className="modal-subtitle">
              {libraryData
                ? `${libraryData.ownerName}님이 공유한 ${songs.length}곡의 악보를 확인하고, 원하는 곡을 내 악보 보관함으로 바로 저장하세요.`
                : '워십북(Worship-Book) 악보 보관함 공유 링크를 불러오는 중입니다.'}
            </p>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        <div className="modal-body shared-library-body">
          {loading && (
            <div className="shared-library-state-box">
              <Loader2 size={24} className="spin-icon" />
              <strong>공유된 악보 보관함을 불러오는 중...</strong>
            </div>
          )}

          {!loading && error && (
            <div className="shared-library-state-box is-error">
              <Lock size={24} />
              <strong>{error}</strong>
              <button type="button" className="btn-secondary-sm" onClick={onClose}>
                내 앱으로 돌아가기
              </button>
            </div>
          )}

          {!loading && !error && lockedMeta && (
            <div className="shared-library-lock-box">
              <span className="shared-lock-icon">
                {lockedMeta.accessMode === 'team' ? <Users size={24} /> : <KeyRound size={24} />}
              </span>
              <h3>
                {lockedMeta.accessMode === 'team'
                  ? '승인된 찬양팀원 전용 악보 보관함입니다'
                  : '비밀번호(PIN)로 보호된 악보 보관함입니다'}
              </h3>
              <p>
                {lockedMeta.accessMode === 'team'
                  ? pendingTeam
                    ? '가입 승인 대기 중입니다. 인도자 승인 후 바로 열람할 수 있습니다.'
                    : `${lockedMeta.teamName || '지정된 찬양팀'} 멤버 계정으로 로그인하면 바로 열람할 수 있습니다.`
                  : '공유해 주신 분에게 받은 4~6자리 비밀번호(PIN)를 입력해 주세요.'}
              </p>

              {(lockedMeta.accessMode === 'pin' || lockedMeta.accessMode === 'hybrid') && (
                <form className="shared-pin-form" onSubmit={handleUnlockSubmit}>
                  <input
                    id="input-shared-library-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="PIN 입력"
                    autoFocus
                  />
                  <button id="btn-unlock-shared-library" type="submit" className="btn-primary-sm">
                    열기
                  </button>
                </form>
              )}

              {wrongPin && (
                <p className="shared-pin-error">비밀번호(PIN)가 일치하지 않습니다. 다시 확인해 주세요.</p>
              )}

              {(lockedMeta.accessMode === 'team' || lockedMeta.accessMode === 'hybrid') &&
                !user &&
                onOpenAuthModal && (
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => onOpenAuthModal()}
                  >
                    <Users size={14} />
                    <span>찬양팀 계정으로 로그인</span>
                  </button>
                )}
            </div>
          )}

          {!loading && !error && libraryData && (
            <>
              {savedCount > 0 && (
                <div className="library-added-toast" role="status">
                  <Check size={14} />
                  <span>
                    {savedCount}곡이 내 악보 보관함에 저장되었습니다! 이제 콘티를 짤 때 언제든 바로 꺼내 쓸 수 있어요.
                  </span>
                </div>
              )}

              <div className="shared-library-toolbar">
                <button
                  type="button"
                  className="shared-select-all-btn"
                  onClick={toggleAll}
                >
                  {allSelected ? <CheckSquare size={15} /> : <Square size={15} />}
                  <span>
                    {allSelected ? '전체 선택 해제' : '전체 선택'} ({selectedSongs.length}/{songs.length}곡)
                  </span>
                </button>

                <div className="shared-library-cta-group">
                  <button
                    id="btn-save-shared-library"
                    type="button"
                    className="btn-primary-sm"
                    disabled={selectedSongs.length === 0}
                    onClick={handleSaveToMyLibrary}
                  >
                    <Download size={14} />
                    <span>
                      {savedCount > 0
                        ? '내 악보 보관함 저장 완료 ✓'
                        : `선택한 ${selectedSongs.length}곡 내 악보 보관함에 저장`}
                    </span>
                  </button>

                  {onCreateContiFromSharedSongs && (
                    <button
                      id="btn-shared-library-to-conti"
                      type="button"
                      className="btn-secondary-sm"
                      disabled={selectedSongs.length === 0}
                      onClick={handleCreateConti}
                    >
                      <ListMusic size={14} />
                      <span>새 콘티로 바로 열기</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="shared-library-grid">
                {songs.map((song) => {
                  const key = song.libraryKey || buildSongLibraryKey(song)
                  const isChecked = selectedKeys.has(key)
                  const hasLyrics = Boolean(typeof song.lyricsText === 'string' && song.lyricsText.trim())
                  return (
                    <article
                      key={key}
                      className={`shared-library-card ${isChecked ? 'is-selected' : ''}`}
                    >
                      <button
                        type="button"
                        className="shared-card-check-btn"
                        onClick={() => toggleOne(key)}
                        aria-label={`${song.title} 선택`}
                      >
                        {isChecked ? <CheckSquare size={16} /> : <Square size={16} />}
                      </button>

                      <div className="shared-card-thumb" onClick={() => setPreviewSong(song)}>
                        {song.imageUrl ? (
                          <img src={song.imageUrl} alt={song.title} loading="lazy" />
                        ) : (
                          <div className="shared-card-thumb-empty">
                            <Music2 size={18} />
                          </div>
                        )}
                      </div>

                      <div className="shared-card-info" onClick={() => toggleOne(key)}>
                        <div className="shared-card-title-row">
                          <strong>{song.title}</strong>
                          <span className="library-key-badge">{song.key || 'G'}</span>
                        </div>
                        <div className="shared-card-meta">
                          <span>{song.artist || '찬양 악보'}</span>
                          <span>· {song.bpm || 76} BPM</span>
                          {hasLyrics && (
                            <span className="library-lyrics-chip">
                              <FileText size={10} /> 가사 ✓
                            </span>
                          )}
                          {song.youtubeUrl && (
                            <span className="library-yt-chip">
                              <CirclePlay size={10} /> 유튜브
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        className="btn-library-preview"
                        onClick={() => setPreviewSong(song)}
                        title="악보 크게 보기"
                      >
                        <Maximize2 size={12} />
                        <span>보기</span>
                      </button>
                    </article>
                  )
                })}
              </div>
            </>
          )}
        </div>

        {/* Optional Sheet Preview inside Shared Library Modal */}
        {previewSong && (
          <div
            className="library-preview-backdrop"
            onClick={() => setPreviewSong(null)}
            role="dialog"
            aria-modal="true"
          >
            <div className="library-preview-dialog" onClick={(e) => e.stopPropagation()}>
              <div className="library-preview-head">
                <div className="library-preview-title">
                  <h3>{previewSong.title}</h3>
                  <span className="library-key-badge">{previewSong.key || 'G'} Key</span>
                </div>
                <button
                  type="button"
                  className="icon-btn-subtle"
                  onClick={() => setPreviewSong(null)}
                  aria-label="미리보기 닫기"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="library-preview-stage">
                <div className="library-preview-a4-wrap" style={{ width: 'min(100%, 680px)' }}>
                  <div className="a4-paper-frame">
                    <SheetMusicRenderer
                      song={previewSong}
                      songIndex={0}
                      totalSongs={1}
                      contiTitle={libraryData?.title || '공유받은 악보 보관함'}
                      contiDate={previewSong.lastUsedDate || ''}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

import React, { useCallback, useEffect, useState } from 'react'
import { ExternalLink, Loader2, Play, Search, X } from 'lucide-react'
import { buildApiUrl } from '../utils/supabaseClient'
import { buildYoutubeSearchUrl, normalizeYoutubeUrl } from '../utils/youtube'

function buildInitialQuery(song) {
  if (!song) return ''
  const title = String(song.title || '').trim()
  const key = song.key ? `${song.key}키` : ''
  const rawArtist = String(song.artist || '')
    .replace(/찬양팀 악보|웹 악보 이미지|팀 보관함 악보|내 보관함 악보|워십북 체험용 악보|직접 업로드 악보/g, '')
    .trim()
  return [title, key, rawArtist].filter(Boolean).join(' ')
}

export default function YoutubeSearchPickerModal({ isOpen, song, onSelectVideo, onClose }) {
  const [query, setQuery] = useState('')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const runSearch = useCallback(async (searchText) => {
    const q = String(searchText || '').trim()
    if (!q) return
    setLoading(true)
    setError('')
    try {
      const res = await fetch(buildApiUrl(`/api/youtube-search?q=${encodeURIComponent(q)}`))
      const ct = (res.headers.get('content-type') || '').toLowerCase()
      if (!ct.includes('application/json')) {
        throw new Error('유튜브 검색 서버에 연결할 수 없습니다. 아래 버튼으로 유튜브에서 직접 열어주세요.')
      }
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || '유튜브 검색 중 오류가 발생했습니다.')
      }
      setItems(Array.isArray(data?.items) ? data.items : [])
      if (data?.error && (!data?.items || data.items.length === 0)) {
        setError(data.error)
      }
    } catch (err) {
      setItems([])
      setError(err?.message || '유튜브 검색 결과를 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isOpen || !song) return undefined
    const initQ = buildInitialQuery(song)
    setQuery(initQ)
    setItems([])
    setError('')
    if (initQ) runSearch(initQ)
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, song?.id, runSearch, onClose])

  if (!isOpen || !song) return null

  const fallbackSearchUrl = buildYoutubeSearchUrl(song.title, song.key, song.artist)

  const handleSubmit = (e) => {
    e.preventDefault()
    runSearch(query)
  }

  const handlePick = (item) => {
    if (!item?.videoId) return
    onSelectVideo?.(normalizeYoutubeUrl(item.videoId), item)
  }

  return (
    <div
      className="modal-backdrop yt-picker-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-label="유튜브 레퍼런스 검색 및 선택"
      onClick={onClose}
    >
      <div className="modal-panel yt-picker-modal" onClick={(e) => e.stopPropagation()}>
        <div className="yt-picker-header">
          <div>
            <strong>유튜브 레퍼런스 선택</strong>
            <span>원하는 영상을 누르면 이 곡의 레퍼런스 링크로 바로 연결됩니다</span>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={18} />
          </button>
        </div>

        <form className="yt-picker-search-form" onSubmit={handleSubmit}>
          <div className="yt-picker-search-box">
            <Search size={15} />
            <input
              id="input-yt-picker-query"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="곡명 · 키 · 예배팀으로 검색 (예: 십자가 그 사랑 마커스)"
              autoFocus
            />
          </div>
          <button type="submit" className="btn-primary-sm" disabled={loading}>
            {loading ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
            <span>검색</span>
          </button>
        </form>

        <div className="yt-picker-body">
          {loading && items.length === 0 ? (
            <div className="yt-picker-state">
              <Loader2 size={20} className="spin" />
              <span>유튜브에서 &quot;{query}&quot; 영상을 찾고 있습니다...</span>
            </div>
          ) : error && items.length === 0 ? (
            <div className="yt-picker-state is-error">
              <p>{error}</p>
              <a href={fallbackSearchUrl} target="_blank" rel="noreferrer" className="btn-secondary-sm">
                <ExternalLink size={13} />
                <span>유튜브에서 직접 열기</span>
              </a>
            </div>
          ) : items.length === 0 ? (
            <div className="yt-picker-state">
              <span>검색 결과가 없습니다. 다른 검색어(예: 곡명만)로 다시 시도해 보세요.</span>
            </div>
          ) : (
            <div className="yt-picker-list">
              {items.map((item) => (
                <div key={item.videoId} className="yt-picker-card">
                  <button
                    type="button"
                    className="yt-picker-card-main"
                    onClick={() => handlePick(item)}
                    title="이 영상을 레퍼런스로 바로 연결"
                  >
                    <div className="yt-picker-thumb-wrap">
                      <img src={item.thumbnail} alt="" loading="lazy" />
                      {item.duration && <span className="yt-picker-duration">{item.duration}</span>}
                    </div>
                    <div className="yt-picker-meta">
                      <strong>{item.title}</strong>
                      <span>
                        {[item.channel, item.views ? `조회수 ${item.views}` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                  </button>
                  <div className="yt-picker-card-actions">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="yt-picker-preview-btn"
                      title="새 탭에서 영상 미리보기"
                    >
                      <ExternalLink size={13} />
                    </a>
                    <button
                      type="button"
                      className="yt-picker-select-btn"
                      onClick={() => handlePick(item)}
                    >
                      <Play size={12} />
                      <span>선택</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="yt-picker-footer">
          <a href={fallbackSearchUrl} target="_blank" rel="noreferrer" className="yt-ref-search-link">
            <ExternalLink size={12} />
            <span>유튜브 앱 · 새 탭에서 직접 찾아보기</span>
          </a>
          <button type="button" className="btn-secondary-sm" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>
  )
}

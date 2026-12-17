import React, { useEffect, useState } from 'react'
import { ExternalLink, Link2, Play, Search, Trash2, X, CirclePlay } from 'lucide-react'
import {
  buildYoutubeEmbedUrl,
  buildYoutubeSearchUrl,
  buildYoutubeWatchUrl,
  extractYoutubeVideoId,
  normalizeYoutubeUrl,
} from '../utils/youtube'

export default function YoutubeReferenceBar({
  song,
  canEdit = false,
  onSaveYoutubeUrl,
  onClose,
}) {
  const [draftUrl, setDraftUrl] = useState(song?.youtubeUrl || '')
  const [error, setError] = useState('')
  const [showEditor, setShowEditor] = useState(!song?.youtubeUrl)

  useEffect(() => {
    setDraftUrl(song?.youtubeUrl || '')
    setShowEditor(!song?.youtubeUrl)
    setError('')
  }, [song?.id, song?.youtubeUrl])

  if (!song) return null

  const videoId = extractYoutubeVideoId(song.youtubeUrl || '')
  const embedUrl = buildYoutubeEmbedUrl(videoId)
  const watchUrl = buildYoutubeWatchUrl(videoId)
  const searchUrl = buildYoutubeSearchUrl(song.title, song.key, song.artist)

  const handleSave = (e) => {
    e.preventDefault()
    const trimmed = draftUrl.trim()
    if (!trimmed) {
      onSaveYoutubeUrl?.('')
      setError('')
      return
    }
    const parsedId = extractYoutubeVideoId(trimmed)
    if (!parsedId) {
      setError('올바른 유튜브 주소(youtube.com 또는 youtu.be)를 붙여넣어 주세요.')
      return
    }
    setError('')
    onSaveYoutubeUrl?.(normalizeYoutubeUrl(parsedId))
    setShowEditor(false)
  }

  const handleClear = () => {
    setDraftUrl('')
    setError('')
    onSaveYoutubeUrl?.('')
    setShowEditor(true)
  }

  return (
    <div id="youtube-reference-bar" className="yt-ref-panel no-print" role="region" aria-label="유튜브 레퍼런스 재생">
      <div className="yt-ref-header">
        <div className="yt-ref-title">
          <span className="yt-ref-badge">
            <CirclePlay size={14} />
            <span>레퍼런스 음원</span>
          </span>
          <strong>{song.title}</strong>
          {song.key && <em className="yt-ref-key">{song.key} Key</em>}
        </div>
        <div className="yt-ref-actions">
          {watchUrl && (
            <a
              href={watchUrl}
              target="_blank"
              rel="noreferrer"
              className="yt-ref-link-btn"
              title="유튜브 앱 또는 새 탭에서 열기"
            >
              <ExternalLink size={12} />
              <span>유튜브로 열기</span>
            </a>
          )}
          {canEdit && videoId && (
            <button
              type="button"
              className="yt-ref-link-btn"
              onClick={() => setShowEditor((v) => !v)}
            >
              <Link2 size={12} />
              <span>{showEditor ? '입력 닫기' : '링크 변경'}</span>
            </button>
          )}
          <button
            type="button"
            className="yt-ref-close-btn"
            onClick={onClose}
            aria-label="유튜브 레퍼런스 닫기"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Embedded Compact Player (Plays right inside app while viewing sheet music!) */}
      {embedUrl && (
        <div className="yt-ref-player-wrap">
          <iframe
            className="yt-ref-iframe"
            src={embedUrl}
            title={`${song.title} 유튜브 레퍼런스`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
      )}

      {/* Creator URL Attach / Search Form */}
      {canEdit && (showEditor || !embedUrl) && (
        <form className="yt-ref-form" onSubmit={handleSave}>
          <div className="yt-ref-input-row">
            <input
              id="input-youtube-ref-url"
              type="text"
              value={draftUrl}
              onChange={(e) => {
                setDraftUrl(e.target.value)
                if (error) setError('')
              }}
              placeholder="유튜브 링크 붙여넣기 (예: https://youtu.be/...)"
            />
            <button id="btn-save-youtube-ref" type="submit" className="btn-primary-sm">
              <Play size={12} />
              <span>연결</span>
            </button>
            {videoId && (
              <button
                type="button"
                className="btn-secondary-sm yt-ref-del-btn"
                onClick={handleClear}
                title="유튜브 링크 삭제"
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>
          <div className="yt-ref-form-foot">
            <a href={searchUrl} target="_blank" rel="noreferrer" className="yt-ref-search-link">
              <Search size={12} />
              <span>유튜브에서 "{song.title} {song.key ? `${song.key}키` : ''}" 바로 찾기</span>
            </a>
            {error && <span className="yt-ref-error">{error}</span>}
          </div>
        </form>
      )}
    </div>
  )
}

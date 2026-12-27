import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  CirclePlay,
  ExternalLink,
  Headphones,
  Link2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Search,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import {
  buildYoutubeEmbedUrl,
  buildYoutubeSearchUrl,
  buildYoutubeWatchUrl,
  extractYoutubeVideoId,
  formatMediaTime,
  normalizeYoutubeUrl,
} from '../utils/youtube'
import YoutubeSearchPickerModal from './YoutubeSearchPickerModal'

const YT_MODE_STORAGE_KEY = 'wooridle_yt_ref_mode_v1'
const PLAYBACK_RATES = [0.75, 1, 1.25]

function loadSavedMode() {
  try {
    const saved = window.localStorage.getItem(YT_MODE_STORAGE_KEY)
    return saved === 'audio' ? 'audio' : 'video'
  } catch {
    return 'video'
  }
}

export default function YoutubeReferenceBar({
  song,
  canEdit = false,
  initialMode = null,
  persistMode = true,
  onSaveYoutubeUrl,
  onClose,
}) {
  const [draftUrl, setDraftUrl] = useState(song?.youtubeUrl || '')
  const [error, setError] = useState('')
  const [showEditor, setShowEditor] = useState(!song?.youtubeUrl)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [playMode, setPlayMode] = useState(() =>
    initialMode === 'audio' || initialMode === 'video' ? initialMode : loadSavedMode()
  ) // 'video' | 'audio'

  // Live YouTube IFrame postMessage player state (for seamless Audio-Only bar)
  const iframeRef = useRef(null)
  const playAttemptTimerRef = useRef(null)
  const [playerReady, setPlayerReady] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isBuffering, setIsBuffering] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [iosTapHint, setIosTapHint] = useState(false)

  const videoId = extractYoutubeVideoId(song?.youtubeUrl || '')
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const embedUrl = buildYoutubeEmbedUrl(videoId, { enableJsApi: true, origin })
  const watchUrl = buildYoutubeWatchUrl(videoId)
  const searchUrl = buildYoutubeSearchUrl(song?.title, song?.key, song?.artist)

  // Sync URL form and reset playback readouts when song or videoId changes
  useEffect(() => {
    setDraftUrl(song?.youtubeUrl || '')
    setShowEditor(!song?.youtubeUrl)
    setError('')
    setPlayerReady(false)
    setIsPlaying(false)
    setIsBuffering(false)
    setCurrentTime(0)
    setDuration(0)
    setPlaybackRate(1)
    setIosTapHint(false)
    if (playAttemptTimerRef.current) {
      window.clearTimeout(playAttemptTimerRef.current)
      playAttemptTimerRef.current = null
    }
  }, [song?.id, song?.youtubeUrl])

  const changePlayMode = useCallback(
    (nextMode) => {
      setPlayMode(nextMode)
      setIosTapHint(false)
      if (!persistMode) return
      try {
        window.localStorage.setItem(YT_MODE_STORAGE_KEY, nextMode)
      } catch {
        // ignore storage quota issues
      }
    },
    [persistMode]
  )

  const postYtCommand = useCallback((func, args = []) => {
    const win = iframeRef.current?.contentWindow
    if (!win) return false
    try {
      win.postMessage(
        JSON.stringify({
          event: 'command',
          func,
          args,
        }),
        '*'
      )
      return true
    } catch {
      return false
    }
  }, [])

  const registerYtListener = useCallback(() => {
    const win = iframeRef.current?.contentWindow
    if (!win) return
    try {
      win.postMessage(
        JSON.stringify({
          event: 'listening',
          id: 1,
          channel: 'widget',
        }),
        '*'
      )
    } catch {
      // ignore cross-origin handshake errors
    }
  }, [])

  // Subscribe to YouTube iframe infoDelivery / onReady / onStateChange messages
  useEffect(() => {
    if (!videoId) return undefined

    const handleMessage = (event) => {
      if (!event?.data) return
      const originStr = String(event.origin || '')
      if (
        originStr &&
        !originStr.includes('youtube-nocookie.com') &&
        !originStr.includes('youtube.com')
      ) {
        return
      }
      let payload = event.data
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload)
        } catch {
          return
        }
      }
      if (!payload || typeof payload !== 'object') return

      if (payload.event === 'onReady') {
        setPlayerReady(true)
        return
      }

      if (payload.event === 'onStateChange' && typeof payload.info === 'number') {
        const st = payload.info
        setPlayerReady(true)
        setIsPlaying(st === 1)
        setIsBuffering(st === 3)
        if (st === 1 || st === 3) {
          setIosTapHint(false)
          if (playAttemptTimerRef.current) {
            window.clearTimeout(playAttemptTimerRef.current)
            playAttemptTimerRef.current = null
          }
        }
        return
      }

      if (payload.event === 'infoDelivery' && payload.info && typeof payload.info === 'object') {
        const info = payload.info
        setPlayerReady(true)
        if (typeof info.playerState === 'number') {
          const st = info.playerState
          setIsPlaying(st === 1)
          setIsBuffering(st === 3)
          if (st === 1 || st === 3) {
            setIosTapHint(false)
            if (playAttemptTimerRef.current) {
              window.clearTimeout(playAttemptTimerRef.current)
              playAttemptTimerRef.current = null
            }
          }
        }
        if (typeof info.currentTime === 'number' && Number.isFinite(info.currentTime)) {
          setCurrentTime(info.currentTime)
        }
        if (typeof info.duration === 'number' && Number.isFinite(info.duration) && info.duration > 0) {
          setDuration(info.duration)
        }
        if (typeof info.muted === 'boolean') {
          setIsMuted(info.muted)
        }
        if (typeof info.playbackRate === 'number' && Number.isFinite(info.playbackRate)) {
          setPlaybackRate(info.playbackRate)
        }
      }
    }

    window.addEventListener('message', handleMessage)
    return () => {
      window.removeEventListener('message', handleMessage)
    }
  }, [videoId])

  // Handshake polling until YouTube iframe acknowledges listening
  useEffect(() => {
    if (!videoId || playerReady) return undefined
    let attempts = 0
    const timer = window.setInterval(() => {
      attempts += 1
      registerYtListener()
      if (attempts >= 12) {
        window.clearInterval(timer)
      }
    }, 450)
    return () => window.clearInterval(timer)
  }, [videoId, playerReady, registerYtListener])

  // Cleanup any pending iOS first-tap helper timer
  useEffect(() => {
    return () => {
      if (playAttemptTimerRef.current) {
        window.clearTimeout(playAttemptTimerRef.current)
      }
    }
  }, [])

  if (!song) return null

  const handleTogglePlay = () => {
    registerYtListener()
    if (isPlaying) {
      postYtCommand('pauseVideo')
      setIsPlaying(false)
      setIosTapHint(false)
      if (playAttemptTimerRef.current) {
        window.clearTimeout(playAttemptTimerRef.current)
        playAttemptTimerRef.current = null
      }
      return
    }
    postYtCommand('playVideo')
    setIsBuffering(true)
    // On iOS Safari, first playback before any direct tap inside the iframe can be blocked by WebKit
    if (playAttemptTimerRef.current) {
      window.clearTimeout(playAttemptTimerRef.current)
    }
    playAttemptTimerRef.current = window.setTimeout(() => {
      setIsBuffering(false)
      setIsPlaying((playingNow) => {
        if (!playingNow) {
          setIosTapHint(true)
        }
        return playingNow
      })
    }, 1800)
  }

  const handleSeekBy = (deltaSec) => {
    const next = Math.max(0, Math.min(duration > 0 ? duration : currentTime + Math.max(0, deltaSec), currentTime + deltaSec))
    setCurrentTime(next)
    postYtCommand('seekTo', [next, true])
  }

  const handleSeekTo = (e) => {
    const next = Number(e.target.value)
    if (!Number.isFinite(next)) return
    setCurrentTime(next)
    postYtCommand('seekTo', [next, true])
  }

  const handleCycleSpeed = () => {
    const idx = PLAYBACK_RATES.indexOf(playbackRate)
    const nextRate = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length]
    setPlaybackRate(nextRate)
    postYtCommand('setPlaybackRate', [nextRate])
  }

  const handleToggleMute = () => {
    const next = !isMuted
    setIsMuted(next)
    postYtCommand(next ? 'mute' : 'unMute')
  }

  const handleSave = (e) => {
    e.preventDefault()
    const trimmed = draftUrl.trim()
    if (!trimmed) {
      setError('')
      setPickerOpen(true)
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

  const handleSelectPickedVideo = (pickedUrl) => {
    setDraftUrl(pickedUrl)
    setError('')
    setPickerOpen(false)
    onSaveYoutubeUrl?.(pickedUrl)
    setShowEditor(false)
  }

  const handleClear = () => {
    setDraftUrl('')
    setError('')
    onSaveYoutubeUrl?.('')
    setShowEditor(true)
  }

  return (
    <div
      id="youtube-reference-bar"
      className={`yt-ref-panel no-print ${playMode === 'audio' && embedUrl ? 'mode-audio' : 'mode-video'}`}
      role="region"
      aria-label="유튜브 레퍼런스 재생"
    >
      <div className="yt-ref-header">
        <div className="yt-ref-title">
          <span className="yt-ref-badge">
            {playMode === 'audio' && embedUrl ? <Headphones size={13} /> : <CirclePlay size={14} />}
            <span>{playMode === 'audio' && embedUrl ? '노래만 듣기' : '영상 보기'}</span>
          </span>
          <strong>{song.title}</strong>
          {song.key && <em className="yt-ref-key">{song.key} Key</em>}
        </div>
        <div className="yt-ref-actions">
          {embedUrl && (
            <div className="yt-mode-switch" role="group" aria-label="재생 방식 선택">
              <button
                id="btn-yt-mode-audio"
                type="button"
                className={`yt-mode-btn ${playMode === 'audio' ? 'active' : ''}`}
                onClick={() => changePlayMode('audio')}
                title="영상 화면을 숨기고 노래만 듣기"
              >
                <Headphones size={12} />
                <span>노래만 듣기</span>
              </button>
              <button
                id="btn-yt-mode-video"
                type="button"
                className={`yt-mode-btn ${playMode === 'video' ? 'active' : ''}`}
                onClick={() => changePlayMode('video')}
                title="유튜브 영상 화면과 함께 보기"
              >
                <Video size={12} />
                <span>영상 보기</span>
              </button>
            </div>
          )}
          {watchUrl && (
            <a
              href={watchUrl}
              target="_blank"
              rel="noreferrer"
              className="yt-ref-link-btn"
              title="유튜브 앱 또는 새 탭에서 열기"
            >
              <ExternalLink size={12} />
              <span>유튜브 열기</span>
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

      {/* Audio-Only Compact Mini-Player Bar (Zero vertical clutter above sheet music!) */}
      {embedUrl && playMode === 'audio' && (
        <div id="yt-audio-mini-bar" className="yt-audio-bar">
          <div className="yt-audio-controls">
            <button
              id="btn-yt-audio-play"
              type="button"
              className={`yt-audio-play-btn ${isPlaying ? 'playing' : ''}`}
              onClick={handleTogglePlay}
              aria-label={isPlaying ? '일시정지' : '소리만 재생'}
              title={isPlaying ? '일시정지' : '소리만 재생'}
            >
              {isPlaying ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <button
              id="btn-yt-audio-back10"
              type="button"
              className="yt-audio-step-btn"
              onClick={() => handleSeekBy(-10)}
              title="10초 뒤로"
              aria-label="10초 뒤로"
            >
              <RotateCcw size={13} />
              <span>10</span>
            </button>
            <button
              id="btn-yt-audio-fwd10"
              type="button"
              className="yt-audio-step-btn"
              onClick={() => handleSeekBy(10)}
              title="10초 앞으로"
              aria-label="10초 앞으로"
            >
              <RotateCw size={13} />
              <span>10</span>
            </button>
          </div>

          <div className="yt-audio-progress-wrap">
            <div className="yt-audio-status-row">
              <span className={`yt-audio-status-label ${isPlaying ? 'playing' : ''}`}>
                {isPlaying && (
                  <span className="yt-eq-bars" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                )}
                {isPlaying
                  ? '소리만 재생 중'
                  : isBuffering
                    ? '음원 연결 중...'
                    : '재생 버튼을 눌러 소리만 들으세요'}
              </span>
              <span className="yt-audio-time">
                {formatMediaTime(currentTime)}
                {duration > 0 ? ` / ${formatMediaTime(duration)}` : ''}
              </span>
            </div>
            <input
              id="range-yt-audio-seek"
              type="range"
              className="yt-audio-slider"
              min={0}
              max={duration > 0 ? Math.floor(duration) : 100}
              value={duration > 0 ? Math.min(Math.floor(currentTime), Math.floor(duration)) : 0}
              disabled={duration <= 0}
              onChange={handleSeekTo}
              aria-label="재생 위치 이동"
            />
          </div>

          <div className="yt-audio-extras">
            <button
              id="btn-yt-audio-speed"
              type="button"
              className="yt-audio-pill-btn"
              onClick={handleCycleSpeed}
              title="재생 속도 변경 (0.75배 / 1배 / 1.25배)"
            >
              {playbackRate}x
            </button>
            <button
              id="btn-yt-audio-mute"
              type="button"
              className={`yt-audio-icon-btn ${isMuted ? 'muted' : ''}`}
              onClick={handleToggleMute}
              aria-label={isMuted ? '음소거 해제' : '음소거'}
              title={isMuted ? '음소거 해제' : '음소거'}
            >
              {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
          </div>
        </div>
      )}

      {/* Friendly iPad/Mobile First-Tap Helper if WebKit blocks programmatic first play */}
      {embedUrl && playMode === 'audio' && iosTapHint && !isPlaying && (
        <div className="yt-audio-ios-hint" role="status">
          <span>아이패드·모바일 첫 재생 시 영상에서 ▶를 한 번 누른 뒤 [소리만]으로 전환하면 끊김 없이 들립니다.</span>
          <button
            type="button"
            className="yt-audio-hint-btn"
            onClick={() => changePlayMode('video')}
          >
            <Video size={12} />
            <span>영상에서 ▶ 누르기</span>
          </button>
        </div>
      )}

      {/* Always-Mounted YouTube IFrame (Seamless switch between Video & Audio-Only without reload!) */}
      {embedUrl && (
        <div className={`yt-ref-player-wrap ${playMode === 'audio' ? 'is-audio-hidden' : ''}`}>
          <iframe
            ref={iframeRef}
            className="yt-ref-iframe"
            src={embedUrl}
            title={`${song.title} 유튜브 레퍼런스`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            onLoad={registerYtListener}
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
            <button
              type="button"
              className="yt-ref-search-link yt-ref-search-btn"
              onClick={() => setPickerOpen(true)}
            >
              <Search size={12} />
              <span>
                유튜브에서 &quot;{song.title} {song.key ? `${song.key}키` : ''}&quot; 바로 찾아 선택하기
              </span>
            </button>
            <a href={searchUrl} target="_blank" rel="noreferrer" className="yt-ref-ext-fallback">
              <ExternalLink size={11} />
              <span>새 탭으로 열기</span>
            </a>
            {error && <span className="yt-ref-error">{error}</span>}
          </div>
        </form>
      )}

      <YoutubeSearchPickerModal
        isOpen={pickerOpen}
        song={song}
        onSelectVideo={handleSelectPickedVideo}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  )
}

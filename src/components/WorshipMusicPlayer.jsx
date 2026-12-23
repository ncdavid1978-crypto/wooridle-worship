import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Headphones,
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Smartphone,
  Video,
  X,
} from 'lucide-react'
import {
  buildYoutubeEmbedUrl,
  buildYoutubeThumbnailUrl,
  extractYoutubeVideoId,
  formatMediaTime,
} from '../utils/youtube'

export default function WorshipMusicPlayer({
  queue = [],
  currentIndex = -1,
  queueLabel = '실시간 찬양',
  shuffle = false,
  repeat = 'all', // 'all' | 'one' | 'off'
  onChangeIndex,
  onToggleShuffle,
  onCycleRepeat,
  onClose,
}) {
  const track = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null
  const videoId = extractYoutubeVideoId(track?.youtubeUrl || track?.videoId || '')
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const embedUrl = useMemo(() => {
    if (!videoId) return ''
    return `${buildYoutubeEmbedUrl(videoId, { enableJsApi: true, origin })}&autoplay=1`
  }, [videoId, origin])
  const thumbUrl = track?.thumbnailUrl || (videoId ? buildYoutubeThumbnailUrl(videoId) : '/icon-192.png')

  const iframeRef = useRef(null)
  const wakeLockRef = useRef(null)
  const userPausedRef = useRef(false)
  const lastTrackIdRef = useRef('')

  const [isPlaying, setIsPlaying] = useState(false)
  const [isBuffering, setIsBuffering] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [showVideo, setShowVideo] = useState(false)
  const [showQueue, setShowQueue] = useState(false)
  const [keepAwake, setKeepAwake] = useState(false)
  const [mobileHintOpen, setMobileHintOpen] = useState(false)

  const postYt = useCallback((func, args = []) => {
    const win = iframeRef.current?.contentWindow
    if (!win) return false
    try {
      win.postMessage(JSON.stringify({ event: 'command', func, args }), '*')
      return true
    } catch {
      return false
    }
  }, [])

  const registerListener = useCallback(() => {
    const win = iframeRef.current?.contentWindow
    if (!win) return
    try {
      win.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*')
    } catch {
      // ignore cross-origin handshake errors
    }
  }, [])

  const pickNextIndex = useCallback(
    (manual = false) => {
      if (!queue.length) return -1
      if (!manual && repeat === 'one') return currentIndex
      if (shuffle && queue.length > 1) {
        let next = currentIndex
        while (next === currentIndex) {
          next = Math.floor(Math.random() * queue.length)
        }
        return next
      }
      if (currentIndex + 1 < queue.length) return currentIndex + 1
      return repeat === 'all' || manual ? 0 : -1
    },
    [queue.length, currentIndex, shuffle, repeat]
  )

  const pickPrevIndex = useCallback(() => {
    if (!queue.length) return -1
    if (currentTime > 4) {
      postYt('seekTo', [0, true])
      setCurrentTime(0)
      return currentIndex
    }
    if (shuffle && queue.length > 1) {
      let prev = currentIndex
      while (prev === currentIndex) {
        prev = Math.floor(Math.random() * queue.length)
      }
      return prev
    }
    return currentIndex > 0 ? currentIndex - 1 : queue.length - 1
  }, [queue.length, currentIndex, currentTime, shuffle, postYt])

  const handleNext = useCallback(
    (manual = true) => {
      const next = pickNextIndex(manual)
      if (next >= 0) {
        if (next === currentIndex) {
          postYt('seekTo', [0, true])
          postYt('playVideo')
          setCurrentTime(0)
        } else {
          onChangeIndex?.(next)
        }
      } else {
        setIsPlaying(false)
      }
    },
    [pickNextIndex, currentIndex, onChangeIndex, postYt]
  )

  const handlePrev = useCallback(() => {
    const prev = pickPrevIndex()
    if (prev >= 0 && prev !== currentIndex) {
      onChangeIndex?.(prev)
    }
  }, [pickPrevIndex, currentIndex, onChangeIndex])

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      userPausedRef.current = true
      postYt('pauseVideo')
      setIsPlaying(false)
    } else {
      userPausedRef.current = false
      postYt('playVideo')
      setIsPlaying(true)
    }
  }, [isPlaying, postYt])

  const handleSeek = useCallback(
    (seconds) => {
      const target = Math.max(0, Math.min(duration || 0, Number(seconds) || 0))
      postYt('seekTo', [target, true])
      setCurrentTime(target)
    },
    [duration, postYt]
  )

  // Reset UI readouts whenever track changes
  useEffect(() => {
    if (!track) return
    const key = track.id || videoId
    if (lastTrackIdRef.current !== key) {
      lastTrackIdRef.current = key
      userPausedRef.current = false
      setIsPlaying(false)
      setIsBuffering(true)
      setCurrentTime(0)
      setDuration(0)
    }
  }, [track, videoId])

  // Subscribe to YouTube iframe events (state, time, duration, end -> auto-next)
  useEffect(() => {
    if (!videoId) return undefined
    const onMessage = (event) => {
      const originStr = String(event?.origin || '')
      if (
        originStr &&
        !originStr.includes('youtube-nocookie.com') &&
        !originStr.includes('youtube.com')
      ) {
        return
      }
      let payload = event?.data
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload)
        } catch {
          return
        }
      }
      if (!payload || typeof payload !== 'object') return

      if (payload.event === 'onReady') {
        registerListener()
        if (!userPausedRef.current) {
          postYt('playVideo')
        }
        return
      }

      if (payload.event === 'infoDelivery' && payload.info) {
        const info = payload.info
        if (typeof info.currentTime === 'number' && Number.isFinite(info.currentTime)) {
          setCurrentTime(info.currentTime)
        }
        if (typeof info.duration === 'number' && Number.isFinite(info.duration) && info.duration > 0) {
          setDuration(info.duration)
        }
        if (typeof info.playerState === 'number') {
          if (info.playerState === 1) {
            setIsPlaying(true)
            setIsBuffering(false)
          } else if (info.playerState === 2) {
            setIsPlaying(false)
            setIsBuffering(false)
          } else if (info.playerState === 3) {
            setIsBuffering(true)
          } else if (info.playerState === 0) {
            setIsPlaying(false)
            setIsBuffering(false)
            handleNext(false)
          }
        }
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [videoId, registerListener, postYt, handleNext])

  // Lock-screen & notification controls via Media Session API
  useEffect(() => {
    if (!track || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return undefined
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: track.title || '워십북 찬양',
        artist: track.teamName || track.artist || '워십북',
        album: queueLabel || '워십북 실시간 찬양',
        artwork: [
          { src: thumbUrl, sizes: '320x180', type: 'image/jpeg' },
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      })
      navigator.mediaSession.setActionHandler('play', () => {
        userPausedRef.current = false
        postYt('playVideo')
        setIsPlaying(true)
      })
      navigator.mediaSession.setActionHandler('pause', () => {
        userPausedRef.current = true
        postYt('pauseVideo')
        setIsPlaying(false)
      })
      navigator.mediaSession.setActionHandler('previoustrack', () => handlePrev())
      navigator.mediaSession.setActionHandler('nexttrack', () => handleNext(true))
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details?.seekTime === 'number') handleSeek(details.seekTime)
      })
    } catch {
      // ignore unsupported mediaSession actions
    }
    return undefined
  }, [track, queueLabel, thumbUrl, postYt, handlePrev, handleNext, handleSeek])

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    try {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused'
      if (duration > 0 && typeof navigator.mediaSession.setPositionState === 'function') {
        navigator.mediaSession.setPositionState({
          duration,
          playbackRate: 1,
          position: Math.min(duration, Math.max(0, currentTime)),
        })
      }
    } catch {
      // ignore invalid position state
    }
  }, [isPlaying, duration, currentTime])

  // Screen Wake Lock (keeps screen on for uninterrupted mobile worship listening)
  useEffect(() => {
    let active = true
    const releaseLock = async () => {
      try {
        if (wakeLockRef.current) {
          await wakeLockRef.current.release()
          wakeLockRef.current = null
        }
      } catch {
        wakeLockRef.current = null
      }
    }

    const acquireLock = async () => {
      if (!keepAwake || !track) return releaseLock()
      if (typeof navigator === 'undefined' || !navigator.wakeLock?.request) return
      try {
        const sentinel = await navigator.wakeLock.request('screen')
        if (!active) {
          await sentinel.release()
          return
        }
        wakeLockRef.current = sentinel
      } catch {
        // ignore denied wake lock
      }
    }

    acquireLock()

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (keepAwake) acquireLock()
        // Auto-resume playback if browser paused when returning from background
        if (!userPausedRef.current && videoId) {
          window.setTimeout(() => postYt('playVideo'), 150)
        }
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      active = false
      document.removeEventListener('visibilitychange', onVisibility)
      releaseLock()
    }
  }, [keepAwake, track, videoId, postYt])

  if (!track || !videoId) return null

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0

  return (
    <div
      id="worship-music-player"
      className={`wmp-dock no-print ${showVideo ? 'is-video-open' : ''}`}
      role="region"
      aria-label="워십북 찬양 플레이어"
    >
      {/* Hidden or expanded inline YouTube iframe (stays mounted so audio continues smoothly) */}
      <div className={showVideo ? 'wmp-video-panel' : 'wmp-audio-engine'} aria-hidden={!showVideo}>
        <iframe
          key={videoId}
          ref={iframeRef}
          src={embedUrl}
          title={track.title || '찬양 재생'}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          onLoad={() => {
            registerListener()
            window.setTimeout(() => {
              if (!userPausedRef.current) postYt('playVideo')
            }, 350)
          }}
        />
        {showVideo && (
          <div className="wmp-video-header">
            <span>
              {queueLabel} · {currentIndex + 1}/{queue.length}
            </span>
            <button type="button" className="wmp-icon-btn" onClick={() => setShowVideo(false)} aria-label="영상 접기">
              <ChevronDown size={16} />
            </button>
          </div>
        )}
      </div>

      {/* Expandable Queue Drawer */}
      {showQueue && (
        <div className="wmp-queue-panel">
          <div className="wmp-queue-header">
            <strong>
              {queueLabel} ({queue.length}곡)
            </strong>
            <button type="button" className="wmp-icon-btn" onClick={() => setShowQueue(false)} aria-label="재생목록 닫기">
              <ChevronDown size={16} />
            </button>
          </div>
          <ul className="wmp-queue-list">
            {queue.map((item, idx) => {
              const active = idx === currentIndex
              return (
                <li key={`${item.id || item.videoId}-${idx}`}>
                  <button
                    type="button"
                    className={`wmp-queue-item ${active ? 'is-active' : ''}`}
                    onClick={() => onChangeIndex?.(idx)}
                  >
                    <span className="wmp-queue-num">{active ? '♪' : idx + 1}</span>
                    <span className="wmp-queue-copy">
                      <strong>{item.title}</strong>
                      <em>{item.teamName || item.artist || ''}</em>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {/* Optional honest mobile background tip */}
      {mobileHintOpen && (
        <div className="wmp-mobile-hint" role="status">
          <span>
            모바일 브라우저는 화면이 잠기면 YouTube 재생을 일시정지할 수 있습니다.
            <strong> 화면 유지</strong>를 켜면 꺼지지 않고 연속 재생되며, 잠금화면 컨트롤(Media Session)도 지원됩니다.
          </span>
          <button type="button" onClick={() => setMobileHintOpen(false)} aria-label="안내 닫기">
            <X size={13} />
          </button>
        </div>
      )}

      {/* Seek Progress Bar */}
      <div className="wmp-progress-wrap">
        <input
          type="range"
          min={0}
          max={Math.max(1, duration)}
          step={1}
          value={Math.min(Math.max(0, currentTime), Math.max(1, duration))}
          onChange={(e) => handleSeek(e.target.value)}
          aria-label="재생 위치 조절"
          style={{
            background: `linear-gradient(to right, #14b8a6 ${progressPct}%, rgba(148,163,184,0.3) ${progressPct}%)`,
          }}
        />
      </div>

      {/* Main Compact Music Player Bar */}
      <div className="wmp-bar">
        <div className="wmp-track-info" onClick={() => setShowVideo((v) => !v)}>
          <img src={thumbUrl} alt="" className="wmp-thumb" />
          <div className="wmp-meta">
            <strong>{track.title}</strong>
            <span>
              {track.teamName || track.artist || '워십북'} · {formatMediaTime(currentTime)} / {formatMediaTime(duration)}
              {isBuffering ? ' · 로딩 중' : ''}
            </span>
          </div>
        </div>

        <div className="wmp-controls">
          <button
            type="button"
            className={`wmp-icon-btn ${shuffle ? 'is-on' : ''}`}
            onClick={onToggleShuffle}
            title="랜덤 재생"
            aria-label="랜덤 재생"
            aria-pressed={shuffle}
          >
            <Shuffle size={15} />
          </button>
          <button type="button" className="wmp-icon-btn" onClick={handlePrev} title="이전 곡" aria-label="이전 곡">
            <SkipBack size={16} />
          </button>
          <button
            type="button"
            className="wmp-play-btn"
            onClick={handleTogglePlay}
            title={isPlaying ? '일시정지' : '재생'}
            aria-label={isPlaying ? '일시정지' : '재생'}
          >
            {isPlaying ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <button
            type="button"
            className="wmp-icon-btn"
            onClick={() => handleNext(true)}
            title="다음 곡"
            aria-label="다음 곡"
          >
            <SkipForward size={16} />
          </button>
          <button
            type="button"
            className={`wmp-icon-btn ${repeat !== 'off' ? 'is-on' : ''}`}
            onClick={onCycleRepeat}
            title={repeat === 'one' ? '한 곡 반복' : repeat === 'all' ? '전체 반복' : '반복 끔'}
            aria-label="반복 모드 전환"
          >
            {repeat === 'one' ? <Repeat1 size={15} /> : <Repeat size={15} />}
          </button>
        </div>

        <div className="wmp-right">
          <button
            type="button"
            className={`wmp-chip-btn ${keepAwake ? 'is-on' : ''}`}
            onClick={() => {
              const next = !keepAwake
              setKeepAwake(next)
              if (next) setMobileHintOpen(true)
            }}
            title="모바일 화면 꺼짐 방지 (연속 듣기)"
          >
            <Smartphone size={13} />
            <span>화면 유지</span>
          </button>
          <button
            type="button"
            className={`wmp-chip-btn ${showVideo ? 'is-on' : ''}`}
            onClick={() => setShowVideo((v) => !v)}
            title={showVideo ? '노래만 듣기로 접기' : '영상 함께 보기'}
          >
            {showVideo ? <Headphones size={13} /> : <Video size={13} />}
            <span>{showVideo ? '노래만' : '영상'}</span>
          </button>
          <button
            type="button"
            className={`wmp-icon-btn ${showQueue ? 'is-on' : ''}`}
            onClick={() => setShowQueue((v) => !v)}
            title="재생목록 보기"
            aria-label="재생목록 보기"
          >
            {showQueue ? <ChevronDown size={16} /> : <ListMusic size={16} />}
          </button>
          <button
            type="button"
            className="wmp-icon-btn"
            onClick={() => setShowVideo((v) => !v)}
            title={showVideo ? '접기' : '펼치기'}
            aria-label={showVideo ? '접기' : '펼치기'}
          >
            {showVideo ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </button>
          <button type="button" className="wmp-icon-btn" onClick={onClose} title="플레이어 닫기" aria-label="플레이어 닫기">
            <X size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}

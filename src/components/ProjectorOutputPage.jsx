import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Maximize2, Minimize2 } from 'lucide-react'
import { createProjectorReceiver } from '../utils/projectorBus'

export default function ProjectorOutputPage({ roomKey = 'default' }) {
  const [state, setState] = useState(null)
  const [showHint, setShowHint] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const hideTimerRef = useRef(null)

  useEffect(() => {
    document.title = '워십북 송출 화면 (프로젝터)'
    const dispose = createProjectorReceiver(roomKey, (incoming) => {
      setState(incoming)
    })
    return () => dispose()
  }, [roomKey])

  const pingMouseActivity = useCallback(() => {
    setShowHint(true)
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current)
    hideTimerRef.current = window.setTimeout(() => {
      setShowHint(false)
    }, 3200)
  }, [])

  useEffect(() => {
    pingMouseActivity()
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFs)
    return () => {
      document.removeEventListener('fullscreenchange', onFs)
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current)
    }
  }, [pingMouseActivity])

  const toggleFullscreen = useCallback((e) => {
    e?.stopPropagation?.()
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {})
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {})
    }
  }, [])

  const handleGoBack = useCallback((e) => {
    e?.stopPropagation?.()
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {})
    }
    if (window.opener && !window.opener.closed) {
      try {
        window.opener.focus?.()
      } catch {
        // ignore cross-context focus error
      }
      window.close()
    }
    // Fallback for phone/iPad tabs or standalone PWA where window.close() is ignored
    window.setTimeout(() => {
      if (window.history.length > 1) {
        window.history.back()
      } else {
        window.location.href = '/'
      }
    }, 120)
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault()
        toggleFullscreen()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleFullscreen])

  const theme = state?.theme || 'black'
  const blackout = Boolean(state?.blackout)
  const showTitleCard = Boolean(state?.showTitleCard)
  const fontScale = Number(state?.fontScale) || 1
  const slideText = state?.slideText || ''
  const songTitle = state?.songTitle || ''
  const contiTitle = state?.contiTitle || ''
  const isStandby = !blackout && !showTitleCard && !slideText && !songTitle

  return (
    <div
      id="projector-output-root"
      className={`projector-stage theme-${blackout ? 'black' : theme} ${!showHint && !isStandby ? 'cursor-hidden' : ''}`}
      onDoubleClick={toggleFullscreen}
      onMouseMove={pingMouseActivity}
      onClick={pingMouseActivity}
      onTouchStart={pingMouseActivity}
    >
      {/* Top-left back button so mobile/iPad users can always return to the main app */}
      <button
        id="btn-projector-back"
        type="button"
        className={`projector-back-pill ${showHint || isStandby ? 'visible' : ''}`}
        onClick={handleGoBack}
        aria-label="이전 화면으로 돌아가기"
      >
        <ArrowLeft size={16} />
        <span>돌아가기</span>
      </button>

      {!blackout && (
        <>
          {showTitleCard || (!slideText && songTitle) ? (
            <div className="projector-title-wrap" style={{ '--proj-scale': fontScale }}>
              {contiTitle && <span className="projector-conti-eyebrow">{contiTitle}</span>}
              <h1 className="projector-song-title">{songTitle}</h1>
            </div>
          ) : slideText ? (
            <div className="projector-lyrics-wrap" style={{ '--proj-scale': fontScale }}>
              <div className="projector-lyrics-text">{slideText}</div>
            </div>
          ) : (
            <div className="projector-standby">
              <strong>워십북 송출 대기 중</strong>
              <span>방송실 조작 화면에서 슬라이드를 선택하면 여기에 즉시 표시됩니다.</span>
              <em>PC 프로젝터(보조 모니터)로 옮긴 뒤 더블클릭(또는 F키)하세요.</em>
              <button type="button" className="projector-standby-back-btn" onClick={handleGoBack}>
                <ArrowLeft size={15} />
                <span>앱으로 돌아가기</span>
              </button>
            </div>
          )}
        </>
      )}

      {/* Auto-hiding corner helper (wakes on mouse move or mobile tap) */}
      <div className={`projector-corner-hint ${showHint || isStandby ? 'visible' : ''}`}>
        <span className="projector-hint-text">
          {isFullscreen
            ? 'ESC 또는 더블클릭: 전체화면 종료'
            : '더블클릭(또는 F키): 전체화면 송출 · 화면 탭: 버튼 표시'}
        </span>
        <button type="button" className="projector-hint-back" onClick={handleGoBack}>
          <ArrowLeft size={13} />
          <span>돌아가기</span>
        </button>
        <button type="button" onClick={toggleFullscreen}>
          {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          <span>{isFullscreen ? '창 모드' : '전체화면'}</span>
        </button>
      </div>
    </div>
  )
}


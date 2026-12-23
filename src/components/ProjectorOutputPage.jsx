import React, { useCallback, useEffect, useRef, useState } from 'react'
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
    }, 2600)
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

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {})
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {})
    }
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

  return (
    <div
      id="projector-output-root"
      className={`projector-stage theme-${blackout ? 'black' : theme} ${!showHint ? 'cursor-hidden' : ''}`}
      onDoubleClick={toggleFullscreen}
      onMouseMove={pingMouseActivity}
    >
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
              <em>이 창을 프로젝터(보조 모니터)로 옮긴 뒤 더블클릭(또는 F키)하세요.</em>
            </div>
          )}
        </>
      )}

      {/* Auto-hiding corner helper (vanishes completely after 2.6s of mouse idle) */}
      <div className={`projector-corner-hint ${showHint ? 'visible' : ''}`}>
        <span>
          {isFullscreen
            ? 'ESC 또는 더블클릭: 전체화면 종료'
            : '프로젝터 모니터로 옮긴 뒤 더블클릭(또는 F키): 전체화면 송출'}
        </span>
        <button type="button" onClick={toggleFullscreen}>
          {isFullscreen ? '창 모드' : '전체화면'}
        </button>
      </div>
    </div>
  )
}

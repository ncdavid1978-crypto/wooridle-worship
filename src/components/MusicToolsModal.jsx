import React, { useEffect } from 'react'
import { Guitar, Piano, X } from 'lucide-react'
import GuitarChordChartPanel from './GuitarChordChartPanel'
import GuitarTunerBar from './GuitarTunerBar'
import PianoKeyboardPanel from './PianoKeyboardPanel'
import TunerIcon from './TunerIcon'

export default function MusicToolsModal({ isOpen, initialTab = 'tuner', onChangeTab, onClose }) {
  const activeTab = initialTab || 'tuner'

  useEffect(() => {
    if (!isOpen) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className="home-tuner-backdrop music-tools-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-label="연주 도구 (기타 튜너 · 피아노 건반 · 기타 코드표)"
      onClick={onClose}
    >
      <div
        className={`home-tuner-modal music-tools-modal is-tab-${activeTab}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="music-tools-header">
          <div className="music-tools-tabs" role="tablist" aria-label="연주 도구 선택">
            <button
              id="tab-tool-tuner"
              type="button"
              role="tab"
              aria-selected={activeTab === 'tuner'}
              className={`music-tools-tab ${activeTab === 'tuner' ? 'is-active' : ''}`}
              onClick={() => onChangeTab?.('tuner')}
            >
              <TunerIcon size={15} />
              <span>기타 튜너</span>
            </button>
            <button
              id="tab-tool-piano"
              type="button"
              role="tab"
              aria-selected={activeTab === 'piano'}
              className={`music-tools-tab ${activeTab === 'piano' ? 'is-active' : ''}`}
              onClick={() => onChangeTab?.('piano')}
            >
              <Piano size={15} />
              <span>피아노 건반</span>
            </button>
            <button
              id="tab-tool-guitar"
              type="button"
              role="tab"
              aria-selected={activeTab === 'guitar'}
              className={`music-tools-tab ${activeTab === 'guitar' ? 'is-active' : ''}`}
              onClick={() => onChangeTab?.('guitar')}
            >
              <Guitar size={15} />
              <span>기타 코드표</span>
            </button>
          </div>
          <button
            type="button"
            className="music-tools-close"
            onClick={onClose}
            aria-label="닫기"
          >
            <X size={18} />
          </button>
        </div>

        <div className="music-tools-body">
          {activeTab === 'tuner' && <GuitarTunerBar isOpen={isOpen} onClose={onClose} />}
          {activeTab === 'piano' && <PianoKeyboardPanel />}
          {activeTab === 'guitar' && <GuitarChordChartPanel />}
        </div>
      </div>
    </div>
  )
}

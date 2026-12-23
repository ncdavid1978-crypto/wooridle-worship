import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Activity, Guitar, Volume2, VolumeX, Waves, X } from 'lucide-react'
import { getGuitarCapoSuggestions } from '../utils/guitarCapo'
import { normalizePadKey, PAD_KEYS, worshipAudioEngine } from '../utils/worshipAudioEngine'

export default function StageToolsBar({ song, isOpen, onClose }) {
  const initialBpm = Math.max(40, Math.min(200, Number(song?.bpm) || 76))
  const [bpm, setBpm] = useState(initialBpm)
  const [metroOn, setMetroOn] = useState(false)
  const [metroSound, setMetroSound] = useState(false) // default silent visual flash for live worship
  const [beatTick, setBeatTick] = useState(0) // 1..4
  const tapTimesRef = useRef([])

  const [padOn, setPadOn] = useState(false)
  const [padKey, setPadKey] = useState(() => normalizePadKey(song?.key || 'G'))
  const [padFollowSong, setPadFollowSong] = useState(true)
  const [padVol, setPadVol] = useState(0.22)

  // Sync BPM & Pad Key when active song changes
  useEffect(() => {
    const nextBpm = Math.max(40, Math.min(200, Number(song?.bpm) || 76))
    setBpm(nextBpm)
    if (padFollowSong && song?.key) {
      const nextKey = normalizePadKey(song.key)
      setPadKey(nextKey)
      if (padOn) worshipAudioEngine.startPad(nextKey, padVol)
    }
  }, [song?.id, song?.bpm, song?.key, padFollowSong, padOn, padVol])

  // Visual + optional audible metronome interval
  useEffect(() => {
    if (!metroOn) {
      setBeatTick(0)
      return undefined
    }
    let count = 0
    const step = () => {
      count = (count % 4) + 1
      setBeatTick(count)
      if (metroSound) worshipAudioEngine.playMetronomeClick(count === 1)
    }
    step()
    const ms = Math.round(60000 / Math.max(40, Math.min(200, bpm)))
    const timer = window.setInterval(step, ms)
    return () => window.clearInterval(timer)
  }, [metroOn, metroSound, bpm])

  // Stop ambient pad cleanly on unmount
  useEffect(() => {
    return () => {
      worshipAudioEngine.stopPad(true)
    }
  }, [])

  const handleTogglePad = useCallback(() => {
    if (padOn) {
      worshipAudioEngine.stopPad()
      setPadOn(false)
    } else {
      const ok = worshipAudioEngine.startPad(padKey, padVol)
      if (ok) setPadOn(true)
    }
  }, [padOn, padKey, padVol])

  const handleSelectPadKey = (k) => {
    setPadKey(k)
    setPadFollowSong(false)
    if (padOn) worshipAudioEngine.startPad(k, padVol)
  }

  const handleTapTempo = () => {
    const now = Date.now()
    const arr = tapTimesRef.current.filter((t) => now - t < 2500)
    arr.push(now)
    tapTimesRef.current = arr.slice(-6)
    if (arr.length >= 2) {
      const diffs = []
      for (let i = 1; i < arr.length; i += 1) diffs.push(arr[i] - arr[i - 1])
      const avg = diffs.reduce((a, b) => a + b, 0) / diffs.length
      const nextBpm = Math.max(40, Math.min(200, Math.round(60000 / avg)))
      setBpm(nextBpm)
    }
  }

  const capoOptions = useMemo(() => getGuitarCapoSuggestions(song?.key || ''), [song?.key])

  return (
    <>
      {/* Subtle Top-Edge Visual Metronome Pulse (works even when toolbar is collapsed!) */}
      {metroOn && (
        <div
          className={`visual-metro-strip no-print ${beatTick === 1 ? 'is-accent' : 'is-beat'}`}
          aria-hidden="true"
        >
          {[1, 2, 3, 4].map((n) => (
            <span key={n} className={`metro-dot ${beatTick === n ? (n === 1 ? 'accent' : 'on') : ''}`} />
          ))}
          <em>{bpm} BPM</em>
        </div>
      )}

      {isOpen && (
        <div className="stage-tools-bar no-print" role="region" aria-label="무대 도구: 메트로놈 · 워십 패드 · 기타 카포">
          {/* 1. Visual Metronome & Tap Tempo */}
          <div className="stage-tool-group">
            <span className="stage-tool-title">
              <Activity size={13} /> 메트로놈
            </span>
            <button
              id="btn-stage-metro-toggle"
              type="button"
              className={`stage-tool-btn ${metroOn ? 'is-on' : ''}`}
              onClick={() => setMetroOn((v) => !v)}
            >
              {metroOn ? '정지' : '시작'}
            </button>
            <button
              type="button"
              className="stage-tool-btn"
              onClick={() => setBpm((b) => Math.max(40, b - 2))}
              aria-label="BPM 낮추기"
            >
              -
            </button>
            <strong className="stage-bpm-val">{bpm}</strong>
            <button
              type="button"
              className="stage-tool-btn"
              onClick={() => setBpm((b) => Math.min(200, b + 2))}
              aria-label="BPM 높이기"
            >
              +
            </button>
            <button
              id="btn-stage-tap-tempo"
              type="button"
              className="stage-tool-btn"
              onClick={handleTapTempo}
              title="박자에 맞춰 여러 번 탭하면 BPM이 자동 계산됩니다"
            >
              TAP
            </button>
            <button
              type="button"
              className={`stage-tool-btn ${metroSound ? 'is-on' : ''}`}
              onClick={() => setMetroSound((v) => !v)}
              title={metroSound ? '클릭 소리 끄기 (무음 시각 모드)' : '클릭 소리 켜기'}
            >
              {metroSound ? <Volume2 size={13} /> : <VolumeX size={13} />}
              <span>{metroSound ? '소리' : '무음'}</span>
            </button>
          </div>

          {/* 2. 12-Key Ambient Worship Pad */}
          <div className="stage-tool-group">
            <span className="stage-tool-title">
              <Waves size={13} /> 워십 패드
            </span>
            <button
              id="btn-stage-pad-toggle"
              type="button"
              className={`stage-tool-btn ${padOn ? 'is-on' : ''}`}
              onClick={handleTogglePad}
            >
              {padOn ? `${padKey} 패드 ON` : '패드 재생'}
            </button>
            <select
              className="stage-pad-select"
              value={padKey}
              onChange={(e) => handleSelectPadKey(e.target.value)}
              aria-label="워십 패드 키 선택"
            >
              {PAD_KEYS.map((k) => (
                <option key={k} value={k}>
                  {k} Key
                </option>
              ))}
            </select>
            <input
              type="range"
              min={0.04}
              max={0.5}
              step={0.02}
              value={padVol}
              onChange={(e) => {
                const v = Number(e.target.value)
                setPadVol(v)
                worshipAudioEngine.setPadVolume(v)
              }}
              className="stage-pad-vol"
              aria-label="워십 패드 볼륨"
            />
          </div>

          {/* 3. Guitar Capo Auto Calculator */}
          {capoOptions.length > 0 && (
            <div className="stage-tool-group">
              <span className="stage-tool-title">
                <Guitar size={13} /> 기타 카포 ({song?.key})
              </span>
              <div className="stage-capo-chips">
                {capoOptions.map((opt) => (
                  <span key={opt.label} className="stage-capo-chip">
                    {opt.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          {onClose && (
            <button type="button" className="icon-btn-subtle stage-tools-close" onClick={onClose} aria-label="무대 도구 닫기">
              <X size={15} />
            </button>
          )}
        </div>
      )}
    </>
  )
}

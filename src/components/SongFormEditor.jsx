import React from 'react'
import { Delete, ListMusic, RotateCcw, Sparkles, X } from 'lucide-react'
import { classifySongFormToken, formatSongFormTokens, parseSongFormTokens } from '../utils/songForm'

const SECTION_BUTTONS = [
  { label: 'Intro', desc: '전주', tone: 'slate' },
  { label: 'V1', desc: '1절', tone: 'neutral' },
  { label: 'V2', desc: '2절', tone: 'neutral' },
  { label: 'V3', desc: '3절', tone: 'neutral' },
  { label: 'Pre', desc: '프리코러스', tone: 'stone' },
  { label: 'C', desc: '후렴(Chorus)', tone: 'amber' },
  { label: 'B', desc: '브릿지(Bridge)', tone: 'teal' },
  { label: 'Inter', desc: '간주', tone: 'slate' },
  { label: 'Tag', desc: '엔딩 반복', tone: 'teal' },
  { label: 'Outro', desc: '후주', tone: 'slate' },
]

const MODIFIER_BUTTONS = [
  { label: '×2', type: 'repeat', desc: '직전 구간 2번 반복' },
  { label: '×3', type: 'repeat', desc: '직전 구간 3번 반복' },
  { label: '전조 ↑', type: 'chip', desc: '키 올림(전조)' },
  { label: '약하게', type: 'chip', desc: '다이내믹 약하게(p)' },
  { label: '강하게', type: 'chip', desc: '다이내믹 강하게(f)' },
]

const SONG_FORM_PRESETS = [
  {
    name: '기본 찬양',
    value: 'Intro → V1 → C → V2 → C → B → C×2 → Outro',
  },
  {
    name: '느린 경배',
    value: 'Intro → V1 → V2 → C → V2 → C×2 → Tag → Outro',
  },
  {
    name: '빠른 찬양',
    value: 'Intro → V1 → C → Inter → V2 → C → B → C×2 → Outro',
  },
  {
    name: '찬송가',
    value: 'Intro → 1절 → 2절 → 3절 → 4절 → 후렴×2',
  },
]

export default function SongFormEditor({ arrangement = '', onChange, onClose }) {
  const tokens = parseSongFormTokens(arrangement)

  const appendToken = (label) => {
    onChange(formatSongFormTokens([...tokens, label]))
  }

  const applyRepeat = (repeatMark) => {
    if (tokens.length === 0) {
      onChange(`C${repeatMark}`)
      return
    }
    const next = [...tokens]
    const lastIdx = next.length - 1
    // Replace existing ×N suffix on the last token, or append it
    next[lastIdx] = next[lastIdx].replace(/×\d+$/, '') + repeatMark
    onChange(formatSongFormTokens(next))
  }

  const removeAt = (idx) => {
    const next = tokens.filter((_, i) => i !== idx)
    onChange(formatSongFormTokens(next))
  }

  const popLast = () => {
    if (tokens.length === 0) return
    onChange(formatSongFormTokens(tokens.slice(0, -1)))
  }

  return (
    <div className="songform-panel no-print" role="region" aria-label="곡 송폼 편집기">
      <div className="songform-top-row">
        <div className="songform-title-wrap">
          <ListMusic size={14} />
          <strong>송폼 구성</strong>
          <span className="songform-hint">구간 버튼을 탭해서 빠르게 순서 조합 · 칩을 탭하면 삭제</span>
        </div>
        <div className="songform-top-actions">
          <div className="songform-presets" role="group" aria-label="자주 쓰는 송폼 프리셋">
            <span className="songform-preset-label">
              <Sparkles size={11} /> 프리셋
            </span>
            {SONG_FORM_PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                className={`songform-preset-btn ${arrangement === p.value ? 'active' : ''}`}
                onClick={() => onChange(p.value)}
                title={p.value}
              >
                {p.name}
              </button>
            ))}
          </div>
          {onClose && (
            <button
              type="button"
              className="songform-close-btn"
              onClick={onClose}
              aria-label="송폼 편집기 닫기"
              title="닫기"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Live Visual Song Form Sequence */}
      <div className="songform-sequence-bar">
        {tokens.length === 0 ? (
          <span className="songform-empty-msg">
            아래 구간 버튼(Intro, V1, C, B...)을 순서대로 눌러 송폼을 만들어 보세요.
          </span>
        ) : (
          <div className="songform-chip-flow">
            {tokens.map((tok, idx) => (
              <React.Fragment key={`${tok}-${idx}`}>
                {idx > 0 && (
                  <span className="songform-arrow" aria-hidden="true">
                    →
                  </span>
                )}
                <button
                  type="button"
                  className={`songform-seq-chip tone-${classifySongFormToken(tok)}`}
                  onClick={() => removeAt(idx)}
                  title="클릭하여 이 구간 제거"
                >
                  <span>{tok}</span>
                  <X size={10} className="chip-x" />
                </button>
              </React.Fragment>
            ))}
          </div>
        )}

        {tokens.length > 0 && (
          <div className="songform-seq-tools">
            <button
              type="button"
              id="btn-songform-backspace"
              className="songform-mini-btn"
              onClick={popLast}
              title="마지막 구간 지우기"
            >
              <Delete size={13} />
              <span>하나 지우기</span>
            </button>
            <button
              type="button"
              id="btn-songform-clear"
              className="songform-mini-btn danger"
              onClick={() => onChange('')}
              title="송폼 전체 비우기"
            >
              <RotateCcw size={12} />
              <span>비우기</span>
            </button>
          </div>
        )}
      </div>

      {/* 1-Tap Section & Modifier Buttons */}
      <div className="songform-palette-row">
        <div className="songform-section-btns" role="group" aria-label="곡 구간 추가">
          {SECTION_BUTTONS.map((sec) => (
            <button
              key={sec.label}
              type="button"
              className={`sf-add-btn tone-${sec.tone}`}
              onClick={() => appendToken(sec.label)}
              title={`${sec.label} (${sec.desc}) 추가`}
            >
              {sec.label}
            </button>
          ))}
        </div>

        <span className="songform-palette-divider" aria-hidden="true" />

        <div className="songform-mod-btns" role="group" aria-label="반복 및 전조 표시">
          {MODIFIER_BUTTONS.map((mod) => (
            <button
              key={mod.label}
              type="button"
              className={`sf-mod-btn ${mod.type === 'repeat' ? 'is-repeat' : ''}`}
              onClick={() => (mod.type === 'repeat' ? applyRepeat(mod.label) : appendToken(mod.label))}
              title={mod.desc}
            >
              {mod.label}
            </button>
          ))}
        </div>
      </div>

      {/* Direct Free-Text Input for Custom Notes */}
      <div className="songform-custom-row">
        <label className="songform-custom-label">
          <span>직접 입력</span>
          <input
            id="input-songform-custom"
            type="text"
            value={arrangement || ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder="예: Intro → V1 → C → V2 → C → B → 전조 ↑ → C×2 → Outro"
          />
        </label>
      </div>
    </div>
  )
}

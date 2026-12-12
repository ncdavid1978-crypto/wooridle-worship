import React, { useState } from 'react'
import {
  Eraser,
  Eye,
  EyeOff,
  Hand,
  Highlighter,
  Layers,
  PenTool,
  Redo2,
  ShieldCheck,
  Stamp,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react'

const PEN_COLORS = [
  { id: 'crimson', value: '#DC2626', label: '빨강 (강조)' },
  { id: 'ink', value: '#1C1917', label: '먹색' },
  { id: 'cobalt', value: '#2563EB', label: '파랑' },
  { id: 'teal', value: '#0F766E', label: '청록' },
  { id: 'amber', value: '#D97706', label: '주황' },
  { id: 'forest', value: '#15803D', label: '초록' },
]

const HIGHLIGHTER_COLORS = [
  { id: 'yellow', value: '#FDE047', label: '노랑 형광' },
  { id: 'mint', value: '#6EE7B7', label: '민트 형광' },
  { id: 'coral', value: '#FDA4AF', label: '코랄 형광' },
  { id: 'sky', value: '#7DD3FC', label: '하늘 형광' },
]

const PEN_WIDTHS = [
  { label: '가늘게', value: 0.0022 },
  { label: '보통', value: 0.0036 },
  { label: '굵게', value: 0.0062 },
]

export const WORSHIP_STAMPS = [
  { label: 'Intro', tone: 'slate' },
  { label: 'Verse', tone: 'slate' },
  { label: 'Pre', tone: 'slate' },
  { label: 'Chorus', tone: 'accent' },
  { label: 'Bridge', tone: 'accent' },
  { label: 'Outro', tone: 'slate' },
  { label: '×2 반복', tone: 'teal' },
  { label: '전조 ↑', tone: 'accent' },
  { label: '약하게 (p)', tone: 'slate' },
  { label: '강하게 (f)', tone: 'crimson' },
  { label: '드럼 인', tone: 'teal' },
  { label: '건반만', tone: 'teal' },
]

export default function PencilToolbar({
  tool,
  setTool,
  penColor,
  setPenColor,
  penWidth,
  setPenWidth,
  highlighterColor,
  setHighlighterColor,
  activeStamp,
  setActiveStamp,
  activeLayer,
  setActiveLayer,
  showShared,
  setShowShared,
  showPersonal,
  setShowPersonal,
  palmRejection,
  setPalmRejection,
  lastPointerType,
  pencilShieldRef,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClearLayer,
}) {
  const [showLayerMenu, setShowLayerMenu] = useState(false)

  const tools = [
    { id: 'view', label: '보기', icon: Hand },
    { id: 'pen', label: '펜슬', icon: PenTool },
    { id: 'highlighter', label: '형광펜', icon: Highlighter },
    { id: 'stamp', label: '스탬프', icon: Stamp },
    { id: 'text', label: '메모', icon: Type },
    { id: 'eraser', label: '지우개', icon: Eraser },
  ]

  // Prevent accidental palm touches resting on the bottom dock while writing with Apple Pencil
  const shouldBlockDockPalmEvent = (e) => {
    if (!palmRejection || tool === 'view') return false
    if (e.pointerType && e.pointerType !== 'touch') return false
    const shield = pencilShieldRef?.current
    const recentlyUsedPencil = Boolean(
      shield && (shield.active || Date.now() - (shield.lastUpAt || 0) < 480)
    )
    const isLargePalmContact =
      (typeof e.width === 'number' && e.width > 24) ||
      (typeof e.height === 'number' && e.height > 24)
    return recentlyUsedPencil || isLargePalmContact
  }

  const handleDockPointerDownCapture = (e) => {
    if (shouldBlockDockPalmEvent(e)) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  const handleDockClickCapture = (e) => {
    if (!palmRejection || tool === 'view') return
    const shield = pencilShieldRef?.current
    if (shield && (shield.active || Date.now() - (shield.lastUpAt || 0) < 420)) {
      // Allow Apple Pencil taps on toolbar buttons, block stray palm clicks right after a stroke
      if (e.pointerType === 'touch' || (e.nativeEvent && e.nativeEvent.pointerType === 'touch')) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
  }

  const handleTogglePalmRejection = () => {
    setPalmRejection((prev) => {
      const next = !prev
      if (next && tool === 'view') {
        setTool('pen')
      }
      return next
    })
  }

  return (
    <div
      className="pencil-dock-wrapper no-print"
      role="toolbar"
      aria-label="애플 펜슬 필기 도구"
      onPointerDownCapture={handleDockPointerDownCapture}
      onClickCapture={handleDockClickCapture}
    >
      {/* Contextual Sub-Palette for active tool */}
      {(tool === 'pen' || tool === 'text') && (
        <div className="pencil-subbar">
          <div className="swatch-group" aria-label="펜 색상">
            {PEN_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`color-swatch ${penColor === c.value ? 'active' : ''}`}
                style={{ '--swatch': c.value }}
                title={c.label}
                aria-label={c.label}
                onClick={() => setPenColor(c.value)}
              />
            ))}
          </div>
          {tool === 'pen' && (
            <>
              <span className="subbar-divider" />
              <div className="width-group" aria-label="펜 굵기">
                {PEN_WIDTHS.map((w) => (
                  <button
                    key={w.label}
                    type="button"
                    className={`width-btn ${penWidth === w.value ? 'active' : ''}`}
                    onClick={() => setPenWidth(w.value)}
                  >
                    <span
                      className="width-dot"
                      style={{ width: `${Math.round(w.value * 2100)}px`, height: `${Math.round(w.value * 2100)}px` }}
                    />
                    <span>{w.label}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          {palmRejection && (
            <span className="subbar-palm-badge">손바닥·텍스트 선택 차단됨</span>
          )}
        </div>
      )}

      {tool === 'highlighter' && (
        <div className="pencil-subbar">
          <span className="subbar-label">형광펜 색상</span>
          <div className="swatch-group">
            {HIGHLIGHTER_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`color-swatch highlighter-swatch ${highlighterColor === c.value ? 'active' : ''}`}
                style={{ '--swatch': c.value }}
                title={c.label}
                aria-label={c.label}
                onClick={() => setHighlighterColor(c.value)}
              />
            ))}
          </div>
          <span className="subbar-hint">
            {palmRejection ? '손바닥·텍스트 선택 차단됨' : '악보 음표가 가려지지 않는 투명 잉크'}
          </span>
        </div>
      )}

      {tool === 'stamp' && (
        <div className="pencil-subbar stamp-subbar">
          {WORSHIP_STAMPS.map((st) => (
            <button
              key={st.label}
              type="button"
              className={`stamp-chip tone-${st.tone} ${activeStamp.label === st.label ? 'active' : ''}`}
              onClick={() => setActiveStamp(st)}
            >
              {st.label}
            </button>
          ))}
        </div>
      )}

      {showLayerMenu && (
        <div className="pencil-subbar layer-subbar">
          <div className="layer-switch-group">
            <span className="subbar-label">필기 저장 레이어:</span>
            <button
              type="button"
              className={`layer-pill ${activeLayer === 'shared' ? 'active' : ''}`}
              onClick={() => setActiveLayer('shared')}
            >
              인도자 공유 표시
            </button>
            <button
              type="button"
              className={`layer-pill ${activeLayer === 'personal' ? 'active' : ''}`}
              onClick={() => setActiveLayer('personal')}
            >
              내 개인 필기
            </button>
          </div>
          <span className="subbar-divider" />
          <div className="layer-vis-group">
            <button
              type="button"
              className={`vis-toggle ${showShared ? 'on' : ''}`}
              onClick={() => setShowShared((v) => !v)}
            >
              {showShared ? <Eye size={14} /> : <EyeOff size={14} />}
              <span>공유 표시</span>
            </button>
            <button
              type="button"
              className={`vis-toggle ${showPersonal ? 'on' : ''}`}
              onClick={() => setShowPersonal((v) => !v)}
            >
              {showPersonal ? <Eye size={14} /> : <EyeOff size={14} />}
              <span>개인 필기</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Floating Dock */}
      <div className="pencil-dock">
        <div className="dock-tools">
          {tools.map((t) => {
            const Icon = t.icon
            return (
              <button
                key={t.id}
                id={`tool-${t.id}`}
                type="button"
                className={`dock-btn ${tool === t.id ? 'active' : ''}`}
                onClick={() => setTool(t.id)}
                title={t.label}
              >
                <Icon size={18} />
                <span>{t.label}</span>
              </button>
            )
          })}
        </div>

        <span className="dock-divider" />

        {/* Palm Rejection / Apple Pencil Only Mode */}
        <button
          id="toggle-palm-rejection"
          type="button"
          className={`dock-pill ${palmRejection ? 'active-teal' : ''}`}
          onClick={handleTogglePalmRejection}
          title="켜면 애플 펜슬만 필기되고 손바닥 터치와 텍스트 선택이 모두 차단됩니다"
        >
          <ShieldCheck size={16} />
          <span>{palmRejection ? '펜슬 전용 ON' : '펜슬 전용'}</span>
          {lastPointerType === 'pen' && <em className="pencil-detected-dot" title="Apple Pencil 감지됨" />}
        </button>

        {/* Layer Switcher Button */}
        <button
          id="toggle-layer-menu"
          type="button"
          className={`dock-pill ${showLayerMenu ? 'active-amber' : ''}`}
          onClick={() => setShowLayerMenu((v) => !v)}
          title="공유 표시 레이어와 개인 필기 레이어를 전환합니다"
        >
          <Layers size={16} />
          <span>{activeLayer === 'shared' ? '공유 표시' : '개인 필기'}</span>
        </button>

        <span className="dock-divider" />

        {/* History & Clear */}
        <div className="dock-actions">
          <button
            type="button"
            className="dock-icon-btn"
            onClick={onUndo}
            disabled={!canUndo}
            title="실행 취소 (Ctrl+Z)"
            aria-label="실행 취소"
          >
            <Undo2 size={17} />
          </button>
          <button
            type="button"
            className="dock-icon-btn"
            onClick={onRedo}
            disabled={!canRedo}
            title="다시 실행 (Ctrl+Shift+Z)"
            aria-label="다시 실행"
          >
            <Redo2 size={17} />
          </button>
          <button
            type="button"
            className="dock-icon-btn danger"
            onClick={onClearLayer}
            title="현재 레이어 필기 모두 지우기"
            aria-label="현재 페이지 필기 지우기"
          >
            <Trash2 size={17} />
          </button>
        </div>
      </div>
    </div>
  )
}

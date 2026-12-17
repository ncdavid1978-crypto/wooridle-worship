import React, { useState } from 'react'
import {
  Eraser,
  Eye,
  EyeOff,
  Hand,
  Highlighter,
  Layers,
  Lock,
  PenTool,
  Redo2,
  ShieldCheck,
  Stamp,
  Trash2,
  Type,
  Undo2,
  Users,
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
  canWriteShared = true,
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

  const selectLayer = (nextLayer) => {
    if (nextLayer === 'shared' && !canWriteShared) return
    setActiveLayer?.(nextLayer)
    if (nextLayer === 'shared' && !showShared) setShowShared?.(true)
    if (nextLayer === 'personal' && !showPersonal) setShowPersonal?.(true)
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
          <span className={`subbar-scope-badge ${activeLayer === 'shared' ? 'is-shared' : 'is-personal'}`}>
            {activeLayer === 'shared' ? '👥 팀 전체 공유 노트로 기록' : '🔒 나만 보는 노트로 기록'}
          </span>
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
          <span className={`subbar-scope-badge ${activeLayer === 'shared' ? 'is-shared' : 'is-personal'}`}>
            {activeLayer === 'shared' ? '👥 팀 전체 공유' : '🔒 나만 보기'}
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
          <div className="layer-vis-group">
            <span className="subbar-label">악보에 표시할 노트:</span>
            <button
              type="button"
              className={`vis-toggle ${showShared ? 'on' : ''}`}
              onClick={() => setShowShared((v) => !v)}
            >
              {showShared ? <Eye size={14} /> : <EyeOff size={14} />}
              <span>팀 공유 노트</span>
            </button>
            <button
              type="button"
              className={`vis-toggle ${showPersonal ? 'on' : ''}`}
              onClick={() => setShowPersonal((v) => !v)}
            >
              {showPersonal ? <Eye size={14} /> : <EyeOff size={14} />}
              <span>나만 보는 노트</span>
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

        {/* Always-Visible 1-Tap Note Scope Switch: Team Shared vs Personal Only */}
        <div className="dock-scope-switch" role="group" aria-label="노트 공개 범위 선택">
          <button
            id="btn-layer-shared"
            type="button"
            disabled={!canWriteShared}
            className={`dock-scope-btn is-shared ${activeLayer === 'shared' ? 'active' : ''}`}
            onClick={() => selectLayer('shared')}
            title={
              canWriteShared
                ? '이 악보에 적는 필기·메모를 찬양팀 모두에게 실시간 공유합니다'
                : '팀 공유 노트는 팀원/인도자 권한으로 열람 시 사용할 수 있습니다'
            }
          >
            <Users size={13} />
            <span>팀 공유</span>
          </button>
          <button
            id="btn-layer-personal"
            type="button"
            className={`dock-scope-btn is-personal ${activeLayer === 'personal' ? 'active' : ''}`}
            onClick={() => selectLayer('personal')}
            title="내 기기에서만 보이는 개인 노트로 저장합니다 (다른 팀원에게 보이지 않음)"
          >
            <Lock size={13} />
            <span>나만 보기</span>
          </button>
        </div>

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

        {/* Layer Visibility Toggle Button */}
        <button
          id="toggle-layer-menu"
          type="button"
          className={`dock-pill ${showLayerMenu ? 'active-amber' : ''}`}
          onClick={() => setShowLayerMenu((v) => !v)}
          title="팀 공유 노트 / 나만 보는 노트 표시 여부를 켜거나 끕니다"
        >
          <Layers size={16} />
          <span>보기 설정</span>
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
            title={activeLayer === 'shared' ? '팀 공유 노트 모두 지우기' : '내 개인 노트 모두 지우기'}
            aria-label="현재 레이어 필기 지우기"
          >
            <Trash2 size={17} />
          </button>
        </div>
      </div>
    </div>
  )
}

import React, { useCallback, useEffect, useRef, useState } from 'react'

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1
  const dy = y2 - y1
  if (dx === 0 && dy === 0) return Math.hypot(px - x1, py - y1)
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

function drawStrokeOnCtx(ctx, stroke, width, height) {
  const pts = stroke.points
  if (!pts || pts.length === 0) return

  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (stroke.tool === 'highlighter') {
    ctx.globalCompositeOperation = 'multiply'
    ctx.globalAlpha = 0.42
    ctx.strokeStyle = stroke.color
    ctx.lineWidth = Math.max(8, (stroke.width || 0.022) * width)

    ctx.beginPath()
    ctx.moveTo(pts[0].x * width, pts[0].y * height)
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1]
      const curr = pts[i]
      const midX = ((prev.x + curr.x) / 2) * width
      const midY = ((prev.y + curr.y) / 2) * height
      ctx.quadraticCurveTo(prev.x * width, prev.y * height, midX, midY)
    }
    const last = pts[pts.length - 1]
    ctx.lineTo(last.x * width, last.y * height)
    ctx.stroke()
    ctx.restore()
    return
  }

  // Pressure-sensitive smooth ink pen
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 0.94
  ctx.strokeStyle = stroke.color
  ctx.fillStyle = stroke.color
  const baseWidth = Math.max(1.4, (stroke.width || 0.0032) * width)

  if (pts.length === 1) {
    const r = Math.max(1.2, (baseWidth * (0.6 + (pts[0].p || 0.5))) / 2)
    ctx.beginPath()
    ctx.arc(pts[0].x * width, pts[0].y * height, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    return
  }

  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 2)]
    const p1 = pts[i - 1]
    const p2 = pts[i]
    const mid1X = ((p0.x + p1.x) / 2) * width
    const mid1Y = ((p0.y + p1.y) / 2) * height
    const mid2X = ((p1.x + p2.x) / 2) * width
    const mid2Y = ((p1.y + p2.y) / 2) * height
    const pressure = typeof p2.p === 'number' && p2.p > 0 ? p2.p : 0.5
    const segWidth = baseWidth * (0.55 + Math.min(1.2, pressure) * 0.9)

    ctx.beginPath()
    ctx.lineWidth = segWidth
    ctx.moveTo(mid1X, mid1Y)
    ctx.quadraticCurveTo(p1.x * width, p1.y * height, mid2X, mid2Y)
    ctx.stroke()
  }

  ctx.restore()
}

export default function AnnotationCanvas({
  annotations,
  activeLayer = 'shared',
  canWriteShared = true,
  onChangeActiveLayer,
  showShared = true,
  showPersonal = true,
  tool = 'view',
  penColor = '#DC2626',
  penWidth = 0.0034,
  highlighterColor = '#FDE047',
  highlighterWidth = 0.022,
  activeStamp = { label: 'Chorus', tone: 'accent' },
  palmRejection = false,
  readOnly = false,
  onAddStroke,
  onAddStamp,
  onAddText,
  onEraseAtPoint,
  onPointerTypeDetected,
  onPencilActivity,
}) {
  const containerRef = useRef(null)
  const canvasRef = useRef(null)
  const activeStrokeRef = useRef(null)
  const activePointerIdRef = useRef(null)
  const isDrawingRef = useRef(false)
  const [canvasSize, setCanvasSize] = useState({ width: 794, height: 1123 })
  const [textDraft, setTextDraft] = useState(null)

  const sharedLayer = annotations?.shared || { strokes: [], stamps: [], texts: [] }
  const personalLayer = annotations?.personal || { strokes: [], stamps: [], texts: [] }
  const isInteractive = !readOnly && tool !== 'view'

  // Keep canvas crisp at any device DPR (iPad Retina / Mobile / Desktop / Print)
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const updateSize = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({ width: rect.width, height: rect.height })
      }
    }
    updateSize()

    const observer = new ResizeObserver(updateSize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Native non-passive touch/selection blockers for iPadOS Safari Apple Pencil writing:
  // prevents palm resting on screen from triggering iOS text selection, callout menu, or cancelling Pencil strokes.
  useEffect(() => {
    const el = containerRef.current
    if (!el || !isInteractive) return

    const isEditableTarget = (target) =>
      Boolean(target && target.closest && target.closest('input, textarea'))

    const blockSelectionOrMenu = (e) => {
      if (isEditableTarget(e.target)) return
      e.preventDefault()
    }

    const handleNativeTouch = (e) => {
      if (isEditableTarget(e.target)) return
      const touches = Array.from(e.touches || [])
      const hasStylus = touches.some((t) => t.touchType === 'stylus')

      // Allow deliberate 2-finger pinch/scroll only when no stylus is drawing
      if (touches.length >= 2 && !hasStylus && !isDrawingRef.current) {
        return
      }

      // Block single-finger/palm touches & stylus default browser gestures (text selection, magnifier, swipe)
      if (e.cancelable) {
        e.preventDefault()
      }
      if (palmRejection && !hasStylus) {
        try {
          window.getSelection?.()?.removeAllRanges?.()
        } catch {
          // ignore
        }
      }
    }

    el.addEventListener('touchstart', handleNativeTouch, { passive: false })
    el.addEventListener('touchmove', handleNativeTouch, { passive: false })
    el.addEventListener('selectstart', blockSelectionOrMenu)
    el.addEventListener('contextmenu', blockSelectionOrMenu)
    el.addEventListener('dragstart', blockSelectionOrMenu)

    return () => {
      el.removeEventListener('touchstart', handleNativeTouch)
      el.removeEventListener('touchmove', handleNativeTouch)
      el.removeEventListener('selectstart', blockSelectionOrMenu)
      el.removeEventListener('contextmenu', blockSelectionOrMenu)
      el.removeEventListener('dragstart', blockSelectionOrMenu)
    }
  }, [isInteractive, palmRejection])

  const redraw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
    const { width, height } = canvasSize

    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
    }

    const ctx = canvas.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)

    // Draw shared leader layer first
    if (showShared && sharedLayer.strokes) {
      for (const stroke of sharedLayer.strokes) {
        drawStrokeOnCtx(ctx, stroke, width, height)
      }
    }

    // Draw personal notes layer on top
    if (showPersonal && personalLayer.strokes) {
      for (const stroke of personalLayer.strokes) {
        drawStrokeOnCtx(ctx, stroke, width, height)
      }
    }

    // Draw live in-progress stroke
    if (activeStrokeRef.current) {
      drawStrokeOnCtx(ctx, activeStrokeRef.current, width, height)
    }
  }, [canvasSize, showShared, showPersonal, sharedLayer.strokes, personalLayer.strokes])

  useEffect(() => {
    redraw()
  }, [redraw])

  const getNormalizedPoint = (e) => {
    const rect = containerRef.current.getBoundingClientRect()
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
    const p = e.pointerType === 'pen' ? e.pressure || 0.5 : 0.55
    return { x, y, p }
  }

  const shouldAcceptPointer = (e) => {
    if (!isInteractive) return false
    if (e.button !== 0 && e.pointerType === 'mouse') return false
    if (palmRejection && e.pointerType === 'touch') {
      // Apple Pencil Only Mode: completely ignore palm / finger touch
      return false
    }
    return true
  }

  const handlePointerDown = (e) => {
    onPointerTypeDetected?.(e.pointerType)

    // In Pencil-Only mode, swallow palm/finger pointerdown completely so it never selects text or taps underneath
    if (isInteractive && palmRejection && e.pointerType === 'touch') {
      e.preventDefault()
      e.stopPropagation()
      try {
        window.getSelection?.()?.removeAllRanges?.()
      } catch {
        // ignore
      }
      return
    }

    if (!shouldAcceptPointer(e)) return

    e.preventDefault()
    e.stopPropagation()
    try {
      window.getSelection?.()?.removeAllRanges?.()
    } catch {
      // ignore
    }

    if (e.pointerType === 'pen') {
      onPencilActivity?.(true)
    }

    const pt = getNormalizedPoint(e)

    if (tool === 'stamp') {
      onAddStamp?.(activeLayer, {
        id: `smp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        label: activeStamp.label,
        tone: activeStamp.tone || 'accent',
        x: pt.x,
        y: pt.y,
      })
      if (e.pointerType === 'pen') onPencilActivity?.(false)
      return
    }

    if (tool === 'text') {
      setTextDraft({ x: pt.x, y: pt.y, value: '' })
      if (e.pointerType === 'pen') onPencilActivity?.(false)
      return
    }

    if (tool === 'eraser') {
      activePointerIdRef.current = e.pointerId
      e.currentTarget.setPointerCapture?.(e.pointerId)
      isDrawingRef.current = true
      onEraseAtPoint?.(activeLayer, pt)
      return
    }

    if (tool === 'pen' || tool === 'highlighter') {
      activePointerIdRef.current = e.pointerId
      e.currentTarget.setPointerCapture?.(e.pointerId)
      isDrawingRef.current = true
      activeStrokeRef.current = {
        id: `str-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool,
        color: tool === 'highlighter' ? highlighterColor : penColor,
        width: tool === 'highlighter' ? highlighterWidth : penWidth,
        points: [pt],
      }
      redraw()
    }
  }

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current) return
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return
    if (palmRejection && e.pointerType === 'touch') return

    e.preventDefault()
    const pt = getNormalizedPoint(e)

    if (tool === 'eraser') {
      onEraseAtPoint?.(activeLayer, pt)
      return
    }

    if (activeStrokeRef.current) {
      const pts = activeStrokeRef.current.points
      const last = pts[pts.length - 1]
      // Light distance decimation keeps stroke arrays compact for sharing & JSON export
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 0.0022) {
        pts.push(pt)
        redraw()
      }
    }
  }

  const finishPointer = (e) => {
    if (!isDrawingRef.current) return
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return
    isDrawingRef.current = false
    activePointerIdRef.current = null
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    if (e.pointerType === 'pen') {
      onPencilActivity?.(false)
    }

    if (activeStrokeRef.current) {
      const finished = activeStrokeRef.current
      activeStrokeRef.current = null
      onAddStroke?.(activeLayer, finished)
      redraw()
    }
  }

  const commitTextDraft = () => {
    if (textDraft && textDraft.value.trim()) {
      onAddText?.(activeLayer, {
        id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        text: textDraft.value.trim(),
        x: textDraft.x,
        y: textDraft.y,
        color: penColor,
      })
    }
    setTextDraft(null)
  }

  const cursorClass =
    !isInteractive
      ? 'cursor-view'
      : tool === 'eraser'
        ? 'cursor-eraser'
        : tool === 'text'
          ? 'cursor-text'
          : tool === 'stamp'
            ? 'cursor-stamp'
            : 'cursor-pen'

  // Collect visible stamps and texts with layer origin tag
  const visibleStamps = [
    ...(showShared ? (sharedLayer.stamps || []).map((s) => ({ ...s, layer: 'shared' })) : []),
    ...(showPersonal ? (personalLayer.stamps || []).map((s) => ({ ...s, layer: 'personal' })) : []),
  ]
  const visibleTexts = [
    ...(showShared ? (sharedLayer.texts || []).map((t) => ({ ...t, layer: 'shared' })) : []),
    ...(showPersonal ? (personalLayer.texts || []).map((t) => ({ ...t, layer: 'personal' })) : []),
  ]

  return (
    <div
      ref={containerRef}
      className={`annotation-overlay ${cursorClass} ${isInteractive ? 'touch-locked' : ''} ${
        isInteractive && palmRejection ? 'palm-rejection-active' : ''
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
    >
      <canvas ref={canvasRef} className="annotation-canvas" />

      {/* Resolution-independent normalized stamps */}
      {visibleStamps.map((stamp) => (
        <div
          key={stamp.id}
          className={`sheet-stamp tone-${stamp.tone || 'accent'} layer-${stamp.layer}`}
          style={{ left: `${stamp.x * 100}%`, top: `${stamp.y * 100}%` }}
        >
          {stamp.label}
        </div>
      ))}

      {/* Resolution-independent normalized text notes */}
      {visibleTexts.map((note) => (
        <div
          key={note.id}
          className={`sheet-text-callout layer-${note.layer}`}
          style={{
            left: `${note.x * 100}%`,
            top: `${note.y * 100}%`,
            color: note.color || '#B45309',
            borderColor: note.color || '#B45309',
          }}
        >
          {note.text}
        </div>
      ))}

      {/* Inline Text Input when placing a new text note (with 1-tap Shared vs Personal switch) */}
      {textDraft && !readOnly && (
        <div
          className="sheet-text-editor-wrap"
          style={{ left: `${Math.min(68, textDraft.x * 100)}%`, top: `${textDraft.y * 100}%` }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="sheet-text-scope-row">
            <button
              type="button"
              className={`sheet-text-scope-btn is-shared ${activeLayer === 'shared' ? 'active' : ''}`}
              disabled={!canWriteShared}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onChangeActiveLayer?.('shared')}
            >
              👥 팀 공유
            </button>
            <button
              type="button"
              className={`sheet-text-scope-btn is-personal ${activeLayer === 'personal' ? 'active' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onChangeActiveLayer?.('personal')}
            >
              🔒 나만 보기
            </button>
          </div>
          <input
            type="text"
            className="sheet-text-editor-input"
            placeholder={
              activeLayer === 'shared'
                ? '팀 모두에게 공유할 메모 입력 후 Enter...'
                : '나만 볼 개인 메모 입력 후 Enter...'
            }
            value={textDraft.value}
            autoFocus
            onChange={(e) => setTextDraft({ ...textDraft, value: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTextDraft()
              if (e.key === 'Escape') setTextDraft(null)
            }}
            onBlur={commitTextDraft}
          />
        </div>
      )}
    </div>
  )
}

export function eraseNearNormalizedPoint(layerData, pt, radius = 0.028) {
  const strokes = (layerData.strokes || []).filter((stroke) => {
    const pts = stroke.points || []
    if (pts.length === 1) {
      return Math.hypot(pts[0].x - pt.x, pts[0].y - pt.y) > radius
    }
    for (let i = 1; i < pts.length; i++) {
      if (distToSegment(pt.x, pt.y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y) <= radius) {
        return false
      }
    }
    return true
  })

  const stamps = (layerData.stamps || []).filter(
    (s) => Math.hypot(s.x - pt.x, s.y - pt.y) > radius * 1.9
  )

  const texts = (layerData.texts || []).filter(
    (t) => Math.hypot(t.x - pt.x, t.y - pt.y) > radius * 1.8
  )

  return { strokes, stamps, texts }
}

import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Columns2,
  Download,
  Eye,
  EyeOff,
  Footprints,
  Home,
  KeyRound,
  LayoutList,
  Loader2,
  Lock,
  Maximize2,
  Mic2,
  Minimize2,
  Monitor,
  MonitorPlay,
  Moon,
  Music,
  PenTool,
  Printer,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Tablet,
  User,
  Users,
  X,
  CirclePlay,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import AnnotationCanvas, { eraseNearNormalizedPoint } from './AnnotationCanvas'
import PencilToolbar, { WORSHIP_STAMPS } from './PencilToolbar'
import { PrintDocument, PrintSettingsModal } from './PrintView'
import SheetMusicRenderer from './SheetMusicRenderer'
import ViewerRolePanel from './ViewerRolePanel'
import YoutubeReferenceBar from './YoutubeReferenceBar'
import {
  fetchViewerShare,
  getRememberedSharePin,
  loadViewerPersonalNotes,
  rememberSharePin,
  saveViewerPersonalNotes,
} from '../utils/authApi'
import {
  enterNativeFullscreen,
  exitNativeFullscreen,
  isNativeFullscreenActive,
  isNativeFullscreenSupported,
  isStandalonePwa,
  startScreenWakeLock,
  subscribeFullscreenChange,
} from '../utils/fullscreen'
import {
  cacheContiSheetsOffline,
  loadOfflineSharedConti,
  saveOfflineSharedConti,
} from '../utils/offlineCache'
import { loadPedalPrefs, resolvePageTurnKey, savePedalPrefs } from '../utils/pedalTurner'
import { createStageSyncRoom, LIVE_STAGE_CUES } from '../utils/liveStageSync'
import { getCleanContiNotes, saveSharedLinkAnnotationsToCloud } from '../utils/storage'

function emptyLayer() {
  return { strokes: [], stamps: [], texts: [] }
}

export default function ViewerPage({
  shareId = null,
  previewConti = null,
  initialSongIndex = 0,
  user,
  onAuthChange,
  onOpenAuthModal,
  onGoHome,
  onBackToEditor,
  onUpdateSharedAnnotations,
  stageDark: controlledStageDark,
  onToggleStageDark,
}) {
  // Access Control & Loading State (when viewing a shared link ?view=<id>)
  const [loading, setLoading] = useState(Boolean(shareId))
  const [loadError, setLoadError] = useState('')
  const [shareState, setShareState] = useState(null) // { authorized, locked, meta, conti, unlockedBy, wrongPin, pendingTeam }
  const [pinInput, setPinInput] = useState('')
  const [unlocking, setUnlocking] = useState(false)

  // Viewer Presentation State — starts in pure full-screen sheet mode (menus hidden)
  const [viewMode, setViewMode] = useState('sheet') // 'sheet' | 'overview'
  const [roleView, setRoleView] = useState(() => {
    try {
      const saved = window.localStorage.getItem('wooridle_viewer_role_v1')
      return saved === 'vocal' || saved === 'broadcast' ? saved : 'session'
    } catch {
      return 'session'
    }
  }) // 'session' | 'vocal' | 'broadcast'
  const changeRoleView = (nextRole) => {
    setRoleView(nextRole)
    setViewMode('sheet')
    if (nextRole !== 'session') setFocusMode(false)
    try {
      window.localStorage.setItem('wooridle_viewer_role_v1', nextRole)
    } catch {
      // ignore storage errors
    }
  }
  const [deviceView, setDeviceView] = useState('auto') // 'auto' | 'ipad' | 'spread' | 'mobile'
  const [activeSongIdx, setActiveSongIdx] = useState(() => Math.max(0, Number(initialSongIndex) || 0))
  const [zoom, setZoom] = useState(1)
  const [localStageDark, setLocalStageDark] = useState(false)
  const stageDark = typeof controlledStageDark === 'boolean' ? controlledStageDark : localStageDark
  const toggleStageDark = () => {
    if (onToggleStageDark) onToggleStageDark()
    else setLocalStageDark((d) => !d)
  }

  useEffect(() => {
    document.documentElement.classList.toggle('stage-dark', stageDark)
    document.body.classList.toggle('stage-dark', stageDark)
  }, [stageDark])

  const [focusMode, setFocusMode] = useState(false)
  const [youtubeOpen, setYoutubeOpen] = useState(false)
  const [nativeFullscreen, setNativeFullscreen] = useState(() => isNativeFullscreenActive())
  const [showIosPwaTip, setShowIosPwaTip] = useState(false)
  const [viralBannerDismissed, setViralBannerDismissed] = useState(() => {
    try {
      return window.sessionStorage.getItem('wb_viral_banner_hidden') === '1'
    } catch {
      return false
    }
  })
  const canUseNativeFullscreen = isNativeFullscreenSupported()
  const runningStandalone = isStandalonePwa()

  // Layer Visibility & Shared/Personal Note Scope (Team Members can choose Team Shared vs Personal Only!)
  const [activeLayer, setActiveLayer] = useState('shared')
  const [showLeaderMarks, setShowLeaderMarks] = useState(true)
  const [showPersonalMarks, setShowPersonalMarks] = useState(true)
  const [pencilOpen, setPencilOpen] = useState(false)
  const [tool, setTool] = useState('view')
  const [penColor, setPenColor] = useState('#2563EB')
  const [penWidth, setPenWidth] = useState(0.0034)
  const [highlighterColor, setHighlighterColor] = useState('#6EE7B7')
  const [activeStamp, setActiveStamp] = useState(WORSHIP_STAMPS[6])
  const [palmRejection, setPalmRejection] = useState(false)
  const [lastPointerType, setLastPointerType] = useState('')
  const [personalNotesMap, setPersonalNotesMap] = useState({})
  const [layerHistory, setLayerHistory] = useState({})
  const [sharedNoteStatus, setSharedNoteStatus] = useState('')
  const lastSharedWriteAtRef = useRef(0)
  const sharedSaveTimersRef = useRef({})

  // Print Modal
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [printOptions, setPrintOptions] = useState({
    scope: 'all',
    includeCover: true,
    includeSharedMarks: true,
    includePersonalMarks: true,
  })

  const touchStartRef = useRef(null)
  const pencilShieldRef = useRef({ active: false, lastUpAt: 0 })
  const handlePencilActivity = useCallback((isActive) => {
    pencilShieldRef.current.active = isActive
    if (!isActive) pencilShieldRef.current.lastUpAt = Date.now()
  }, [])

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  )
  const [offlineState, setOfflineState] = useState({ saving: false, ready: false, cached: 0, total: 0 })

  useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const loadShare = useCallback(
    async (suppliedPin = '') => {
      if (!shareId) return
      setUnlocking(true)
      setLoadError('')
      try {
        const effectivePin = suppliedPin || getRememberedSharePin(shareId)
        const data = await fetchViewerShare(shareId, effectivePin)
        setShareState(data)
        if (data.authorized) {
          if (effectivePin) rememberSharePin(shareId, effectivePin)
          if (data.conti) saveOfflineSharedConti(shareId, data)
        }
      } catch (err) {
        const offlineSnapshot = loadOfflineSharedConti(shareId)
        if (offlineSnapshot?.conti) {
          setShareState({ ...offlineSnapshot, authorized: true, fromOffline: true })
          setLoadError('')
        } else {
          setLoadError(err.message || '공유된 콘티를 불러오지 못했습니다.')
        }
      } finally {
        setLoading(false)
        setUnlocking(false)
      }
    },
    [shareId]
  )

  useEffect(() => {
    if (shareId) {
      setLoading(true)
      loadShare()
    }
  }, [shareId, user?.id, loadShare])

  // Silently keep shared conti live-updated whenever leader or team members add/edit sheets or shared notes
  useEffect(() => {
    if (!shareId || !shareState?.authorized) return
    let disposed = false
    let inFlight = false

    const silentRefresh = () => {
      if (disposed || inFlight || document.visibilityState !== 'visible') return
      if (Date.now() - lastSharedWriteAtRef.current < 2000) return
      inFlight = true
      const pullStartedAt = Date.now()
      const effectivePin = getRememberedSharePin(shareId)
      fetchViewerShare(shareId, effectivePin)
        .then((fresh) => {
          if (disposed || !fresh?.authorized || !fresh?.conti) return
          if (pullStartedAt < lastSharedWriteAtRef.current) return
          setShareState((prev) => {
            if (!prev?.conti) return fresh
            try {
              if (JSON.stringify(prev.conti) === JSON.stringify(fresh.conti)) return prev
            } catch {
              // continue
            }
            return fresh
          })
        })
        .catch(() => {})
        .finally(() => {
          inFlight = false
        })
    }

    const onVisible = () => silentRefresh()
    window.addEventListener('focus', onVisible)
    window.addEventListener('online', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(silentRefresh, 15000)

    return () => {
      disposed = true
      window.removeEventListener('focus', onVisible)
      window.removeEventListener('online', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
    }
  }, [shareId, shareState?.authorized])

  const activeConti = shareId ? shareState?.conti || null : previewConti
  const scopeKey = shareId ? `share-${shareId}` : `preview-${previewConti?.id || 'local'}`
  const canWriteShared = Boolean(shareId ? shareState?.authorized : onUpdateSharedAnnotations)

  const handleCacheOffline = useCallback(async () => {
    if (!activeConti) return
    setOfflineState((prev) => ({ ...prev, saving: true }))
    const res = await cacheContiSheetsOffline(activeConti, {
      shareId: shareId || '',
      sharePayload: shareId && shareState?.authorized ? shareState : null,
    })
    setOfflineState({ saving: false, ...res })
  }, [activeConti, shareId, shareState])

  // Automatically cache all sheets of the opened conti for zero-Wi-Fi worship reliability
  useEffect(() => {
    if (!activeConti || !activeConti.songs?.length) return
    let cancelled = false
    cacheContiSheetsOffline(activeConti, {
      shareId: shareId || '',
      sharePayload: shareId && shareState?.authorized ? shareState : null,
    }).then((res) => {
      if (!cancelled) setOfflineState({ saving: false, ...res })
    })
    return () => {
      cancelled = true
    }
  }, [activeConti, shareId, shareState])

  // Load musician's per-device personal notes for this conti
  useEffect(() => {
    setPersonalNotesMap(loadViewerPersonalNotes(scopeKey))
  }, [scopeKey])

  useEffect(() => {
    if (Object.keys(personalNotesMap).length > 0) {
      saveViewerPersonalNotes(scopeKey, personalNotesMap)
    }
  }, [scopeKey, personalNotesMap])

  const songs = activeConti?.songs || []
  const clampedIdx = Math.min(Math.max(0, activeSongIdx), Math.max(0, songs.length - 1))
  const currentSong = songs[clampedIdx] || null
  const nextSong = songs[clampedIdx + 1] || null

  const getMergedAnnotations = useCallback(
    (song) => {
      if (!song) return { shared: emptyLayer(), personal: emptyLayer() }
      const localPersonal = personalNotesMap[song.id]
      return {
        shared: song.annotations?.shared || emptyLayer(),
        personal: localPersonal || song.annotations?.personal || emptyLayer(),
      }
    },
    [personalNotesMap]
  )

  const commitSharedLayerToCloud = useCallback(
    (songId, nextShared, { immediate = false } = {}) => {
      lastSharedWriteAtRef.current = Date.now()
      if (!shareId) {
        onUpdateSharedAnnotations?.(songId, nextShared, { immediate })
        return
      }

      // Optimistic local update on shared link state
      setShareState((prev) => {
        if (!prev?.conti?.songs) return prev
        return {
          ...prev,
          conti: {
            ...prev.conti,
            songs: prev.conti.songs.map((s) =>
              s.id === songId
                ? {
                    ...s,
                    annotations: {
                      shared: nextShared,
                      personal: s.annotations?.personal || emptyLayer(),
                    },
                  }
                : s
            ),
          },
        }
      })

      const pushNow = () => {
        const effectivePin = getRememberedSharePin(shareId)
        setSharedNoteStatus('팀 공유 노트 저장 중...')
        saveSharedLinkAnnotationsToCloud(shareId, songId, nextShared, effectivePin)
          .then((res) => {
            if (res?.ok) {
              setSharedNoteStatus('팀 모두에게 공유됨 ✓')
              setTimeout(() => setSharedNoteStatus(''), 2200)
            } else if (res?.error) {
              setSharedNoteStatus(res.error)
            }
          })
          .catch(() => {
            setSharedNoteStatus('공유 노트 저장 중 오류가 발생했습니다.')
          })
      }

      if (sharedSaveTimersRef.current[songId]) {
        clearTimeout(sharedSaveTimersRef.current[songId])
        delete sharedSaveTimersRef.current[songId]
      }
      if (immediate) {
        pushNow()
      } else {
        sharedSaveTimersRef.current[songId] = setTimeout(() => {
          delete sharedSaveTimersRef.current[songId]
          pushNow()
        }, 300)
      }
    },
    [shareId, onUpdateSharedAnnotations]
  )

  const mutateLayerNotes = useCallback(
    (songId, targetLayer, mutator, { immediate = false } = {}) => {
      const layerKey = targetLayer === 'shared' && canWriteShared ? 'shared' : 'personal'
      const song = songs.find((s) => s.id === songId)
      const current = JSON.parse(
        JSON.stringify(
          layerKey === 'shared'
            ? song?.annotations?.shared || emptyLayer()
            : personalNotesMap[songId] || song?.annotations?.personal || emptyLayer()
        )
      )
      const next = mutator(JSON.parse(JSON.stringify(current)))
      const histKey = `${songId}::${layerKey}`

      setLayerHistory((h) => {
        const entry = h[histKey] || { past: [], future: [] }
        return {
          ...h,
          [histKey]: { past: [...entry.past.slice(-24), current], future: [] },
        }
      })

      if (layerKey === 'shared') {
        commitSharedLayerToCloud(songId, next, { immediate })
      } else {
        setPersonalNotesMap((prev) => ({
          ...prev,
          [songId]: next,
        }))
      }
    },
    [songs, personalNotesMap, canWriteShared, commitSharedLayerToCloud]
  )

  const activeHistKey = currentSong ? `${currentSong.id}::${activeLayer}` : ''

  const handleUndoLayer = () => {
    if (!currentSong) return
    const entry = layerHistory[activeHistKey]
    if (!entry?.past?.length) return
    const previous = entry.past[entry.past.length - 1]
    const current =
      activeLayer === 'shared'
        ? currentSong.annotations?.shared || emptyLayer()
        : personalNotesMap[currentSong.id] || currentSong.annotations?.personal || emptyLayer()

    setLayerHistory((h) => ({
      ...h,
      [activeHistKey]: {
        past: entry.past.slice(0, -1),
        future: [current, ...entry.future.slice(0, 24)],
      },
    }))
    if (activeLayer === 'shared' && canWriteShared) {
      commitSharedLayerToCloud(currentSong.id, previous, { immediate: true })
    } else {
      setPersonalNotesMap((prev) => ({ ...prev, [currentSong.id]: previous }))
    }
  }

  const handleRedoLayer = () => {
    if (!currentSong) return
    const entry = layerHistory[activeHistKey]
    if (!entry?.future?.length) return
    const next = entry.future[0]
    const current =
      activeLayer === 'shared'
        ? currentSong.annotations?.shared || emptyLayer()
        : personalNotesMap[currentSong.id] || currentSong.annotations?.personal || emptyLayer()

    setLayerHistory((h) => ({
      ...h,
      [activeHistKey]: {
        past: [...entry.past.slice(-24), current],
        future: entry.future.slice(1),
      },
    }))
    if (activeLayer === 'shared' && canWriteShared) {
      commitSharedLayerToCloud(currentSong.id, next, { immediate: true })
    } else {
      setPersonalNotesMap((prev) => ({ ...prev, [currentSong.id]: next }))
    }
  }

  const goPrev = useCallback(() => setActiveSongIdx((i) => Math.max(0, i - 1)), [])
  const goNext = useCallback(
    () => setActiveSongIdx((i) => Math.min(Math.max(0, songs.length - 1), i + 1)),
    [songs.length]
  )

  useEffect(() => {
    const unsubFs = subscribeFullscreenChange((active) => {
      setNativeFullscreen(active)
    })
    const stopWake = startScreenWakeLock()
    return () => {
      unsubFs()
      stopWake()
    }
  }, [])

  const enterFullScreenSheet = useCallback(() => {
    const res = enterNativeFullscreen()
    setViewMode('sheet')
    setFocusMode(true)
    if (!res.supported && !res.alreadyStandalone) {
      setShowIosPwaTip(true)
    }
  }, [])

  const [pedalPrefs, setPedalPrefs] = useState(() => loadPedalPrefs())
  const [pageTurnToast, setPageTurnToast] = useState('')
  const lastPedalAtRef = useRef(0)

  const togglePedalEnabled = () => {
    setPedalPrefs((prev) => {
      const next = { ...prev, enabled: !prev.enabled }
      savePedalPrefs(next)
      setPageTurnToast(next.enabled ? '발판(페이지 터너) 켜짐 · ←/→/PgUp/PgDn/↑/↓' : '발판(페이지 터너) 꺼짐')
      return next
    })
  }

  const togglePedalSwapped = () => {
    setPedalPrefs((prev) => {
      const next = { ...prev, swapped: !prev.swapped }
      savePedalPrefs(next)
      setPageTurnToast(next.swapped ? '발판 좌/우 방향 반전됨' : '발판 기본 방향으로 복원됨')
      return next
    })
  }

  useEffect(() => {
    if (!pageTurnToast) return undefined
    const t = window.setTimeout(() => setPageTurnToast(''), 1600)
    return () => window.clearTimeout(t)
  }, [pageTurnToast])

  // Real-time Leader Follow (인도자 따라가기) state & Supabase Broadcast room
  const [stageSyncRole, setStageSyncRole] = useState('off') // 'off' | 'leader' | 'follow'
  const [stageSyncPeers, setStageSyncPeers] = useState(1)
  const [stageMenuOpen, setStageMenuOpen] = useState(false)
  const [stageCueBanner, setStageCueBanner] = useState(null)
  const stageRoomRef = useRef(null)
  const stageClientIdRef = useRef(
    `dev-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`
  )
  const latestStageStateRef = useRef({ clampedIdx: 0, songId: '', songTitle: '', leaderName: '' })

  useEffect(() => {
    latestStageStateRef.current = {
      clampedIdx,
      songId: currentSong?.id || '',
      songTitle: currentSong?.title || '',
      leaderName: user?.name || activeConti?.leader || '인도자',
    }
  }, [clampedIdx, currentSong?.id, currentSong?.title, user?.name, activeConti?.leader])

  useEffect(() => {
    if (!stageCueBanner) return undefined
    const t = window.setTimeout(() => setStageCueBanner(null), 5000)
    return () => window.clearTimeout(t)
  }, [stageCueBanner])

  useEffect(() => {
    const roomKey = activeConti?.id || shareId
    if (!roomKey || stageSyncRole === 'off') {
      stageRoomRef.current?.dispose()
      stageRoomRef.current = null
      return undefined
    }

    const room = createStageSyncRoom({
      roomKey,
      clientId: stageClientIdRef.current,
      displayName: user?.name || activeConti?.leader || '팀원',
      role: stageSyncRole,
      onPeersChange: (count) => setStageSyncPeers(count),
      onSyncRequest: () => {
        if (stageSyncRole !== 'leader') return
        const st = latestStageStateRef.current
        room.broadcastState({
          songIndex: st.clampedIdx,
          songId: st.songId,
          songTitle: st.songTitle,
          leaderName: st.leaderName,
        })
      },
      onStateReceived: (payload) => {
        if (stageSyncRole !== 'follow') return
        const byId = payload.songId ? songs.findIndex((s) => s.id === payload.songId) : -1
        const targetIdx =
          byId >= 0
            ? byId
            : typeof payload.songIndex === 'number' && payload.songIndex >= 0 && payload.songIndex < songs.length
              ? payload.songIndex
              : -1
        if (targetIdx >= 0) {
          setActiveSongIdx(targetIdx)
          setViewMode('sheet')
        }
        if (payload.cue) {
          setStageCueBanner({
            cue: payload.cue,
            leaderName: payload.leaderName || '인도자',
            ts: Date.now(),
          })
        } else if (payload.songTitle) {
          setPageTurnToast(`인도자 이동 → ${payload.songTitle}`)
        }
      },
    })

    stageRoomRef.current = room
    if (stageSyncRole === 'leader') {
      const st = latestStageStateRef.current
      room.broadcastState({
        songIndex: st.clampedIdx,
        songId: st.songId,
        songTitle: st.songTitle,
        leaderName: st.leaderName,
      })
    } else if (stageSyncRole === 'follow') {
      room.requestSync()
    }

    return () => {
      room.dispose()
      if (stageRoomRef.current === room) stageRoomRef.current = null
    }
  }, [activeConti?.id, activeConti?.leader, shareId, stageSyncRole, user?.name, songs])

  // Broadcast song changes automatically while in Leader mode
  useEffect(() => {
    if (stageSyncRole !== 'leader' || !stageRoomRef.current || !currentSong) return
    stageRoomRef.current.broadcastState({
      songIndex: clampedIdx,
      songId: currentSong.id,
      songTitle: currentSong.title,
      leaderName: user?.name || activeConti?.leader || '인도자',
    })
  }, [stageSyncRole, clampedIdx, currentSong, user?.name, activeConti?.leader])

  const sendStageCue = (cueText) => {
    if (stageSyncRole !== 'leader' || !stageRoomRef.current) return
    stageRoomRef.current.broadcastState({
      songIndex: clampedIdx,
      songId: currentSong?.id || '',
      songTitle: currentSong?.title || '',
      cue: cueText,
      leaderName: user?.name || activeConti?.leader || '인도자',
    })
    setPageTurnToast(`팀원에게 신호 전송: ${cueText}`)
  }

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        const tag = document.activeElement?.tagName
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') setFocusMode((f) => !f)
        return
      }
      if (!pedalPrefs.enabled || roleView === 'broadcast') return
      const dir = resolvePageTurnKey(e, {
        swapped: pedalPrefs.swapped,
        allowArrowUpDown: viewMode === 'sheet',
        allowSpace: viewMode === 'sheet',
      })
      if (!dir) return
      e.preventDefault()
      const now = Date.now()
      // Debounce noisy mechanical foot-pedal double triggers (180ms)
      if (now - lastPedalAtRef.current < 180) return
      lastPedalAtRef.current = now
      if (dir === 'next') {
        goNext()
        if (clampedIdx < songs.length - 1) {
          setPageTurnToast(`다음 곡 (${clampedIdx + 2}/${songs.length})`)
        }
      } else {
        goPrev()
        if (clampedIdx > 0) {
          setPageTurnToast(`이전 곡 (${clampedIdx}/${songs.length})`)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pedalPrefs.enabled, pedalPrefs.swapped, roleView, viewMode, goPrev, goNext, clampedIdx, songs.length])

  const handleTouchStart = (e) => {
    if (pencilOpen && tool !== 'view') return
    if (pencilShieldRef.current.active) return
    if (e.touches.length !== 1) {
      touchStartRef.current = null
      return
    }
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      at: Date.now(),
    }
  }

  const handleTouchEnd = (e) => {
    if (!touchStartRef.current) return
    const start = touchStartRef.current
    touchStartRef.current = null
    if (pencilShieldRef.current.active || Date.now() - pencilShieldRef.current.lastUpAt < 350) return
    const t = e.changedTouches[0]
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    const dt = Math.max(1, Date.now() - start.at)
    const fastSwipe = Math.abs(dx) > 42 && dt < 280
    const longSwipe = Math.abs(dx) > 60
    if ((fastSwipe || longSwipe) && Math.abs(dx) > Math.abs(dy) * 1.35) {
      if (dx < 0) goNext()
      else goPrev()
    }
  }

  const handleSheetDeskClick = (e) => {
    if (roleView !== 'session') return
    if (pencilOpen && tool !== 'view') return
    if (
      e.target.closest(
        'button, select, input, textarea, a, .viewer-song-strip, .pencil-dock-wrapper, .ios-pwa-fullscreen-tip, .role-panel'
      )
    ) {
      return
    }
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratioX = (e.clientX - rect.left) / rect.width
    if (focusMode && songs.length > 1 && ratioX < 0.12) {
      goPrev()
      return
    }
    if (focusMode && songs.length > 1 && ratioX > 0.88) {
      goNext()
      return
    }
    if (focusMode) {
      setFocusMode(false)
    } else {
      enterFullScreenSheet()
    }
  }

  const handlePinSubmit = (e) => {
    e.preventDefault()
    if (!pinInput.trim()) return
    loadShare(pinInput.trim())
  }

  // Merge personal viewer notes into conti for A4 Printing
  const printableConti = activeConti
    ? {
        ...activeConti,
        songs: activeConti.songs.map((s) => ({
          ...s,
          annotations: getMergedAnnotations(s),
        })),
      }
    : null

  // ==================== LOADING / ACCESS GATE VIEW ====================
  if (shareId && loading) {
    return (
      <div className="viewer-gate-shell">
        <div className="viewer-gate-card">
          <Loader2 size={30} className="spin" />
          <h2>공유된 콘티를 불러오는 중...</h2>
          <p>권한 및 악보 정보를 확인하고 있습니다.</p>
        </div>
      </div>
    )
  }

  if (shareId && loadError) {
    return (
      <div className="viewer-gate-shell">
        <div className="viewer-gate-card">
          <div className="gate-icon-circle danger">
            <Lock size={24} />
          </div>
          <h2>콘티를 열 수 없습니다</h2>
          <p>{loadError}</p>
          {onBackToEditor && (
            <button type="button" className="btn-primary" onClick={onBackToEditor}>
              <ArrowLeft size={16} />
              <span>내 편집 화면으로 이동</span>
            </button>
          )}
        </div>
      </div>
    )
  }

  if (shareId && shareState && !shareState.authorized) {
    const meta = shareState.meta || {}
    const isExpired = shareState.reason === 'expired' || meta.expired
    const supportsPin = meta.accessMode === 'pin' || meta.accessMode === 'hybrid'
    const supportsTeam = meta.accessMode === 'team' || meta.accessMode === 'hybrid'

    return (
      <div className="viewer-gate-shell">
        <div className="viewer-gate-card">
          <div className="gate-brand">
            <BookOpen size={16} />
            <span>워십북 · Worship-Book 전용 뷰어</span>
          </div>

          <div className={`gate-icon-circle ${isExpired ? 'danger' : ''}`}>
            <Lock size={24} />
          </div>

          <h1>{meta.title || '비공개 찬양 콘티'}</h1>
          <div className="gate-meta-row">
            {meta.date && (
              <span>
                <Calendar size={13} /> {meta.date}
              </span>
            )}
            {meta.leader && (
              <span>
                <User size={13} /> {meta.leader}
              </span>
            )}
            {meta.teamName && (
              <span>
                <Users size={13} /> {meta.teamName}
              </span>
            )}
          </div>

          {isExpired ? (
            <div className="gate-notice error">
              이 공유 링크의 열람 유효기간이 만료되었습니다. 찬양 인도자에게 새 공유 링크를 요청해 주세요.
            </div>
          ) : (
            <>
              <p className="gate-desc">
                {meta.accessMode === 'hybrid'
                  ? `인도자가 공유한 사람만 볼 수 있는 콘티입니다. ${meta.teamName || '팀'} 멤버로 로그인하거나 비밀번호(PIN)를 입력해 주세요.`
                  : meta.accessMode === 'team'
                    ? `${meta.teamName || '승인된 팀'} 멤버만 열람할 수 있는 비공개 콘티입니다.`
                    : '인도자가 설정한 공유 비밀번호(PIN)를 입력하면 악보와 콘티가 바로 열립니다.'}
              </p>

              {shareState.pendingTeam && (
                <div className="gate-notice warn">
                  현재 <strong>{meta.teamName}</strong> 팀 가입 승인 대기 중입니다. 인도자가 승인하거나 PIN을 입력하면 열람할 수 있습니다.
                </div>
              )}

              {supportsPin && (
                <form className="gate-pin-form" onSubmit={handlePinSubmit}>
                  <label htmlFor="viewer-pin-input">
                    <KeyRound size={14} /> 열람 비밀번호 (PIN)
                  </label>
                  <div className="gate-pin-row">
                    <input
                      id="viewer-pin-input"
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder="비밀번호 4~6자리"
                      autoFocus
                    />
                    <button id="btn-unlock-pin" type="submit" className="btn-primary" disabled={unlocking || !pinInput.trim()}>
                      {unlocking ? <Loader2 size={16} className="spin" /> : '열기'}
                    </button>
                  </div>
                  {shareState.wrongPin && (
                    <p className="error-text">비밀번호가 일치하지 않습니다. 다시 확인해 주세요.</p>
                  )}
                </form>
              )}

              {supportsTeam && (
                <div className="gate-team-box">
                  <div className="gate-divider">
                    <span>{supportsPin ? '또는 팀 멤버 계정으로 바로 열람' : '팀 멤버 로그인'}</span>
                  </div>
                  <div className="gate-team-btns">
                    <button type="button" className="btn-secondary" onClick={onOpenAuthModal}>
                      <Users size={15} />
                      <span>{user ? `${user.name} (계정 변경)` : '팀원 로그인 / 회원가입'}</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {(onGoHome || onBackToEditor) && (
            <button type="button" className="gate-back-link" onClick={onGoHome || onBackToEditor}>
              <ArrowLeft size={14} /> {onGoHome ? '메인 화면으로 돌아가기' : '편집 화면으로 돌아가기'}
            </button>
          )}
        </div>
      </div>
    )
  }

  // ==================== AUTHORIZED FINISHED CONTI VIEWER ====================
  if (!activeConti) return null

  const unlockedBadge =
    shareId && shareState?.unlockedBy
      ? shareState.unlockedBy === 'team' || shareState.unlockedBy === 'leader'
        ? `${shareState.meta?.teamName || '팀'} 멤버 인증됨`
        : 'PIN 인증됨 (읽기 보호)'
      : '완성본 뷰어 미리보기'

  return (
    <div
      className={`viewer-shell ${stageDark ? 'stage-dark' : ''} ${focusMode && viewMode === 'sheet' ? 'focus-mode' : ''} ${
        pencilOpen && tool !== 'view' ? 'pencil-palm-lock' : ''
      }`}
    >
      {/* Slim Performance Topbar */}
      <header className="viewer-topbar no-print">
        <div className="viewer-top-left">
          {onGoHome && (
            <button
              id="btn-viewer-home"
              type="button"
              className="btn-secondary-sm"
              onClick={onGoHome}
              title="메인 화면으로 이동"
            >
              <Home size={15} />
              <span>홈</span>
            </button>
          )}
          {onBackToEditor && (
            <button
              id="btn-back-to-editor"
              type="button"
              className="btn-secondary-sm"
              onClick={onBackToEditor}
            >
              <ArrowLeft size={15} />
              <span>편집으로</span>
            </button>
          )}
          <div className="viewer-title-block">
            <div className="viewer-title-line">
              <h1>{activeConti.title}</h1>
              <span className="viewer-lock-badge">
                <ShieldCheck size={12} />
                {unlockedBadge}
              </span>
            </div>
            <span className="viewer-meta-sub">
              {activeConti.date || '날짜 미정'} · {activeConti.leader || '찬양팀'} · 총 {songs.length}곡
            </span>
          </div>
        </div>

        {/* Center Switch: Conti Overview vs Sheet Stand + Role View + Device Preview */}
        <div className="viewer-center-controls">
          <div className="viewer-mode-switcher" role="group" aria-label="표지/악보 전환">
            <button
              id="viewer-tab-overview"
              type="button"
              className={`vp-btn ${viewMode === 'overview' ? 'active' : ''}`}
              onClick={() => {
                setViewMode('overview')
                setFocusMode(false)
              }}
            >
              <LayoutList size={15} />
              <span>표지</span>
            </button>
            <button
              id="viewer-tab-sheet"
              type="button"
              className={`vp-btn ${viewMode === 'sheet' ? 'active' : ''}`}
              onClick={() => setViewMode('sheet')}
            >
              <BookOpen size={15} />
              <span>악보</span>
            </button>
          </div>

          {viewMode === 'sheet' && (
            <div className="viewer-role-switcher" role="group" aria-label="역할별 뷰 모드">
              <button
                id="btn-role-session"
                type="button"
                className={`vp-btn ${roleView === 'session' ? 'active' : ''}`}
                onClick={() => changeRoleView('session')}
                title="세션(연주자) 모드: A4 악보 + 코드 + 펜슬 필기"
              >
                <Music size={14} />
                <span>세션</span>
              </button>
              <button
                id="btn-role-vocal"
                type="button"
                className={`vp-btn ${roleView === 'vocal' ? 'active' : ''}`}
                onClick={() => changeRoleView('vocal')}
                title="보컬 모드: 큰 가사 + Key + BPM + 송폼"
              >
                <Mic2 size={14} />
                <span>보컬</span>
              </button>
              <button
                id="btn-role-broadcast"
                type="button"
                className={`vp-btn ${roleView === 'broadcast' ? 'active' : ''}`}
                onClick={() => changeRoleView('broadcast')}
                title="방송실 모드: 16:9 자막 슬라이드 송출 + 블랙화면"
              >
                <MonitorPlay size={14} />
                <span>방송실</span>
              </button>
            </div>
          )}

          {viewMode === 'sheet' && roleView === 'session' && (
            <div className="viewport-switcher viewer-device-switcher" role="group" aria-label="기기별 화면 확인">
              <button
                type="button"
                className={`vp-btn ${deviceView === 'auto' ? 'active' : ''}`}
                onClick={() => setDeviceView('auto')}
                title="현재 기기 자동 최적화"
              >
                <Monitor size={14} />
                <span>자동</span>
              </button>
              <button
                type="button"
                className={`vp-btn ${deviceView === 'ipad' ? 'active' : ''}`}
                onClick={() => setDeviceView('ipad')}
                title="패드 세로 최적화"
              >
                <Tablet size={14} />
                <span>패드</span>
              </button>
              <button
                type="button"
                className={`vp-btn ${deviceView === 'spread' ? 'active' : ''}`}
                onClick={() => setDeviceView('spread')}
                title="패드 2쪽 펼침"
              >
                <Columns2 size={14} />
                <span>2쪽</span>
              </button>
              <button
                type="button"
                className={`vp-btn ${deviceView === 'mobile' ? 'active' : ''}`}
                onClick={() => setDeviceView('mobile')}
                title="핸드폰 화면 최적화"
              >
                <Smartphone size={14} />
                <span>핸드폰</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Controls: Offline Ready, Leader Sync, Stage Tools, Pedal, Marks, Pencil, Dark Stage, A4 Print */}
        <div className="viewer-top-right">
          <button
            id="btn-viewer-offline-save"
            type="button"
            className={`viewer-toggle-chip ${!isOnline ? 'active-amber' : offlineState.ready ? 'on' : ''}`}
            onClick={handleCacheOffline}
            disabled={offlineState.saving}
            title={
              !isOnline
                ? '현재 오프라인 상태입니다. 기기에 저장된 콘티·악보로 예배를 진행 중입니다.'
                : offlineState.ready
                  ? `전곡(${offlineState.cached}/${offlineState.total}곡)이 이 기기에 오프라인 저장되었습니다. 와이파이가 꺼져도 악보가 열립니다.`
                  : '현재 콘티의 모든 악보를 이 기기에 오프라인 저장'
            }
          >
            {!isOnline ? (
              <CloudOff size={14} />
            ) : offlineState.ready ? (
              <Check size={14} />
            ) : (
              <Download size={14} />
            )}
            <span>
              {!isOnline
                ? '오프라인 중'
                : offlineState.saving
                  ? '저장 중...'
                  : offlineState.ready
                    ? '오프라인 ✓'
                    : '오프라인 저장'}
            </span>
          </button>

          <button
            id="btn-viewer-stage-sync"
            type="button"
            className={`viewer-toggle-chip ${stageSyncRole === 'leader' ? 'active-amber' : stageSyncRole === 'follow' ? 'on' : ''}`}
            onClick={() => setStageMenuOpen((v) => !v)}
            title="인도자가 곡을 넘기면 팀원 화면이 실시간으로 따라갑니다"
          >
            <Radio size={14} />
            <span>
              {stageSyncRole === 'leader'
                ? `송출 중 (${stageSyncPeers})`
                : stageSyncRole === 'follow'
                  ? `따라가기 (${stageSyncPeers})`
                  : '인도자 동기화'}
            </span>
          </button>

          <button
            id="btn-viewer-pedal"
            type="button"
            className={`viewer-toggle-chip ${pedalPrefs.enabled ? 'on' : ''}`}
            onClick={togglePedalEnabled}
            onContextMenu={(e) => {
              e.preventDefault()
              togglePedalSwapped()
            }}
            title="블루투스 페이지 터너(발판) 지원: ←/→, ↑/↓, PgUp/PgDn, Space/Enter (길게/우클릭: 좌우 반전)"
          >
            <Footprints size={14} />
            <span>{pedalPrefs.enabled ? (pedalPrefs.swapped ? '발판 ⇄' : '발판 ON') : '발판 OFF'}</span>
          </button>

          <button
            type="button"
            className={`viewer-toggle-chip ${showLeaderMarks ? 'on' : ''}`}
            onClick={() => setShowLeaderMarks((v) => !v)}
            title="인도자 공유 표시 보기/숨기기"
          >
            {showLeaderMarks ? <Eye size={14} /> : <EyeOff size={14} />}
            <span>인도자 표시</span>
          </button>

          <button
            id="btn-viewer-personal-pencil"
            type="button"
            className={`viewer-toggle-chip ${pencilOpen ? 'active-amber' : ''}`}
            onClick={() => {
              setPencilOpen((v) => {
                const next = !v
                setTool(next ? 'pen' : 'view')
                return next
              })
            }}
            title="내 기기에만 저장되는 개인 필기 펜슬 열기"
          >
            <PenTool size={14} />
            <span>내 필기</span>
          </button>

          <button
            type="button"
            className="icon-btn-subtle"
            onClick={toggleStageDark}
            title="무대 다크모드"
            aria-label="무대 다크모드"
          >
            {stageDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>

          <button
            id="btn-viewer-hide-menu"
            type="button"
            className="viewer-toggle-chip"
            onClick={() => {
              if (focusMode && (nativeFullscreen || runningStandalone || !canUseNativeFullscreen)) {
                setFocusMode(false)
              } else {
                enterFullScreenSheet()
              }
            }}
            title="브라우저 주소창과 모든 메뉴를 숨기고 악보만 전체화면으로 보기"
            aria-label="전체화면 악보 모드 전환"
          >
            {focusMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            <span>{focusMode ? '메뉴 보기' : '전체화면'}</span>
          </button>

          <button
            id="btn-viewer-print"
            type="button"
            className="btn-primary-sm"
            onClick={() => setPrintModalOpen(true)}
          >
            <Printer size={15} />
            <span>A4 출력</span>
          </button>
        </div>
      </header>

      {stageMenuOpen && (
        <div
          className="stage-sync-backdrop no-print"
          onClick={() => setStageMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="실시간 예배 동기화 선택"
        >
          <div className="stage-sync-popover" onClick={(e) => e.stopPropagation()}>
            <div className="stage-sync-pop-head">
              <span className="stage-sync-pop-title">실시간 예배 동기화</span>
              <button
                type="button"
                className="icon-btn-subtle"
                onClick={() => setStageMenuOpen(false)}
                aria-label="닫기"
              >
                <X size={16} />
              </button>
            </div>
            <button
              type="button"
              className={`stage-sync-opt ${stageSyncRole === 'leader' ? 'active' : ''}`}
              onClick={() => {
                setStageSyncRole('leader')
                setStageMenuOpen(false)
                setPageTurnToast('인도자 송출 시작 · 곡을 넘기면 팀원 화면도 이동합니다')
              }}
            >
              <strong>인도자 송출 (내가 넘기기)</strong>
              <span>내가 곡을 넘기면 팀원·방송실 화면이 함께 바뀝니다</span>
            </button>
            <button
              type="button"
              className={`stage-sync-opt ${stageSyncRole === 'follow' ? 'active' : ''}`}
              onClick={() => {
                setStageSyncRole('follow')
                setStageMenuOpen(false)
                setPageTurnToast('인도자 따라가기 켜짐 · 자동으로 곡이 넘어갑니다')
              }}
            >
              <strong>인도자 따라가기 (팀원)</strong>
              <span>인도자가 넘기는 곡과 사인을 실시간으로 따라갑니다</span>
            </button>
            {stageSyncRole !== 'off' && (
              <button
                type="button"
                className="stage-sync-opt is-off"
                onClick={() => {
                  setStageSyncRole('off')
                  setStageMenuOpen(false)
                  setPageTurnToast('실시간 동기화를 껐습니다')
                }}
              >
                <strong>동기화 끄기 (자유 보기)</strong>
              </button>
            )}
          </div>
        </div>
      )}

      {pageTurnToast && (
        <div className="viewer-turn-toast no-print" role="status" aria-live="polite">
          {pageTurnToast}
        </div>
      )}

      {stageCueBanner && (
        <div className="stage-cue-banner no-print" role="alert">
          <Radio size={15} />
          <strong>{stageCueBanner.cue}</strong>
          <span>({stageCueBanner.leaderName})</span>
        </div>
      )}

      {stageSyncRole === 'leader' && !focusMode && (
        <div className="stage-leader-cue-bar no-print" role="toolbar" aria-label="팀원에게 실시간 사인 보내기">
          <span className="stage-cue-label">
            <Radio size={12} /> 팀원 실시간 사인 ({stageSyncPeers}명 연결)
          </span>
          <div className="stage-cue-chips">
            {LIVE_STAGE_CUES.map((cue) => (
              <button key={cue} type="button" onClick={() => sendStageCue(cue)}>
                {cue}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Subtle corner controls when in pure full-screen sheet mode */}
      {focusMode && viewMode === 'sheet' && (
        <div className="focus-floating-controls no-print" role="group" aria-label="전체화면 제어">
          <button
            id="btn-focus-role-cycle"
            type="button"
            className="focus-corner-btn"
            onClick={() => {
              const next = roleView === 'session' ? 'vocal' : roleView === 'vocal' ? 'broadcast' : 'session'
              changeRoleView(next)
            }}
            title="역할별 뷰 전환 (세션 → 보컬 → 방송실)"
          >
            {roleView === 'vocal' ? (
              <Mic2 size={13} />
            ) : roleView === 'broadcast' ? (
              <MonitorPlay size={13} />
            ) : (
              <Music size={13} />
            )}
            <span>{roleView === 'vocal' ? '보컬' : roleView === 'broadcast' ? '방송실' : '세션'}</span>
          </button>
          {canUseNativeFullscreen && !nativeFullscreen && !runningStandalone && (
            <button
              id="btn-focus-enter-os-fs"
              type="button"
              className="focus-corner-btn is-accent"
              onClick={enterFullScreenSheet}
              title="사파리·크롬 주소창까지 모두 숨기는 진짜 전체화면"
            >
              <Maximize2 size={13} />
              <span>전체화면</span>
            </button>
          )}
          <button
            id="btn-focus-show-menu"
            type="button"
            className="focus-corner-btn"
            onClick={() => setFocusMode(false)}
            title="상단 메뉴 보기 (악보 중앙을 탭해도 열립니다)"
          >
            <SlidersHorizontal size={13} />
            <span>메뉴</span>
          </button>
          {(onBackToEditor || onGoHome) && (
            <button
              id="btn-focus-exit-viewer"
              type="button"
              className="focus-corner-btn is-exit"
              onClick={() => {
                exitNativeFullscreen()
                if (onBackToEditor) {
                  onBackToEditor()
                } else {
                  onGoHome?.()
                }
              }}
              title={onBackToEditor ? '이전 화면으로 돌아가기' : '홈으로 돌아가기'}
              aria-label={onBackToEditor ? '이전 화면으로 돌아가기' : '홈으로 돌아가기'}
            >
              <ArrowLeft size={13} />
              <span>돌아가기</span>
            </button>
          )}
        </div>
      )}

      {/* One-time gentle guidance for iPhone Safari (which restricts JS Fullscreen API on phones) */}
      {showIosPwaTip && !runningStandalone && !nativeFullscreen && (
        <div className="ios-pwa-fullscreen-tip no-print" role="status">
          <span>
            아이폰 사파리는 하단 <strong>공유(↑) → 홈 화면에 추가</strong>로 열면 주소창 없는 100% 전체화면 앱으로 보입니다.
          </span>
          <button
            type="button"
            className="ios-pwa-tip-close"
            onClick={() => setShowIosPwaTip(false)}
            aria-label="안내 닫기"
          >
            확인
          </button>
        </div>
      )}

      {/* MAIN VIEWER BODY */}
      {viewMode === 'overview' ? (
        <main className="viewer-overview-stage no-print">
          <div className="overview-container">
            <div className="overview-hero">
              <span className="overview-eyebrow">WORSHIP CONTI · READY TO PLAY</span>
              <h2>{activeConti.title}</h2>
              <div className="overview-meta-chips">
                <span>
                  <Calendar size={14} /> {activeConti.date || '날짜 미정'}
                </span>
                <span>
                  <User size={14} /> {activeConti.leader || '찬양팀'}
                </span>
                <span>총 {songs.length}곡 (A4 {songs.length}p)</span>
              </div>
              {activeConti.theme && <div className="overview-theme-box">주제: {activeConti.theme}</div>}
              {getCleanContiNotes(activeConti) && (
                <p className="overview-notes">{getCleanContiNotes(activeConti)}</p>
              )}
            </div>

            <div className="overview-song-grid">
              {songs.map((song, idx) => (
                <button
                  key={song.id}
                  type="button"
                  className={`overview-song-card ${idx === clampedIdx ? 'active' : ''}`}
                  onClick={() => {
                    setActiveSongIdx(idx)
                    enterFullScreenSheet()
                  }}
                >
                  <div className="ov-song-num">{String(idx + 1).padStart(2, '0')}</div>
                  <div className="ov-song-main">
                    <strong>{song.title}</strong>
                    <span className="ov-song-sub">
                      {song.artist || song.subtitle || '찬양 악보'} · {song.bpm || 76} BPM
                    </span>
                    {song.arrangement && <p className="ov-song-form">송폼: {song.arrangement}</p>}
                    {song.leaderNote && <p className="ov-song-note">{song.leaderNote}</p>}
                  </div>
                  <div className="ov-song-key">{song.key}</div>
                </button>
              ))}
            </div>
          </div>
        </main>
      ) : (
        <main
          className="viewer-sheet-stage no-print"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onClick={handleSheetDeskClick}
        >
          {/* Compact Song Strip */}
          {currentSong && !focusMode && (
            <div className="viewer-song-strip">
              <div className="stage-nav-group">
                <button
                  type="button"
                  className="stage-nav-btn"
                  disabled={clampedIdx <= 0}
                  onClick={goPrev}
                  aria-label="이전 곡"
                >
                  <ChevronLeft size={18} />
                </button>
                <select
                  className="viewer-song-jump"
                  value={clampedIdx}
                  onChange={(e) => setActiveSongIdx(Number(e.target.value))}
                  aria-label="곡 바로 이동"
                >
                  {songs.map((s, idx) => (
                    <option key={s.id} value={idx}>
                      {String(idx + 1).padStart(2, '0')}. {s.title} [{s.key}]
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="stage-nav-btn"
                  disabled={clampedIdx >= songs.length - 1}
                  onClick={goNext}
                  aria-label="다음 곡"
                >
                  <ChevronRight size={18} />
                </button>
              </div>

              {currentSong.leaderNote && (
                <div className="viewer-leader-cue">{currentSong.leaderNote}</div>
              )}

              <div className="viewer-right-mini">
                {currentSong.youtubeUrl && (
                  <button
                    id="btn-viewer-youtube"
                    type="button"
                    className={`viewer-yt-btn ${youtubeOpen ? 'active' : ''}`}
                    onClick={() => setYoutubeOpen((v) => !v)}
                    title="연결된 유튜브 레퍼런스 음원을 바로 재생합니다"
                  >
                    <CirclePlay size={13} />
                    <span>{youtubeOpen ? '영상 닫기' : '레퍼런스 듣기'}</span>
                  </button>
                )}
                <span className="viewer-key-tag">Key {currentSong.key}</span>
                <span className="viewer-bpm-tag">{currentSong.bpm || 76} BPM</span>
                {roleView === 'session' && (
                  <div className="zoom-cluster">
                    <button
                      type="button"
                      className="icon-btn-subtle"
                      onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.1).toFixed(2))))}
                      aria-label="축소"
                    >
                      <ZoomOut size={15} />
                    </button>
                    <button type="button" className="zoom-readout" onClick={() => setZoom(1)}>
                      {Math.round(zoom * 100)}%
                    </button>
                    <button
                      type="button"
                      className="icon-btn-subtle"
                      onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
                      aria-label="확대"
                    >
                      <ZoomIn size={15} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* In-App YouTube Reference Player for Team Members & Musicians */}
          {youtubeOpen && currentSong?.youtubeUrl && (
            <YoutubeReferenceBar
              song={currentSong}
              canEdit={false}
              onClose={() => setYoutubeOpen(false)}
            />
          )}

          {/* Optional Live Shared Note Save Toast */}
          {sharedNoteStatus && (
            <div className="viewer-shared-note-toast no-print" role="status">
              {sharedNoteStatus}
            </div>
          )}

          {/* Role-Specific View (Vocal / Broadcast) OR Crisp A4 Sheet Stand (Session) */}
          {roleView !== 'session' ? (
            <div className="stage-scroll-area role-stage-scroll">
              <ViewerRolePanel
                roleView={roleView}
                contiId={activeConti.id || shareId || 'default'}
                song={currentSong}
                nextSong={nextSong}
                songIndex={clampedIdx}
                totalSongs={songs.length}
                contiTitle={activeConti.title}
                contiDate={activeConti.date}
                onPrevSong={goPrev}
                onNextSong={goNext}
              />
            </div>
          ) : (
          <div className={`stage-scroll-area frame-${deviceView}`}>
            {currentSong && (
              <div
                className={`sheets-viewport ${deviceView === 'spread' ? 'is-spread' : ''}`}
                style={{ '--sheet-zoom': zoom }}
              >
                <div className={`sheets-pair ${deviceView === 'spread' ? 'spread-grid' : ''}`}>
                  <div className="a4-paper-frame">
                    <SheetMusicRenderer
                      song={currentSong}
                      songIndex={clampedIdx}
                      totalSongs={songs.length}
                      contiTitle={activeConti.title}
                      contiDate={activeConti.date}
                    />
                    <AnnotationCanvas
                      annotations={getMergedAnnotations(currentSong)}
                      activeLayer={canWriteShared ? activeLayer : 'personal'}
                      canWriteShared={canWriteShared}
                      onChangeActiveLayer={setActiveLayer}
                      showShared={showLeaderMarks}
                      showPersonal={showPersonalMarks}
                      tool={pencilOpen ? tool : 'view'}
                      penColor={penColor}
                      penWidth={penWidth}
                      highlighterColor={highlighterColor}
                      activeStamp={activeStamp}
                      palmRejection={palmRejection}
                      readOnly={!pencilOpen}
                      onAddStroke={(layer, stroke) =>
                        mutateLayerNotes(currentSong.id, layer, (l) => {
                          l.strokes.push(stroke)
                          return l
                        })
                      }
                      onAddStamp={(layer, stamp) =>
                        mutateLayerNotes(
                          currentSong.id,
                          layer,
                          (l) => {
                            l.stamps.push(stamp)
                            return l
                          },
                          { immediate: true }
                        )
                      }
                      onAddText={(layer, txt) =>
                        mutateLayerNotes(
                          currentSong.id,
                          layer,
                          (l) => {
                            l.texts.push(txt)
                            return l
                          },
                          { immediate: true }
                        )
                      }
                      onEraseAtPoint={(layer, pt) =>
                        mutateLayerNotes(currentSong.id, layer, (l) => eraseNearNormalizedPoint(l, pt))
                      }
                      onPointerTypeDetected={setLastPointerType}
                      onPencilActivity={handlePencilActivity}
                    />
                  </div>

                  {deviceView === 'spread' && nextSong && (
                    <div className="a4-paper-frame">
                      <SheetMusicRenderer
                        song={nextSong}
                        songIndex={clampedIdx + 1}
                        totalSongs={songs.length}
                        contiTitle={activeConti.title}
                        contiDate={activeConti.date}
                      />
                      <AnnotationCanvas
                        annotations={getMergedAnnotations(nextSong)}
                        activeLayer={canWriteShared ? activeLayer : 'personal'}
                        canWriteShared={canWriteShared}
                        onChangeActiveLayer={setActiveLayer}
                        showShared={showLeaderMarks}
                        showPersonal={showPersonalMarks}
                        tool={pencilOpen ? tool : 'view'}
                        penColor={penColor}
                        penWidth={penWidth}
                        highlighterColor={highlighterColor}
                        activeStamp={activeStamp}
                        palmRejection={palmRejection}
                        readOnly={!pencilOpen}
                        onAddStroke={(layer, stroke) =>
                          mutateLayerNotes(nextSong.id, layer, (l) => {
                            l.strokes.push(stroke)
                            return l
                          })
                        }
                        onAddStamp={(layer, stamp) =>
                          mutateLayerNotes(
                            nextSong.id,
                            layer,
                            (l) => {
                              l.stamps.push(stamp)
                              return l
                            },
                            { immediate: true }
                          )
                        }
                        onAddText={(layer, txt) =>
                          mutateLayerNotes(
                            nextSong.id,
                            layer,
                            (l) => {
                              l.texts.push(txt)
                              return l
                            },
                            { immediate: true }
                          )
                        }
                        onEraseAtPoint={(layer, pt) =>
                          mutateLayerNotes(nextSong.id, layer, (l) => eraseNearNormalizedPoint(l, pt))
                        }
                        onPointerTypeDetected={setLastPointerType}
                        onPencilActivity={handlePencilActivity}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          )}

          {/* Pencil Toolbar: Choose Team Shared vs Personal Only on every note */}
          {roleView === 'session' && pencilOpen && currentSong && (
            <PencilToolbar
              tool={tool}
              setTool={setTool}
              penColor={penColor}
              setPenColor={setPenColor}
              penWidth={penWidth}
              setPenWidth={setPenWidth}
              highlighterColor={highlighterColor}
              setHighlighterColor={setHighlighterColor}
              activeStamp={activeStamp}
              setActiveStamp={setActiveStamp}
              activeLayer={canWriteShared ? activeLayer : 'personal'}
              setActiveLayer={setActiveLayer}
              canWriteShared={canWriteShared}
              showShared={showLeaderMarks}
              setShowShared={setShowLeaderMarks}
              showPersonal={showPersonalMarks}
              setShowPersonal={setShowPersonalMarks}
              palmRejection={palmRejection}
              setPalmRejection={setPalmRejection}
              lastPointerType={lastPointerType}
              pencilShieldRef={pencilShieldRef}
              canUndo={Boolean(layerHistory[activeHistKey]?.past?.length)}
              canRedo={Boolean(layerHistory[activeHistKey]?.future?.length)}
              onUndo={handleUndoLayer}
              onRedo={handleRedoLayer}
              onClearLayer={() =>
                mutateLayerNotes(currentSong.id, activeLayer, () => emptyLayer(), { immediate: true })
              }
            />
          )}
        </main>
      )}

      {/* Mobile Bottom Quick Bar for Viewer */}
      {!focusMode && (
        <nav className="mobile-bottom-nav viewer-mobile-nav no-print" aria-label="뷰어 모바일 메뉴">
          <button
            type="button"
            className={`mobile-nav-btn ${viewMode === 'overview' ? 'active' : ''}`}
            onClick={() => setViewMode('overview')}
          >
            <LayoutList size={19} />
            <span>콘티표지</span>
          </button>
          <button
            type="button"
            className="mobile-nav-btn"
            disabled={clampedIdx <= 0}
            onClick={goPrev}
          >
            <ChevronLeft size={20} />
            <span>이전곡</span>
          </button>
          <button
            type="button"
            className={`mobile-nav-btn ${pencilOpen ? 'active' : ''}`}
            onClick={() => {
              setViewMode('sheet')
              setPencilOpen((v) => {
                const next = !v
                setTool(next ? 'pen' : 'view')
                return next
              })
            }}
          >
            <PenTool size={19} />
            <span>필기·노트</span>
          </button>
          <button
            type="button"
            className="mobile-nav-btn"
            disabled={clampedIdx >= songs.length - 1}
            onClick={goNext}
          >
            <ChevronRight size={20} />
            <span>다음곡</span>
          </button>
          <button type="button" className="mobile-nav-btn" onClick={() => setPrintModalOpen(true)}>
            <Printer size={19} />
            <span>A4출력</span>
          </button>
        </nav>
      )}

      {/* Built-in Viral Banner for Shared Conti Link Recipients (never shown in focus/fullscreen mode) */}
      {shareId && !focusMode && !viralBannerDismissed && (
        <aside id="viewer-viral-banner" className="viewer-viral-banner no-print" aria-label="워십북 안내">
          <div className="viewer-viral-text">
            <strong>워십북 (Worship-Book)</strong>
            <span>공유받은 이 콘티는 무료로 열람 중입니다. 우리 팀도 3일 무료 체험해 보세요.</span>
          </div>
          <div className="viewer-viral-actions">
            <button
              id="btn-viral-try-free"
              type="button"
              className="viewer-viral-cta"
              onClick={() => onGoHome?.()}
            >
              3일 무료 체험
            </button>
            <button
              type="button"
              className="viewer-viral-close"
              onClick={() => {
                setViralBannerDismissed(true)
                try {
                  window.sessionStorage.setItem('wb_viral_banner_hidden', '1')
                } catch {
                  // ignore storage errors
                }
              }}
              aria-label="배너 닫기"
            >
              <X size={14} />
            </button>
          </div>
        </aside>
      )}

      {/* A4 Print Modal & Print Document */}
      <PrintSettingsModal
        isOpen={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        conti={printableConti}
        activeSong={printableConti?.songs?.[clampedIdx]}
        printOptions={printOptions}
        setPrintOptions={setPrintOptions}
        onExecutePrint={() => {
          setPrintModalOpen(false)
          setTimeout(() => window.print(), 120)
        }}
      />
      <PrintDocument
        conti={printableConti}
        activeSongId={printableConti?.songs?.[clampedIdx]?.id}
        printOptions={printOptions}
      />
    </div>
  )
}

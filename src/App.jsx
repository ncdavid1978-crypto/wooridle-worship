import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Crop,
  Eye,
  Home,
  ListMusic,
  Loader2,
  Maximize2,
  Menu,
  Monitor,
  Moon,
  Plus,
  Printer,
  RotateCcw,
  Share2,
  Smartphone,
  Sparkles,
  Sun,
  Tablet,
  Undo2,
  Users,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import AnnotationCanvas, { eraseNearNormalizedPoint } from './components/AnnotationCanvas'
import ContiSidebar from './components/ContiSidebar'
import HomePage from './components/HomePage'
import MobileBottomNav from './components/MobileBottomNav'
import PencilToolbar, { WORSHIP_STAMPS } from './components/PencilToolbar'
import { PrintDocument, PrintSettingsModal } from './components/PrintView'
import SearchAddSongModal from './components/SearchAddSongModal'
import ShareModal from './components/ShareModal'
import SheetMusicRenderer from './components/SheetMusicRenderer'
import SongFormEditor from './components/SongFormEditor'
import TeamAuthModal from './components/TeamAuthModal'
import ViewerPage from './components/ViewerPage'
import { convertSheetImageToDigital } from './utils/aiSheetApi'
import {
  clearCachedAuth,
  fetchCurrentAuth,
  isSupabaseConfigured,
  readCachedAuth,
  subscribeAuthState,
  writeCachedAuth,
} from './utils/authApi'
import { enterNativeFullscreen, exitNativeFullscreen } from './utils/fullscreen'
import { REMASTER_PRESETS } from './utils/sheetRemaster'
import {
  decodeCompactPayload,
  deleteContiFromCloud,
  fetchSharedConti,
  loadContisFromCloud,
  loadContisFromLocal,
  saveContisToCloud,
  saveContisToLocal,
} from './utils/storage'
import { MUSICAL_KEYS } from './utils/transpose'

function emptyLayer() {
  return { strokes: [], stamps: [], texts: [] }
}

function cloneAnnotations(ann) {
  return JSON.parse(
    JSON.stringify(
      ann || {
        shared: emptyLayer(),
        personal: emptyLayer(),
      }
    )
  )
}

function readInitialViewParam() {
  try {
    const params = new URLSearchParams(window.location.search)
    return params.get('view') || null
  } catch {
    return null
  }
}

export default function App() {
  const [contis, setContis] = useState(() => loadContisFromLocal())
  const [activeContiId, setActiveContiId] = useState(() => loadContisFromLocal()[0]?.id || '')
  const [activeSongId, setActiveSongId] = useState(() => loadContisFromLocal()[0]?.songs?.[0]?.id || '')
  const [sharedNotice, setSharedNotice] = useState('')

  // Hybrid Auth & Multi-Team State (hydrated synchronously from localStorage cache for zero-flicker reload)
  const [user, setUser] = useState(() => readCachedAuth().user)
  const [teams, setTeams] = useState(() => readCachedAuth().teams)
  const [activeTeamId, setActiveTeamId] = useState(() => readCachedAuth().teams?.[0]?.id || '')
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(() => {
    try {
      return (window.location.hash || '').includes('type=recovery')
    } catch {
      return false
    }
  })
  const [teamModalOpen, setTeamModalOpen] = useState(() => {
    try {
      return (window.location.hash || '').includes('type=recovery')
    } catch {
      return false
    }
  })

  // App Page Mode: Main Home Menu vs Editor Studio vs Dedicated Finished Conti Viewer (?view=<id> or Preview)
  const [activePage, setActivePage] = useState('home')
  const [viewerShareId, setViewerShareId] = useState(() => readInitialViewParam())
  const [isPreviewViewer, setIsPreviewViewer] = useState(false)

  // Viewport & Display Optimization Modes
  const [displayMode, setDisplayMode] = useState('auto')
  const [stageDark, setStageDark] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false)
  const [remasterPanelOpen, setRemasterPanelOpen] = useState(true)
  const [convertingSheet, setConvertingSheet] = useState(false)
  const [editChordsMode, setEditChordsMode] = useState(false)
  const [chordChartEditOpen, setChordChartEditOpen] = useState(false)
  const [vectorEditOpen, setVectorEditOpen] = useState(false)
  const [songFormPanelOpen, setSongFormPanelOpen] = useState(false)

  // Apple Pencil / Annotation State
  const [tool, setTool] = useState('view')
  const [penColor, setPenColor] = useState('#DC2626')
  const [penWidth, setPenWidth] = useState(0.0036)
  const [highlighterColor, setHighlighterColor] = useState('#FDE047')
  const [activeStamp, setActiveStamp] = useState(WORSHIP_STAMPS[3])
  const [activeLayer, setActiveLayer] = useState('shared')
  const [showShared, setShowShared] = useState(true)
  const [showPersonal, setShowPersonal] = useState(true)
  const [palmRejection, setPalmRejection] = useState(false)
  const [lastPointerType, setLastPointerType] = useState('')
  const [historyMap, setHistoryMap] = useState({})

  // Modals
  const [searchModalOpen, setSearchModalOpen] = useState(false)
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [printOptions, setPrintOptions] = useState({
    scope: 'all',
    includeCover: true,
    includeSharedMarks: true,
    includePersonalMarks: true,
  })

  const touchStartRef = useRef(null)
  const authVersionRef = useRef(0)
  const pencilShieldRef = useRef({ active: false, lastUpAt: 0 })
  const handlePencilActivity = useCallback((isActive) => {
    pencilShieldRef.current.active = isActive
    if (!isActive) pencilShieldRef.current.lastUpAt = Date.now()
  }, [])

  // Load current signed-in leader/member session & teams + subscribe to Supabase Auth changes
  useEffect(() => {
    const reqVer = authVersionRef.current
    fetchCurrentAuth()
      .then((data) => {
        if (reqVer !== authVersionRef.current) return
        if (data?.user) {
          setUser(data.user)
          setTeams(data.teams || [])
          if (data.teams?.[0]?.id) setActiveTeamId((prev) => prev || data.teams[0].id)
        } else {
          setUser(null)
          setTeams([])
          setActiveTeamId('')
        }
      })
      .catch(() => {})

    const unsubscribe = subscribeAuthState(
      (nextUser, nextTeams) => {
        authVersionRef.current += 1
        setUser(nextUser)
        setTeams(nextTeams || [])
        if (nextTeams?.[0]?.id) setActiveTeamId((prev) => prev || nextTeams[0].id)
        if (!nextUser) setActiveTeamId('')
      },
      () => {
        setPasswordRecoveryMode(true)
        setTeamModalOpen(true)
      }
    )
    return unsubscribe
  }, [])

  // Load user's cloud contis when signed in to Supabase
  useEffect(() => {
    if (!isSupabaseConfigured || !user?.id) return
    loadContisFromCloud(user.id)
      .then((cloudContis) => {
        if (cloudContis && cloudContis.length > 0) {
          setContis(cloudContis)
          setActiveContiId(cloudContis[0].id)
          setActiveSongId(cloudContis[0].songs?.[0]?.id || '')
        }
      })
      .catch(() => {})
  }, [user?.id])

  // Handle browser back/forward between ?view=<id> and Editor
  useEffect(() => {
    const onPopState = () => {
      const nextView = readInitialViewParam()
      setViewerShareId(nextView)
      if (!nextView) setIsPreviewViewer(false)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  // Persist contis locally (and debounced to Supabase Cloud when signed in)
  useEffect(() => {
    saveContisToLocal(contis)
    if (!isSupabaseConfigured || !user?.id) return
    const timer = setTimeout(() => {
      saveContisToCloud(user.id, contis).catch(() => {})
    }, 700)
    return () => clearTimeout(timer)
  }, [contis, user?.id])

  // Support legacy ?share=<id> or #share= links
  useEffect(() => {
    if (viewerShareId) return
    const hash = window.location.hash || ''
    if (hash.startsWith('#share=')) {
      try {
        const sharedConti = decodeCompactPayload(hash.slice('#share='.length))
        const importedId = `shared-hash-${Date.now().toString(36)}`
        const normalized = { ...sharedConti, id: importedId }
        setContis((prev) => [normalized, ...prev])
        setActiveContiId(importedId)
        setActiveSongId(normalized.songs?.[0]?.id || '')
        setIsPreviewViewer(true)
      } catch {
        setSharedNotice('공유 링크를 해석하지 못해 로컬 콘티를 표시합니다.')
      }
      return
    }

    const params = new URLSearchParams(window.location.search)
    const legacyShareId = params.get('share')
    if (!legacyShareId) return

    // Redirect legacy ?share= to the dedicated Viewer Page
    setViewerShareId(legacyShareId)
    fetchSharedConti(legacyShareId).catch(() => {})
  }, [viewerShareId])

  const activeConti = useMemo(
    () => contis.find((c) => c.id === activeContiId) || contis[0],
    [contis, activeContiId]
  )

  const activeSongIndex = useMemo(() => {
    if (!activeConti?.songs?.length) return -1
    const idx = activeConti.songs.findIndex((s) => s.id === activeSongId)
    return idx >= 0 ? idx : 0
  }, [activeConti, activeSongId])

  const activeSong = activeSongIndex >= 0 ? activeConti.songs[activeSongIndex] : null
  const nextSong =
    activeSongIndex >= 0 && activeConti?.songs?.[activeSongIndex + 1]
      ? activeConti.songs[activeSongIndex + 1]
      : null

  useEffect(() => {
    if (activeConti && activeConti.songs.length > 0) {
      const exists = activeConti.songs.some((s) => s.id === activeSongId)
      if (!exists) setActiveSongId(activeConti.songs[0].id)
    }
  }, [activeConti, activeSongId])

  const handleAuthChange = (nextUser, nextTeams) => {
    authVersionRef.current += 1
    setUser(nextUser)
    setTeams(nextTeams || [])
    if (nextUser) {
      writeCachedAuth(nextUser, nextTeams || [])
    } else {
      clearCachedAuth()
    }
    if (nextTeams?.length && !nextTeams.some((t) => t.id === activeTeamId)) {
      setActiveTeamId(nextTeams[0].id)
    } else if (!nextTeams?.length) {
      setActiveTeamId('')
    }
  }

  const openPreviewViewer = () => {
    enterNativeFullscreen()
    setIsPreviewViewer(true)
  }

  const openSharedViewer = (shareId) => {
    enterNativeFullscreen()
    setViewerShareId(shareId)
    setIsPreviewViewer(false)
    const nextUrl = `${window.location.pathname}?view=${encodeURIComponent(shareId)}`
    window.history.pushState({}, '', nextUrl)
  }

  const goHome = () => {
    exitNativeFullscreen()
    setViewerShareId(null)
    setIsPreviewViewer(false)
    setSidebarOpenMobile(false)
    setActivePage('home')
    if (window.location.search || window.location.hash) {
      window.history.pushState({}, '', window.location.pathname)
    }
  }

  const backToEditor = () => {
    exitNativeFullscreen()
    setViewerShareId(null)
    setIsPreviewViewer(false)
    setActivePage('editor')
    if (window.location.search || window.location.hash) {
      window.history.pushState({}, '', window.location.pathname)
    }
  }

  const handleSelectContiAndOpen = (contiId, target = 'editor') => {
    setActiveContiId(contiId)
    const found = contis.find((c) => c.id === contiId)
    setActiveSongId(found?.songs?.[0]?.id || '')
    if (target === 'viewer') {
      openPreviewViewer()
    } else {
      setActivePage('editor')
    }
  }

  const handleDeleteConti = (contiId) => {
    setContis((prev) => {
      const next = prev.filter((c) => c.id !== contiId)
      if (activeContiId === contiId) {
        setActiveContiId(next[0]?.id || '')
        setActiveSongId(next[0]?.songs?.[0]?.id || '')
      }
      return next
    })
    if (isSupabaseConfigured && user?.id) {
      deleteContiFromCloud(user.id, contiId).catch(() => {})
    }
  }

  const updateActiveConti = useCallback(
    (updater) => {
      if (!activeConti) return
      setContis((prev) =>
        prev.map((c) =>
          c.id === activeConti.id ? (typeof updater === 'function' ? updater(c) : { ...c, ...updater }) : c
        )
      )
    },
    [activeConti]
  )

  const handleCreateConti = () => {
    const today = new Date().toISOString().slice(0, 10)
    const newConti = {
      id: `conti-${Date.now()}`,
      title: '새 예배 찬양 콘티',
      date: today,
      leader: user?.name || '찬양 인도자',
      theme: '',
      notes: '',
      songs: [],
    }
    setContis((prev) => [newConti, ...prev])
    setActiveContiId(newConti.id)
    setActiveSongId('')
    setActivePage('editor')
    setSearchModalOpen(true)
  }

  const updateSongById = useCallback((songId, patch) => {
    setContis((prev) =>
      prev.map((c) => {
        if (!c.songs?.some((s) => s.id === songId)) return c
        return {
          ...c,
          songs: c.songs.map((s) => (s.id === songId ? { ...s, ...patch } : s)),
        }
      })
    )
  }, [])

  const [convertFeedback, setConvertFeedback] = useState(null) // { songId, type: 'loading' | 'success' | 'error', message }

  const analyzeSheetSong = useCallback(
    async (targetSong) => {
      if (!targetSong) return
      const sourceUrl = targetSong.originalImageUrl || targetSong.imageUrl || ''
      if (!sourceUrl) return

      setConvertingSheet(true)
      setEditChordsMode(false)
      setConvertFeedback({
        songId: targetSong.id,
        type: 'loading',
        message: 'AI가 악보를 5선 디지털 악보(오선·코드·가사·송폼)로 변환하고 있습니다...',
      })
      try {
        const converted = await convertSheetImageToDigital({
          imageDataUrl: String(sourceUrl).startsWith('data:') ? sourceUrl : '',
          imageUrl: String(sourceUrl).startsWith('data:') ? '' : sourceUrl,
          fallbackImageUrl: targetSong.originalFallbackImageUrl || targetSong.fallbackImageUrl || '',
          titleHint: targetSong.title || '',
          keyHint: targetSong.key || '',
        })

        updateSongById(targetSong.id, {
          ...converted,
          title: converted.title || targetSong.title,
          arrangement: converted.arrangement || targetSong.arrangement || '',
          showSectionMarkers: true,
          imageUrl: sourceUrl,
          originalImageUrl: sourceUrl,
          originalFallbackImageUrl: targetSong.originalFallbackImageUrl || targetSong.fallbackImageUrl || null,
        })

        const sysCount = converted.sections?.length || 0
        const secCount = converted.sectionMarkers?.length || 0
        const boxCount = converted.chordBoxes?.length || 0
        const summaryParts = []
        if (sysCount > 0) summaryParts.push(`디지털 5선 악보 ${sysCount}단`)
        if (secCount > 0) summaryParts.push(`구간 ${secCount}개`)
        if (boxCount > 0) summaryParts.push(`코드 ${boxCount}개`)
        if (converted.arrangement) summaryParts.push('송폼 자동 완성')
        setConvertFeedback({
          songId: targetSong.id,
          type: 'success',
          message:
            sysCount > 0
              ? `디지털 5선 악보 변환 완료! (${summaryParts.join(' · ')}) — 상단 Key를 바꾸면 조표·코드·음표가 함께 이조됩니다.`
              : summaryParts.length > 0
                ? `AI 분석 완료! ${summaryParts.join(' · ')} — 상단에서 코드·가사 보기 또는 Key 이조를 바로 사용할 수 있습니다.`
                : 'AI 변환 완료! 상단에서 디지털 악보와 원본 악보를 자유롭게 전환할 수 있습니다.',
        })
      } catch (err) {
        setConvertFeedback({
          songId: targetSong.id,
          type: 'error',
          message: err.message || '디지털 악보 변환에 실패했습니다.',
        })
      } finally {
        setConvertingSheet(false)
      }
    },
    [updateSongById]
  )

  const handleAddSong = (song, options = {}) => {
    updateActiveConti((c) => ({ ...c, songs: [...c.songs, song] }))
    setActiveSongId(song.id)
    setActivePage('editor')
    if (options?.autoAnalyze && (song.sheetType === 'image' || song.sheetType === 'smart-image')) {
      setTimeout(() => {
        analyzeSheetSong(song)
      }, 60)
    }
  }

  const handleAddSongs = (songs) => {
    if (!songs || songs.length === 0) return
    updateActiveConti((c) => ({ ...c, songs: [...c.songs, ...songs] }))
    setActiveSongId(songs[0].id)
    setActivePage('editor')
  }

  const handleUpdateSong = (songId, patch) => {
    updateActiveConti((c) => ({
      ...c,
      songs: c.songs.map((s) => (s.id === songId ? { ...s, ...patch } : s)),
    }))
  }

  const handleConvertActiveSongToDigital = async () => {
    if (!activeSong || convertingSheet) return
    await analyzeSheetSong(activeSong)
  }

  const handleRevertDigitalToImage = () => {
    const imgSrc = activeSong?.originalImageUrl || activeSong?.imageUrl
    if (!imgSrc) return
    setChordChartEditOpen(false)
    handleUpdateSong(activeSong.id, {
      sheetType:
        activeSong?.chordBoxes?.length || activeSong?.sectionMarkers?.length ? 'smart-image' : 'image',
      imageUrl: imgSrc,
      fallbackImageUrl: activeSong.originalFallbackImageUrl || activeSong.fallbackImageUrl || null,
    })
  }

  const handleMoveSong = (fromIdx, toIdx) => {
    updateActiveConti((c) => {
      if (toIdx < 0 || toIdx >= c.songs.length) return c
      const next = [...c.songs]
      const [moved] = next.splice(fromIdx, 1)
      next.splice(toIdx, 0, moved)
      return { ...c, songs: next }
    })
  }

  const handleDeleteSong = (songId) => {
    updateActiveConti((c) => ({
      ...c,
      songs: c.songs.filter((s) => s.id !== songId),
    }))
  }

  const handleImportConti = (imported) => {
    const newId = `conti-imp-${Date.now()}`
    const normalized = { ...imported, id: newId }
    setContis((prev) => [normalized, ...prev])
    setActiveContiId(newId)
    setActiveSongId(normalized.songs?.[0]?.id || '')
    setActivePage('editor')
  }

  const mutateSongAnnotations = useCallback(
    (songId, mutator) => {
      if (!songId || !activeConti) return
      const target = activeConti.songs.find((s) => s.id === songId)
      if (!target) return

      const prevSnapshot = cloneAnnotations(target.annotations)
      const nextSnapshot = mutator(cloneAnnotations(target.annotations))

      setHistoryMap((h) => {
        const entry = h[songId] || { past: [], future: [] }
        return {
          ...h,
          [songId]: { past: [...entry.past.slice(-29), prevSnapshot], future: [] },
        }
      })

      updateActiveConti((c) => ({
        ...c,
        songs: c.songs.map((s) => (s.id === songId ? { ...s, annotations: nextSnapshot } : s)),
      }))
    },
    [activeConti, updateActiveConti]
  )

  const handleAddStroke = useCallback(
    (songId, layer, stroke) => {
      mutateSongAnnotations(songId, (ann) => {
        ann[layer] = ann[layer] || emptyLayer()
        ann[layer].strokes.push(stroke)
        return ann
      })
    },
    [mutateSongAnnotations]
  )

  const handleAddStamp = useCallback(
    (songId, layer, stamp) => {
      mutateSongAnnotations(songId, (ann) => {
        ann[layer] = ann[layer] || emptyLayer()
        ann[layer].stamps.push(stamp)
        return ann
      })
    },
    [mutateSongAnnotations]
  )

  const handleAddText = useCallback(
    (songId, layer, textNote) => {
      mutateSongAnnotations(songId, (ann) => {
        ann[layer] = ann[layer] || emptyLayer()
        ann[layer].texts.push(textNote)
        return ann
      })
    },
    [mutateSongAnnotations]
  )

  const handleEraseAtPoint = useCallback(
    (songId, layer, pt) => {
      if (!songId || !activeConti) return
      const target = activeConti.songs.find((s) => s.id === songId)
      if (!target) return
      const layerData = target.annotations?.[layer] || emptyLayer()
      const nextLayer = eraseNearNormalizedPoint(layerData, pt)
      const changed =
        nextLayer.strokes.length !== layerData.strokes.length ||
        nextLayer.stamps.length !== layerData.stamps.length ||
        nextLayer.texts.length !== layerData.texts.length

      if (!changed) return
      mutateSongAnnotations(songId, (ann) => {
        ann[layer] = nextLayer
        return ann
      })
    },
    [activeConti, mutateSongAnnotations]
  )

  const handleUndo = useCallback(() => {
    if (!activeSong) return
    const entry = historyMap[activeSong.id]
    if (!entry || entry.past.length === 0) return

    const previous = entry.past[entry.past.length - 1]
    const current = cloneAnnotations(activeSong.annotations)

    setHistoryMap((h) => ({
      ...h,
      [activeSong.id]: {
        past: entry.past.slice(0, -1),
        future: [current, ...entry.future.slice(0, 29)],
      },
    }))

    updateActiveConti((c) => ({
      ...c,
      songs: c.songs.map((s) => (s.id === activeSong.id ? { ...s, annotations: previous } : s)),
    }))
  }, [activeSong, historyMap, updateActiveConti])

  const handleRedo = useCallback(() => {
    if (!activeSong) return
    const entry = historyMap[activeSong.id]
    if (!entry || entry.future.length === 0) return

    const next = entry.future[0]
    const current = cloneAnnotations(activeSong.annotations)

    setHistoryMap((h) => ({
      ...h,
      [activeSong.id]: {
        past: [...entry.past.slice(-29), current],
        future: entry.future.slice(1),
      },
    }))

    updateActiveConti((c) => ({
      ...c,
      songs: c.songs.map((s) => (s.id === activeSong.id ? { ...s, annotations: next } : s)),
    }))
  }, [activeSong, historyMap, updateActiveConti])

  const handleClearLayer = () => {
    if (!activeSong) return
    mutateSongAnnotations(activeSong.id, (ann) => {
      ann[activeLayer] = emptyLayer()
      return ann
    })
  }

  const goPrevSong = useCallback(() => {
    if (!activeConti || activeSongIndex <= 0) return
    setActiveSongId(activeConti.songs[activeSongIndex - 1].id)
  }, [activeConti, activeSongIndex])

  const goNextSong = useCallback(() => {
    if (!activeConti || activeSongIndex >= activeConti.songs.length - 1) return
    setActiveSongId(activeConti.songs[activeSongIndex + 1].id)
  }, [activeConti, activeSongIndex])

  useEffect(() => {
    if (viewerShareId || isPreviewViewer || activePage !== 'editor') return
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) handleRedo()
        else handleUndo()
      } else if (e.key === 'ArrowLeft') {
        goPrevSong()
      } else if (e.key === 'ArrowRight') {
        goNextSong()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [viewerShareId, isPreviewViewer, activePage, handleUndo, handleRedo, goPrevSong, goNextSong])

  const handleExecutePrint = () => {
    setPrintModalOpen(false)
    setTimeout(() => window.print(), 120)
  }

  const handleStageTouchStart = (e) => {
    if (tool !== 'view') return
    if (e.touches.length !== 1) return
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }

  const handleStageTouchEnd = (e) => {
    if (!touchStartRef.current) return
    const touch = e.changedTouches[0]
    const dx = touch.clientX - touchStartRef.current.x
    const dy = touch.clientY - touchStartRef.current.y
    touchStartRef.current = null
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) goNextSong()
      else goPrevSong()
    }
  }

  // ==================== DEDICATED FINISHED CONTI VIEWER PAGE ====================
  if (viewerShareId || isPreviewViewer) {
    return (
      <>
        <ViewerPage
          shareId={viewerShareId}
          previewConti={isPreviewViewer ? activeConti : null}
          initialSongIndex={activeSongIndex >= 0 ? activeSongIndex : 0}
          user={user}
          onAuthChange={handleAuthChange}
          onOpenAuthModal={() => setTeamModalOpen(true)}
          onGoHome={goHome}
          onBackToEditor={backToEditor}
        />
        <TeamAuthModal
          isOpen={teamModalOpen}
          onClose={() => setTeamModalOpen(false)}
          user={user}
          teams={teams}
          activeTeamId={activeTeamId}
          onSelectTeam={setActiveTeamId}
          onAuthChange={handleAuthChange}
          passwordRecoveryMode={passwordRecoveryMode}
          onPasswordRecoveryDone={() => setPasswordRecoveryMode(false)}
        />
      </>
    )
  }

  const activeTeam = teams.find((t) => t.id === activeTeamId) || teams[0] || null
  const pendingCount = activeTeam?.members?.filter((m) => m.status === 'pending').length || 0
  const songHistory = activeSong ? historyMap[activeSong.id] : null
  const canUndo = Boolean(songHistory?.past?.length)
  const canRedo = Boolean(songHistory?.future?.length)

  const sharedOverlays = (
    <>
      <SearchAddSongModal
        isOpen={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        onAddSong={handleAddSong}
        onAddSongs={handleAddSongs}
      />
      <ShareModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        conti={activeConti}
        user={user}
        teams={teams}
        activeTeamId={activeTeamId}
        onOpenTeamModal={() => setTeamModalOpen(true)}
        onOpenViewerPreview={openSharedViewer}
        onImportConti={handleImportConti}
      />
      <TeamAuthModal
        isOpen={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        user={user}
        teams={teams}
        activeTeamId={activeTeamId}
        onSelectTeam={setActiveTeamId}
        onAuthChange={handleAuthChange}
        passwordRecoveryMode={passwordRecoveryMode}
        onPasswordRecoveryDone={() => setPasswordRecoveryMode(false)}
      />
      <PrintSettingsModal
        isOpen={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        conti={activeConti}
        activeSong={activeSong}
        printOptions={printOptions}
        setPrintOptions={setPrintOptions}
        onExecutePrint={handleExecutePrint}
      />
      <PrintDocument conti={activeConti} activeSongId={activeSong?.id} printOptions={printOptions} />
    </>
  )

  // ==================== APP MAIN HOME MENU PAGE ====================
  if (activePage === 'home') {
    return (
      <>
        <HomePage
          contis={contis}
          activeConti={activeConti}
          user={user}
          activeTeam={activeTeam}
          pendingCount={pendingCount}
          stageDark={stageDark}
          onToggleStageDark={() => setStageDark((d) => !d)}
          onOpenEditor={() => setActivePage('editor')}
          onOpenViewer={openPreviewViewer}
          onOpenSearch={() => setSearchModalOpen(true)}
          onOpenShare={() => setShareModalOpen(true)}
          onOpenPrint={() => setPrintModalOpen(true)}
          onOpenTeam={() => setTeamModalOpen(true)}
          onCreateConti={handleCreateConti}
          onDeleteConti={handleDeleteConti}
          onSelectContiAndOpen={handleSelectContiAndOpen}
        />
        {sharedOverlays}
      </>
    )
  }

  // ==================== WORSHIP LEADER EDITOR STUDIO ====================
  return (
    <div className={`app-shell ${stageDark ? 'stage-dark' : ''} mode-${displayMode} ${tool !== 'view' ? 'pencil-palm-lock' : ''}`}>
      {/* Top Studio Header Bar */}
      <header className="app-topbar no-print">
        <div className="topbar-left">
          <button
            type="button"
            className="icon-btn-subtle mobile-menu-trigger"
            onClick={() => setSidebarOpenMobile((v) => !v)}
            aria-label="콘티 목록 열기"
          >
            <Menu size={20} />
          </button>
          <button
            id="btn-editor-home"
            type="button"
            className="btn-home-nav"
            onClick={goHome}
            title="메인 화면(홈)으로 돌아가기"
          >
            <Home size={15} />
            <span>홈</span>
          </button>
          <button
            type="button"
            className="brand-lockup brand-lockup-btn"
            onClick={goHome}
            title="메인 화면(홈)으로 돌아가기"
          >
            <span className="brand-mark" aria-hidden="true">
              <BookOpen size={17} />
            </span>
            <div className="brand-text">
              <h1>Wooridle Worship</h1>
              <span>인도자 편집 스튜디오</span>
            </div>
          </button>

          <button
            id="btn-topbar-team"
            type="button"
            className={`team-account-pill ${user ? 'signed' : ''}`}
            onClick={() => setTeamModalOpen(true)}
            title="인도자 로그인 및 찬양팀 멤버 권한 관리"
          >
            <Users size={14} />
            <span>{user ? activeTeam?.name || user.name : '인도자 · 팀 관리'}</span>
            {pendingCount > 0 && <em className="pending-dot">{pendingCount}</em>}
          </button>
        </div>

        {/* Display Optimization Mode Switcher */}
        <div className="viewport-switcher" role="group" aria-label="화면 최적화 모드">
          <button
            id="mode-auto"
            type="button"
            className={`vp-btn ${displayMode === 'auto' ? 'active' : ''}`}
            onClick={() => {
              setDisplayMode('auto')
              setZoom(1)
            }}
          >
            <Monitor size={15} />
            <span>자동</span>
          </button>
          <button
            id="mode-ipad"
            type="button"
            className={`vp-btn ${displayMode === 'ipad' ? 'active' : ''}`}
            onClick={() => {
              setDisplayMode('ipad')
              setZoom(1)
            }}
          >
            <Tablet size={15} />
            <span>패드</span>
          </button>
          <button
            id="mode-spread"
            type="button"
            className={`vp-btn ${displayMode === 'spread' ? 'active' : ''}`}
            onClick={() => {
              setDisplayMode('spread')
              setZoom(1)
            }}
          >
            <Columns2 size={15} />
            <span>2쪽 펼침</span>
          </button>
          <button
            id="mode-mobile"
            type="button"
            className={`vp-btn ${displayMode === 'mobile' ? 'active' : ''}`}
            onClick={() => {
              setDisplayMode('mobile')
              setZoom(1)
            }}
          >
            <Smartphone size={15} />
            <span>핸드폰</span>
          </button>
        </div>

        {/* Right Primary Actions */}
        <div className="topbar-right">
          <div className="zoom-cluster">
            <button
              type="button"
              className="icon-btn-subtle"
              onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
              aria-label="축소"
            >
              <ZoomOut size={16} />
            </button>
            <button type="button" className="zoom-readout" onClick={() => setZoom(1)}>
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="icon-btn-subtle"
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2))))}
              aria-label="확대"
            >
              <ZoomIn size={16} />
            </button>
          </div>

          <button
            type="button"
            className="icon-btn-subtle"
            onClick={() => setStageDark((d) => !d)}
            title="무대 다크모드 전환"
            aria-label="무대 다크모드 전환"
          >
            {stageDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>

          <button
            id="btn-topbar-viewer"
            type="button"
            className="btn-viewer-launch"
            onClick={openPreviewViewer}
            title="완성된 콘티를 각 기기용 전용 뷰어 페이지로 바로 확인"
          >
            <Eye size={15} />
            <span>뷰어 보기</span>
          </button>

          <button
            id="btn-topbar-share"
            type="button"
            className="btn-secondary-sm"
            onClick={() => setShareModalOpen(true)}
          >
            <Share2 size={15} />
            <span>공유</span>
          </button>

          <button
            id="btn-topbar-print"
            type="button"
            className="btn-primary-sm"
            onClick={() => setPrintModalOpen(true)}
          >
            <Printer size={15} />
            <span>A4 출력</span>
          </button>
        </div>
      </header>

      {sharedNotice && (
        <div className="shared-banner no-print">
          <span>{sharedNotice}</span>
          <button type="button" onClick={() => setSharedNotice('')}>
            확인
          </button>
        </div>
      )}

      {/* Main Workspace */}
      <div className="workspace-body no-print">
        {sidebarOpenMobile && (
          <div className="drawer-backdrop" onClick={() => setSidebarOpenMobile(false)} />
        )}

        <ContiSidebar
          contis={contis}
          activeConti={activeConti}
          activeSongId={activeSong?.id}
          onSelectConti={(id) => {
            setActiveContiId(id)
            const found = contis.find((c) => c.id === id)
            setActiveSongId(found?.songs?.[0]?.id || '')
          }}
          onCreateConti={handleCreateConti}
          onUpdateContiMeta={(patch) => updateActiveConti(patch)}
          onSelectSong={setActiveSongId}
          onUpdateSong={handleUpdateSong}
          onMoveSong={handleMoveSong}
          onDeleteSong={handleDeleteSong}
          onOpenSearchModal={() => setSearchModalOpen(true)}
          isOpenMobile={sidebarOpenMobile}
          onCloseMobile={() => setSidebarOpenMobile(false)}
        />

        <main
          className="sheet-stage"
          onTouchStart={handleStageTouchStart}
          onTouchEnd={handleStageTouchEnd}
        >
          {activeSong && (
            <div className="song-stage-bar">
              <div className="stage-nav-group">
                <button
                  type="button"
                  className="stage-nav-btn"
                  disabled={activeSongIndex <= 0}
                  onClick={goPrevSong}
                  aria-label="이전 곡"
                >
                  <ChevronLeft size={18} />
                </button>
                <span className="stage-song-counter">
                  {activeSongIndex + 1} / {activeConti.songs.length}
                </span>
                <button
                  type="button"
                  className="stage-nav-btn"
                  disabled={activeSongIndex >= activeConti.songs.length - 1}
                  onClick={goNextSong}
                  aria-label="다음 곡"
                >
                  <ChevronRight size={18} />
                </button>
              </div>

              <div className="stage-song-identity">
                <strong>{activeSong.title}</strong>
                {activeSong.leaderNote && <span className="stage-leader-pill">{activeSong.leaderNote}</span>}
              </div>

              <div className="stage-quick-controls">
                <button
                  id="btn-toggle-songform"
                  type="button"
                  className={`stage-songform-trigger ${songFormPanelOpen ? 'open' : ''} ${
                    activeSong.arrangement ? 'has-form' : ''
                  }`}
                  onClick={() => setSongFormPanelOpen((v) => !v)}
                  title="곡 송폼(진행 순서) 원탭 입력 · 편집"
                >
                  <ListMusic size={13} />
                  <span>{activeSong.arrangement ? '송폼 ✓' : '송폼'}</span>
                </button>
                {(activeSong.originalImageUrl || activeSong.imageUrl) && !(activeSong.sections?.length > 0) && (
                  <button
                    id="btn-stage-digital-convert"
                    type="button"
                    className="stage-convert-cta"
                    disabled={convertingSheet}
                    onClick={handleConvertActiveSongToDigital}
                    title="첨부된 악보 이미지를 깨끗한 5선 디지털 악보로 자동 변환합니다"
                  >
                    {convertingSheet ? <Loader2 size={13} className="spin" /> : <Wand2 size={13} />}
                    <span>{convertingSheet ? '변환 중...' : '디지털 변환'}</span>
                  </button>
                )}
                {((activeSong.sections?.length > 0 && (activeSong.originalImageUrl || activeSong.imageUrl || activeSong.chordChartText)) ||
                  (activeSong.chordChartText && (activeSong.originalImageUrl || activeSong.imageUrl))) && (
                  <div className="stage-mode-switch" role="group" aria-label="악보 보기 형식 전환">
                    {activeSong.sections?.length > 0 && (
                      <button
                        type="button"
                        className={activeSong.sheetType === 'vector' ? 'active' : ''}
                        onClick={() => {
                          setEditChordsMode(false)
                          setChordChartEditOpen(false)
                          handleUpdateSong(activeSong.id, { sheetType: 'vector' })
                        }}
                      >
                        디지털 악보
                      </button>
                    )}
                    {activeSong.chordChartText && (
                      <button
                        type="button"
                        className={activeSong.sheetType === 'chordchart' ? 'active' : ''}
                        onClick={() => {
                          setEditChordsMode(false)
                          setVectorEditOpen(false)
                          handleUpdateSong(activeSong.id, { sheetType: 'chordchart' })
                        }}
                      >
                        코드·가사
                      </button>
                    )}
                    {(activeSong.originalImageUrl || activeSong.imageUrl) && (
                      <button
                        type="button"
                        className={
                          activeSong.sheetType === 'image' || activeSong.sheetType === 'smart-image' ? 'active' : ''
                        }
                        onClick={handleRevertDigitalToImage}
                      >
                        원본
                      </button>
                    )}
                  </div>
                )}
                {(activeSong.sheetType === 'image' || activeSong.sheetType === 'smart-image') && (
                  <button
                    id="btn-toggle-remaster"
                    type="button"
                    className={`stage-remaster-trigger ${remasterPanelOpen ? 'open' : ''}`}
                    onClick={() => setRemasterPanelOpen((v) => !v)}
                    title="가져온 악보 보정 · 코드 자동 인식 이조"
                  >
                    <Sparkles size={13} />
                    <span>악보 다듬기</span>
                  </button>
                )}
                {activeSong.sheetType === 'vector' && (
                  <button
                    id="btn-edit-vector-sheet"
                    type="button"
                    className={`stage-remaster-trigger ${vectorEditOpen ? 'open' : ''}`}
                    onClick={() => setVectorEditOpen((v) => !v)}
                    title="디지털 악보의 구간·코드·가사를 직접 수정합니다"
                  >
                    <Sparkles size={13} />
                    <span>악보 수정</span>
                  </button>
                )}
                {activeSong.sheetType === 'chordchart' && (
                  <button
                    id="btn-edit-chordchart-text"
                    type="button"
                    className={`stage-remaster-trigger ${chordChartEditOpen ? 'open' : ''}`}
                    onClick={() => setChordChartEditOpen((v) => !v)}
                    title="코드와 가사를 직접 수정합니다"
                  >
                    <Sparkles size={13} />
                    <span>가사·코드 수정</span>
                  </button>
                )}
                <label className="stage-key-pill">
                  <span>Key</span>
                  <select
                    value={activeSong.key}
                    onChange={(e) => handleUpdateSong(activeSong.id, { key: e.target.value })}
                  >
                    {MUSICAL_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  id="btn-stage-viewer"
                  type="button"
                  className="btn-stage-viewer"
                  onClick={openPreviewViewer}
                  title="모든 메뉴를 숨기고 악보만 전체화면으로 보기"
                >
                  <Maximize2 size={13} />
                  <span>전체화면 뷰어</span>
                </button>
                <span className="stage-a4-chip">A4 규격</span>
              </div>
            </div>
          )}

          {activeSong && songFormPanelOpen && (
            <SongFormEditor
              arrangement={activeSong.arrangement || ''}
              onChange={(nextArrangement) =>
                handleUpdateSong(activeSong.id, { arrangement: nextArrangement })
              }
              onClose={() => setSongFormPanelOpen(false)}
            />
          )}

          {activeSong &&
            (activeSong.sheetType === 'image' || activeSong.sheetType === 'smart-image') &&
            remasterPanelOpen && (
              <div className="remaster-bar no-print" role="region" aria-label="악보 깔끔 보정 및 디지털 이조 도구">
                <div className="remaster-bar-left">
                  <span className="remaster-bar-label">
                    <Sparkles size={13} />
                    악보 정리
                  </span>
                  <div className="remaster-preset-group">
                    {REMASTER_PRESETS.map((preset) => {
                      const currentMode = activeSong.remaster?.mode || 'original'
                      const isCurrent = currentMode === preset.id
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          className={`remaster-preset-btn ${isCurrent ? 'active' : ''}`}
                          title={preset.desc}
                          onClick={() =>
                            handleUpdateSong(activeSong.id, {
                              remaster: {
                                mode: preset.id,
                                autoCrop: activeSong.chordBoxes?.length
                                  ? false
                                  : activeSong.remaster?.autoCrop !== false,
                                strength: Number(activeSong.remaster?.strength || 0),
                              },
                            })
                          }
                        >
                          {preset.label}
                        </button>
                      )
                    })}
                  </div>

                  <button
                    id="btn-convert-to-digital"
                    type="button"
                    className="btn-digital-convert"
                    disabled={convertingSheet}
                    onClick={handleConvertActiveSongToDigital}
                    title="원본 악보는 그대로 유지하고, Verse·Chorus·Bridge 구간과 코드 위치를 자동 분석합니다"
                  >
                    {convertingSheet ? <Loader2 size={13} className="spin" /> : <Wand2 size={13} />}
                    <span>
                      {convertingSheet
                        ? 'AI 악보 분석 중...'
                        : activeSong.chordBoxes?.length || activeSong.sectionMarkers?.length
                          ? 'AI 다시 분석'
                          : '디지털 악보로 변환'}
                    </span>
                  </button>

                  {activeSong.sectionMarkers?.length > 0 && (
                    <button
                      id="btn-toggle-section-markers"
                      type="button"
                      className={`remaster-crop-btn ${activeSong.showSectionMarkers !== false ? 'active' : ''}`}
                      onClick={() =>
                        handleUpdateSong(activeSong.id, {
                          showSectionMarkers: activeSong.showSectionMarkers === false,
                        })
                      }
                      title="AI가 분석한 Verse · Chorus · Bridge 구간 배지를 악보에 표시하거나 숨깁니다"
                    >
                      <span>구간 표시 ({activeSong.sectionMarkers.length})</span>
                    </button>
                  )}

                  {activeSong.chordChartText && (
                    <button
                      id="btn-switch-chordchart"
                      type="button"
                      className="remaster-crop-btn"
                      onClick={() => {
                        setEditChordsMode(false)
                        handleUpdateSong(activeSong.id, { sheetType: 'chordchart' })
                      }}
                      title="인식된 코드와 가사만 깔끔한 디지털 텍스트 악보로 보기"
                    >
                      <span>코드·가사 보기</span>
                    </button>
                  )}

                  <button
                    id="btn-edit-chord-boxes"
                    type="button"
                    className={`remaster-crop-btn ${editChordsMode ? 'active' : ''}`}
                    onClick={() => {
                      setEditChordsMode((prev) => {
                        const next = !prev
                        if (next) setTool('view')
                        return next
                      })
                    }}
                    title="악보 위 코드 박스와 구간 표시를 직접 클릭해 수정·삭제하거나 빈 곳을 눌러 코드를 추가할 수 있습니다"
                  >
                    <span>
                      {editChordsMode
                        ? '수정 완료'
                        : `코드·구간 수정 (${activeSong.chordBoxes?.length || 0})`}
                    </span>
                  </button>
                </div>

                {(activeSong.remaster?.mode || 'original') !== 'original' && (
                  <div className="remaster-bar-right">
                    {!activeSong.chordBoxes?.length && !activeSong.sectionMarkers?.length && !editChordsMode && (
                      <button
                        type="button"
                        className={`remaster-crop-btn ${activeSong.remaster?.autoCrop !== false ? 'active' : ''}`}
                        onClick={() =>
                          handleUpdateSong(activeSong.id, {
                            remaster: {
                              mode: activeSong.remaster?.mode || 'clean',
                              autoCrop: activeSong.remaster?.autoCrop === false,
                              strength: Number(activeSong.remaster?.strength || 0),
                            },
                          })
                        }
                        title="어두운 테두리 및 불필요한 여백 자동 정리"
                      >
                        <Crop size={13} />
                        <span>여백 정리</span>
                      </button>
                    )}

                    <label className="remaster-strength-label">
                      <span>진하기</span>
                      <input
                        type="range"
                        min={-20}
                        max={30}
                        step={5}
                        value={Number(activeSong.remaster?.strength || 0)}
                        onChange={(e) =>
                          handleUpdateSong(activeSong.id, {
                            remaster: {
                              mode: activeSong.remaster?.mode || 'clean',
                              autoCrop:
                                activeSong.chordBoxes?.length || activeSong.sectionMarkers?.length
                                  ? false
                                  : activeSong.remaster?.autoCrop !== false,
                              strength: Number(e.target.value),
                            },
                          })
                        }
                      />
                    </label>
                  </div>
                )}
              </div>
            )}

          {activeSong && convertFeedback && convertFeedback.songId === activeSong.id && (
            <div className={`ai-convert-status-bar is-${convertFeedback.type} no-print`} role="status">
              <div className="ai-convert-status-text">
                {convertFeedback.type === 'loading' && <Loader2 size={14} className="spin" />}
                <span>{convertFeedback.message}</span>
              </div>
              <div className="ai-convert-status-actions">
                {convertFeedback.type === 'error' && (
                  <button
                    type="button"
                    className="ai-status-retry-btn"
                    disabled={convertingSheet}
                    onClick={handleConvertActiveSongToDigital}
                  >
                    다시 시도
                  </button>
                )}
                {convertFeedback.type !== 'loading' && (
                  <button type="button" onClick={() => setConvertFeedback(null)}>
                    닫기
                  </button>
                )}
              </div>
            </div>
          )}

          {activeSong && editChordsMode && (activeSong.sheetType === 'image' || activeSong.sheetType === 'smart-image') && (
            <div className="chord-edit-hint-bar no-print">
              <span>
                악보 위의 <strong>코드·구간 배지를 클릭</strong>하면 수정/삭제, <strong>빈 곳을 클릭</strong>하면 새 코드를 추가할 수 있습니다. (현재 원곡 키: <strong>{activeSong.originalKey || activeSong.key}</strong>)
              </span>
              <button type="button" onClick={() => setEditChordsMode(false)}>
                편집 마치기
              </button>
            </div>
          )}

          {activeSong && activeSong.sheetType === 'vector' && vectorEditOpen && Array.isArray(activeSong.sections) && (
            <div className="vector-inline-editor no-print" role="region" aria-label="디지털 5선 악보 수정">
              <div className="chordchart-editor-head">
                <strong>디지털 악보 구간 · 코드 · 가사 수정</strong>
                <div className="vector-editor-head-actions">
                  {(activeSong.originalImageUrl || activeSong.imageUrl) && (
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      disabled={convertingSheet}
                      onClick={handleConvertActiveSongToDigital}
                    >
                      <Undo2 size={12} />
                      <span>{convertingSheet ? '다시 변환 중...' : 'AI 다시 변환'}</span>
                    </button>
                  )}
                  <button type="button" className="btn-secondary-sm" onClick={() => setVectorEditOpen(false)}>
                    닫기
                  </button>
                </div>
              </div>
              <div className="vector-edit-list">
                {activeSong.sections.map((sec, sIdx) => (
                  <div key={sIdx} className="vector-edit-system">
                    <div className="vector-edit-sec-row">
                      <span className="vector-edit-sys-idx">{sIdx + 1}단</span>
                      <input
                        type="text"
                        className="vector-edit-label-input"
                        value={sec.label || ''}
                        placeholder="구간 (Verse 1, Chorus...)"
                        onChange={(e) => {
                          const next = activeSong.sections.map((item, idx) =>
                            idx === sIdx ? { ...item, label: e.target.value } : item
                          )
                          handleUpdateSong(activeSong.id, { sections: next })
                        }}
                      />
                    </div>
                    <div className="vector-edit-measures">
                      {(sec.measures || []).map((m, mIdx) => (
                        <div key={mIdx} className="vector-edit-measure">
                          <input
                            type="text"
                            className="vector-edit-chord-input"
                            value={m.chord || ''}
                            placeholder="코드 (예: G)"
                            onChange={(e) => {
                              const next = activeSong.sections.map((item, idx) =>
                                idx === sIdx
                                  ? {
                                      ...item,
                                      measures: item.measures.map((mm, j) =>
                                        j === mIdx ? { ...mm, chord: e.target.value } : mm
                                      ),
                                    }
                                  : item
                              )
                              handleUpdateSong(activeSong.id, { sections: next })
                            }}
                          />
                          <input
                            type="text"
                            className="vector-edit-lyric-input"
                            value={m.lyrics || ''}
                            placeholder="가사"
                            onChange={(e) => {
                              const next = activeSong.sections.map((item, idx) =>
                                idx === sIdx
                                  ? {
                                      ...item,
                                      measures: item.measures.map((mm, j) =>
                                        j === mIdx ? { ...mm, lyrics: e.target.value } : mm
                                      ),
                                    }
                                  : item
                              )
                              handleUpdateSong(activeSong.id, { sections: next })
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSong && activeSong.sheetType === 'chordchart' && chordChartEditOpen && (
            <div className="chordchart-inline-editor no-print">
              <div className="chordchart-editor-head">
                <strong>가사 · 코드 직접 수정 (`[G]가사` 형식)</strong>
                <button type="button" className="btn-secondary-sm" onClick={() => setChordChartEditOpen(false)}>
                  닫기
                </button>
              </div>
              <textarea
                rows={6}
                value={activeSong.chordChartText || ''}
                onChange={(e) => handleUpdateSong(activeSong.id, { chordChartText: e.target.value })}
                placeholder="[G]가사를 입력하면 실시간으로 A4 악보에 반영됩니다."
              />
            </div>
          )}

          <div className={`stage-scroll-area frame-${displayMode}`}>
            {!activeSong ? (
              <div className="empty-stage-card">
                <h2>콘티에 첫 번째 찬양을 추가해 보세요</h2>
                <p>검색엔진으로 악보 이미지를 찾아 클릭 한 번으로 A4 규격에 넣을 수 있습니다.</p>
                <button type="button" className="btn-primary" onClick={() => setSearchModalOpen(true)}>
                  <Plus size={16} />
                  <span>검색엔진으로 악보 추가</span>
                </button>
              </div>
            ) : (
              <div
                className={`sheets-viewport ${displayMode === 'spread' ? 'is-spread' : ''}`}
                style={{ '--sheet-zoom': zoom }}
              >
                {(displayMode === 'ipad' || displayMode === 'mobile') && (
                  <div className="device-preview-pill">
                    <span>
                      {displayMode === 'ipad'
                        ? 'iPad 패드 최적화 뷰 — 펜슬 필기 좌표 1:1 동기화'
                        : '핸드폰 모바일 최적화 뷰 — 스와이프 곡 전환 · 자동 비율 맞춤'}
                    </span>
                    <button type="button" onClick={() => setDisplayMode('auto')}>
                      <RotateCcw size={12} /> 기본 뷰
                    </button>
                  </div>
                )}

                <div className={`sheets-pair ${displayMode === 'spread' ? 'spread-grid' : ''}`}>
                  <div className="a4-paper-frame" data-song-id={activeSong.id}>
                    <SheetMusicRenderer
                      song={activeSong}
                      songIndex={activeSongIndex}
                      totalSongs={activeConti.songs.length}
                      contiTitle={activeConti.title}
                      contiDate={activeConti.date}
                      editChordsMode={editChordsMode}
                      onUpdateChordBoxes={(nextBoxes) =>
                        handleUpdateSong(activeSong.id, {
                          chordBoxes: nextBoxes,
                          sheetType:
                            nextBoxes.length > 0 || activeSong.sectionMarkers?.length
                              ? 'smart-image'
                              : 'image',
                        })
                      }
                      onUpdateSectionMarkers={(nextMarkers) =>
                        handleUpdateSong(activeSong.id, {
                          sectionMarkers: nextMarkers,
                        })
                      }
                    />
                    <AnnotationCanvas
                      annotations={activeSong.annotations}
                      activeLayer={activeLayer}
                      showShared={showShared}
                      showPersonal={showPersonal}
                      tool={editChordsMode ? 'view' : tool}
                      penColor={penColor}
                      penWidth={penWidth}
                      highlighterColor={highlighterColor}
                      activeStamp={activeStamp}
                      palmRejection={palmRejection}
                      onAddStroke={(layer, stroke) => handleAddStroke(activeSong.id, layer, stroke)}
                      onAddStamp={(layer, stamp) => handleAddStamp(activeSong.id, layer, stamp)}
                      onAddText={(layer, txt) => handleAddText(activeSong.id, layer, txt)}
                      onEraseAtPoint={(layer, pt) => handleEraseAtPoint(activeSong.id, layer, pt)}
                      onPointerTypeDetected={setLastPointerType}
                      onPencilActivity={handlePencilActivity}
                    />
                  </div>

                  {displayMode === 'spread' && nextSong && (
                    <div className="a4-paper-frame" data-song-id={nextSong.id}>
                      <SheetMusicRenderer
                        song={nextSong}
                        songIndex={activeSongIndex + 1}
                        totalSongs={activeConti.songs.length}
                        contiTitle={activeConti.title}
                        contiDate={activeConti.date}
                      />
                      <AnnotationCanvas
                        annotations={nextSong.annotations}
                        activeLayer={activeLayer}
                        showShared={showShared}
                        showPersonal={showPersonal}
                        tool={tool}
                        penColor={penColor}
                        penWidth={penWidth}
                        highlighterColor={highlighterColor}
                        activeStamp={activeStamp}
                        palmRejection={palmRejection}
                        onAddStroke={(layer, stroke) => handleAddStroke(nextSong.id, layer, stroke)}
                        onAddStamp={(layer, stamp) => handleAddStamp(nextSong.id, layer, stamp)}
                        onAddText={(layer, txt) => handleAddText(nextSong.id, layer, txt)}
                        onEraseAtPoint={(layer, pt) => handleEraseAtPoint(nextSong.id, layer, pt)}
                        onPointerTypeDetected={setLastPointerType}
                        onPencilActivity={handlePencilActivity}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {activeSong && (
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
              activeLayer={activeLayer}
              setActiveLayer={setActiveLayer}
              showShared={showShared}
              setShowShared={setShowShared}
              showPersonal={showPersonal}
              setShowPersonal={setShowPersonal}
              palmRejection={palmRejection}
              setPalmRejection={setPalmRejection}
              lastPointerType={lastPointerType}
              pencilShieldRef={pencilShieldRef}
              canUndo={canUndo}
              canRedo={canRedo}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onClearLayer={handleClearLayer}
            />
          )}
        </main>
      </div>

      <MobileBottomNav
        activePanel={sidebarOpenMobile ? 'conti' : 'sheet'}
        isDrawingActive={tool !== 'view'}
        onGoHome={goHome}
        onOpenConti={() => setSidebarOpenMobile(true)}
        onOpenSearch={() => setSearchModalOpen(true)}
        onTogglePencil={() => setTool((t) => (t === 'view' ? 'pen' : 'view'))}
        onOpenShare={() => setShareModalOpen(true)}
      />

      {sharedOverlays}
    </div>
  )
}

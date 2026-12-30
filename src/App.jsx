import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Columns2,
  Crop,
  Eye,
  Home,
  ListMusic,
  Maximize2,
  Menu,
  Monitor,
  Moon,
  Plus,
  Presentation,
  Printer,
  RotateCcw,
  Share2,
  Smartphone,
  Sparkles,
  Sun,
  Tablet,
  UserCheck,
  Users,
  CirclePlay,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import AnnotationCanvas, { eraseNearNormalizedPoint } from './components/AnnotationCanvas'
import ContiSidebar from './components/ContiSidebar'
import HomePage from './components/HomePage'
import { InstallAppModal, usePwaInstall } from './components/InstallAppGuide'
import MobileBottomNav from './components/MobileBottomNav'
import PencilToolbar, { WORSHIP_STAMPS } from './components/PencilToolbar'
import { PrintDocument, PrintSettingsModal } from './components/PrintView'
import SheetMusicRenderer from './components/SheetMusicRenderer'
import SongFormEditor from './components/SongFormEditor'
import ViewerPage from './components/ViewerPage'
import WelcomeLandingModal from './components/WelcomeLandingModal'
import WorshipMusicPlayer from './components/WorshipMusicPlayer'
import YoutubeReferenceBar from './components/YoutubeReferenceBar'

const AdminModal = lazy(() => import('./components/AdminModal'))
const LegalNoticeModal = lazy(() => import('./components/LegalNoticeModal'))
const LiveWorshipModal = lazy(() => import('./components/LiveWorshipModal'))
const LyricsPptModal = lazy(() => import('./components/LyricsPptModal'))
const MySongbooksModal = lazy(() => import('./components/MySongbooksModal'))
const RecommendedSongsModal = lazy(() => import('./components/RecommendedSongsModal'))
const SearchAddSongModal = lazy(() => import('./components/SearchAddSongModal'))
const SermonRecommendModal = lazy(() => import('./components/SermonRecommendModal'))
const ShareModal = lazy(() => import('./components/ShareModal'))
const SharedLibraryModal = lazy(() => import('./components/SharedLibraryModal'))
const TeamAuthModal = lazy(() => import('./components/TeamAuthModal'))
const TeamLibraryModal = lazy(() => import('./components/TeamLibraryModal'))
const TrashModal = lazy(() => import('./components/TrashModal'))
const UpgradeModal = lazy(() => import('./components/UpgradeModal'))
const UserGuideModal = lazy(() => import('./components/UserGuideModal'))
import { computeEntitlementState, fetchUserEntitlement, isOwnerUser } from './utils/entitlement'
import { DEMO_CONTI } from './data/demoConti'
import { FULL_WORSHIP_SONG_INDEX } from './data/worshipSongIndex'
import {
  countRecentLiveReleases,
  fetchWorshipUpdates,
  loadCachedWorshipUpdates,
} from './utils/worshipUpdates'
import {
  clearCachedAuth,
  fetchCurrentAuth,
  isSupabaseConfigured,
  manageTeamMember,
  readCachedAuth,
  refreshUserTeams,
  subscribeAuthState,
  subscribeTeamUpdates,
  writeCachedAuth,
} from './utils/authApi'
import { enterNativeFullscreen, exitNativeFullscreen } from './utils/fullscreen'
import { cacheContiSheetsOffline } from './utils/offlineCache'
import { resolvePageTurnKey } from './utils/pedalTurner'
import { REMASTER_PRESETS } from './utils/sheetRemaster'
import {
  archiveSongsIntoLibrary,
  buildTeamSongLibrary,
  loadSavedLibrarySongs,
  removeLibraryItem,
  saveSavedLibrarySongs,
} from './utils/songLibrary'
import { buildSongHistoryMap } from './utils/songHistory'
import {
  createSongbookRecord,
  decodeCompactPayload,
  deleteContiFromCloud,
  getContiStageMeta,
  getTrashDaysLeft,
  isContiTrashed,
  markContiTrashed,
  restoreContiFromTrash,
  fetchSharedConti,
  getCloudSyncDiagnostics,
  hydratePersonalAnnotationsOnContis,
  isSongbookRecord,
  loadContisFromCloud,
  loadContisFromLocal,
  mergeRemoteAndLocalContis,
  rememberContiTeamId,
  reprobeTeamIdColumn,
  saveContisToCloud,
  saveContisToLocal,
  savePersonalAnnotationsForSong,
  saveSharedSongAnnotationsToCloud,
  setContiStageMeta,
  subscribeContisUpdates,
  TEAM_SYNC_MIGRATION_SQL,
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

function readInitialLibraryParam() {
  try {
    const params = new URLSearchParams(window.location.search)
    return params.get('library') || null
  } catch {
    return null
  }
}

function readInitialRecommendedParam() {
  try {
    const params = new URLSearchParams(window.location.search)
    if (!params.get('recommended')) return null
    const rawTab = params.get('tab') || ''
    const validTabs = ['teams', 'index', 'latest', 'songs', 'sets']
    const rawMode = params.get('mode') || ''
    const validModes = ['key', 'initial', 'latest']
    return {
      tab: validTabs.includes(rawTab) ? rawTab : 'index',
      mode: validModes.includes(rawMode) ? rawMode : 'key',
      key: params.get('key') || '',
      team: params.get('team') || '',
    }
  } catch {
    return null
  }
}

export default function App() {
  // Hybrid Auth & Multi-Team State (hydrated synchronously from localStorage cache for zero-flicker reload)
  const initialAuth = useMemo(() => readCachedAuth(), [])
  const initialUserId = initialAuth.user?.id || ''

  const [user, setUser] = useState(() => initialAuth.user)
  const [teams, setTeams] = useState(() => initialAuth.teams)
  const [activeTeamId, setActiveTeamId] = useState(() => initialAuth.teams?.[0]?.id || '')

  // Strictly hide previous work when not logged in (only hydrate scoped local data for signed-in account)
  const [allContis, setContis] = useState(() =>
    initialUserId ? hydratePersonalAnnotationsOnContis(loadContisFromLocal(initialUserId)) : []
  )
  // Trashed (soft-deleted) records stay in allContis for sync/restore but are hidden everywhere else
  const contis = useMemo(() => allContis.filter((c) => !isContiTrashed(c)), [allContis])
  const [activeContiId, setActiveContiId] = useState(() =>
    initialUserId ? loadContisFromLocal(initialUserId)[0]?.id || '' : ''
  )
  const [activeSongId, setActiveSongId] = useState(() =>
    initialUserId ? loadContisFromLocal(initialUserId)[0]?.songs?.[0]?.id || '' : ''
  )
  const [sharedNotice, setSharedNotice] = useState('')
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(() => {
    try {
      return (window.location.hash || '').includes('type=recovery')
    } catch {
      return false
    }
  })
  const [activeModal, setActiveModal] = useState(() => {
    try {
      if ((window.location.hash || '').includes('type=recovery')) return 'team'
      if (readInitialRecommendedParam() && !readInitialViewParam() && !readInitialLibraryParam()) {
        return 'recommended'
      }
      return null
    } catch {
      return null
    }
  })

  const [showWelcome, setShowWelcome] = useState(() => {
    if (initialUserId || readInitialViewParam() || readInitialRecommendedParam() || readInitialLibraryParam()) {
      return false
    }
    if (typeof window === 'undefined') return false
    if ((window.location.hash || '').includes('type=recovery')) return false
    try {
      return window.localStorage.getItem('wooridle_welcome_seen_v1') !== '1'
    } catch {
      return false
    }
  })

  const dismissWelcome = useCallback(() => {
    setShowWelcome(false)
    try {
      window.localStorage.setItem('wooridle_welcome_seen_v1', '1')
    } catch {
      // ignore storage errors
    }
  }, [])

  const openModal = useCallback(
    (name) => {
      if (name) dismissWelcome()
      setActiveModal(name || null)
    },
    [dismissWelcome]
  )

  useEffect(() => {
    if (!activeModal && !showWelcome) return
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (activeModal) {
        setActiveModal(null)
      } else if (showWelcome) {
        dismissWelcome()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeModal, showWelcome, dismissWelcome])

  const closeModal = useCallback((name) => {
    setActiveModal((prev) => (!name || prev === name ? null : prev))
  }, [])

  const setNamedModalOpen = useCallback(
    (name) => (next) => {
      if (next) {
        dismissWelcome()
        setActiveModal(name)
      } else {
        setActiveModal((prev) => (prev === name ? null : prev))
      }
    },
    [dismissWelcome]
  )

  const teamModalOpen = activeModal === 'team'
  const setTeamModalOpen = useMemo(() => setNamedModalOpen('team'), [setNamedModalOpen])

  // App Page Mode: Main Home Menu vs Editor Studio vs Dedicated Finished Conti Viewer (?view=<id> or Preview / Demo)
  const [activePage, setActivePage] = useState('home')
  const [viewerShareId, setViewerShareId] = useState(() => readInitialViewParam())
  const [sharedLibraryId, setSharedLibraryId] = useState(() => readInitialLibraryParam())
  const [recommendedDeepLink, setRecommendedDeepLink] = useState(() => readInitialRecommendedParam())
  const [isPreviewViewer, setIsPreviewViewer] = useState(false)
  const [isDemoViewer, setIsDemoViewer] = useState(false)
  const [isDemoEditor, setIsDemoEditor] = useState(false)
  const [demoConti, setDemoConti] = useState(() => JSON.parse(JSON.stringify(DEMO_CONTI)))
  const isDemoEditorRef = useRef(false)
  useEffect(() => {
    isDemoEditorRef.current = isDemoEditor
  }, [isDemoEditor])

  // Viewport & Display Optimization Modes
  const [displayMode, setDisplayMode] = useState('auto')
  const [stageDark, setStageDark] = useState(false)
  useEffect(() => {
    document.documentElement.classList.toggle('stage-dark', stageDark)
    document.body.classList.toggle('stage-dark', stageDark)
  }, [stageDark])
  const [zoom, setZoom] = useState(1)
  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false)
  const [remasterPanelOpen, setRemasterPanelOpen] = useState(false)
  const [chordChartEditOpen, setChordChartEditOpen] = useState(false)
  const [songFormPanelOpen, setSongFormPanelOpen] = useState(false)
  const [youtubePanelOpen, setYoutubePanelOpen] = useState(false)
  const recommendedModalOpen = activeModal === 'recommended'
  const setRecommendedModalOpen = useMemo(
    () => setNamedModalOpen('recommended'),
    [setNamedModalOpen]
  )
  const [searchPrefill, setSearchPrefill] = useState({
    query: '',
    key: '',
    tab: 'search',
    targetSongId: null,
    targetSongTitle: '',
  })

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

  // My Sheet Library (scoped per signed-in user; strictly empty when logged out)
  const [savedLibrary, setSavedLibrary] = useState(() =>
    initialUserId ? loadSavedLibrarySongs(initialUserId) : []
  )

  // Live Auto-Updating Popular Worship Team New Releases (YouTube Atom RSS via /api/worship-updates)
  const [liveWorshipUpdates, setLiveWorshipUpdates] = useState(() => loadCachedWorshipUpdates())
  const [liveWorshipLoading, setLiveWorshipLoading] = useState(false)
  const [liveWorshipError, setLiveWorshipError] = useState('')
  const liveFetchInFlightRef = useRef(false)

  const handleRefreshLiveWorshipUpdates = useCallback(async (forceRefresh = false) => {
    if (liveFetchInFlightRef.current) return
    liveFetchInFlightRef.current = true
    setLiveWorshipLoading(true)
    if (forceRefresh) setLiveWorshipError('')
    try {
      const result = await fetchWorshipUpdates({ forceRefresh })
      if (result?.data) {
        setLiveWorshipUpdates(result.data)
      }
      setLiveWorshipError(result?.error || '')
    } finally {
      setLiveWorshipLoading(false)
      liveFetchInFlightRef.current = false
    }
  }, [])

  // Auto-check for newly uploaded worship songs on app launch and when opening the modal
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    handleRefreshLiveWorshipUpdates(false)
  }, [handleRefreshLiveWorshipUpdates])

  const liveWorshipModalOpen = activeModal === 'liveWorship'
  const setLiveWorshipModalOpen = useMemo(
    () => setNamedModalOpen('liveWorship'),
    [setNamedModalOpen]
  )
  const sermonRecommendModalOpen = activeModal === 'sermonRecommend'
  const setSermonRecommendModalOpen = useMemo(
    () => setNamedModalOpen('sermonRecommend'),
    [setNamedModalOpen]
  )
  const [musicQueue, setMusicQueue] = useState([])
  const [musicIndex, setMusicIndex] = useState(-1)
  const [musicShuffle, setMusicShuffle] = useState(false)
  const [musicRepeat, setMusicRepeat] = useState('all') // 'all' | 'one' | 'off'
  const [musicQueueLabel, setMusicQueueLabel] = useState('실시간 찬양')

  const handlePlayMusicQueue = useCallback((queue, startIdx = 0, opts = {}) => {
    if (!Array.isArray(queue) || queue.length === 0) return
    setMusicQueue(queue)
    setMusicIndex(Math.max(0, Math.min(queue.length - 1, startIdx)))
    if (typeof opts.shuffle === 'boolean') setMusicShuffle(opts.shuffle)
    if (opts.label) setMusicQueueLabel(opts.label)
  }, [])

  const activeMusicTrackId =
    musicIndex >= 0 && musicIndex < musicQueue.length ? musicQueue[musicIndex]?.id || '' : ''

  useEffect(() => {
    if (!recommendedModalOpen && !liveWorshipModalOpen) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    handleRefreshLiveWorshipUpdates(false)
  }, [recommendedModalOpen, liveWorshipModalOpen, handleRefreshLiveWorshipUpdates])

  const recentNewReleaseCount = useMemo(
    () => countRecentLiveReleases(liveWorshipUpdates, 14),
    [liveWorshipUpdates]
  )
  const totalRecommendedSongCount = FULL_WORSHIP_SONG_INDEX.length

  // Modals & PWA Install Guide (backed by single activeModal state to prevent overlapping modals)
  const pwa = usePwaInstall()
  const installGuideOpen = activeModal === 'installGuide'
  const setInstallGuideOpen = useMemo(
    () => setNamedModalOpen('installGuide'),
    [setNamedModalOpen]
  )
  const userGuideOpen = activeModal === 'userGuide'
  const setUserGuideOpen = useMemo(() => setNamedModalOpen('userGuide'), [setNamedModalOpen])
  const searchModalOpen = activeModal === 'search'
  const setSearchModalOpen = useMemo(() => setNamedModalOpen('search'), [setNamedModalOpen])
  const libraryModalOpen = activeModal === 'library'
  const setLibraryModalOpen = useMemo(() => setNamedModalOpen('library'), [setNamedModalOpen])
  const songbookModalOpen = activeModal === 'songbooks'
  const setSongbookModalOpen = useMemo(() => setNamedModalOpen('songbooks'), [setNamedModalOpen])
  const trashModalOpen = activeModal === 'trash'
  const setTrashModalOpen = useMemo(() => setNamedModalOpen('trash'), [setNamedModalOpen])
  const legalModalTab = activeModal?.startsWith('legal:') ? activeModal.slice(6) : ''
  const setLegalModalTab = useCallback(
    (tab) => {
      if (tab) openModal(`legal:${tab}`)
      else setActiveModal((prev) => (prev?.startsWith('legal:') ? null : prev))
    },
    [openModal]
  )
  const upgradeModalOpen = activeModal === 'upgrade'
  const setUpgradeModalOpen = useMemo(() => setNamedModalOpen('upgrade'), [setNamedModalOpen])
  const adminModalOpen = activeModal === 'admin'
  const setAdminModalOpen = useMemo(() => setNamedModalOpen('admin'), [setNamedModalOpen])
  const [entitlementRecord, setEntitlementRecord] = useState(null)

  useEffect(() => {
    let active = true
    if (!user?.id) {
      setEntitlementRecord(null)
      return undefined
    }
    fetchUserEntitlement(user).then((rec) => {
      if (active) setEntitlementRecord(rec)
    })
    return () => {
      active = false
    }
  }, [user?.id, user?.email, user?.createdAt])

  const entitlement = useMemo(
    () =>
      computeEntitlementState({
        user,
        record: entitlementRecord,
        isSharedView: Boolean(viewerShareId),
      }),
    [user, entitlementRecord, viewerShareId]
  )

  const requireActivePlan = useCallback(() => {
    if (!user?.id || entitlement.isActive) return true
    openModal('upgrade')
    return false
  }, [user?.id, entitlement.isActive, openModal])

  const lyricsPptModalOpen = activeModal === 'lyricsPpt'
  const setLyricsPptModalOpen = useMemo(() => setNamedModalOpen('lyricsPpt'), [setNamedModalOpen])
  const shareModalOpen = activeModal === 'share'
  const setShareModalOpen = useMemo(() => setNamedModalOpen('share'), [setNamedModalOpen])
  const printModalOpen = activeModal === 'print'
  const setPrintModalOpen = useMemo(() => setNamedModalOpen('print'), [setNamedModalOpen])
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

  const [authReady, setAuthReady] = useState(() => !isSupabaseConfigured)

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
      .finally(() => {
        setAuthReady(true)
      })

    const unsubscribe = subscribeAuthState(
      (nextUser, nextTeams) => {
        authVersionRef.current += 1
        setUser(nextUser)
        setTeams(nextTeams || [])
        if (nextTeams?.[0]?.id) setActiveTeamId((prev) => prev || nextTeams[0].id)
        if (!nextUser) setActiveTeamId('')
        setAuthReady(true)
      },
      () => {
        setPasswordRecoveryMode(true)
        setTeamModalOpen(true)
      }
    )
    return unsubscribe
  }, [])

  const [approvalBusy, setApprovalBusy] = useState(false)

  const handleRefreshTeams = useCallback(async () => {
    if (!user?.id) return []
    const latestTeams = await refreshUserTeams(user.id)
    if (Array.isArray(latestTeams)) {
      setTeams(latestTeams)
      if (latestTeams[0]?.id) setActiveTeamId((prev) => prev || latestTeams[0].id)
      return latestTeams
    }
    return []
  }, [user?.id])

  // Keep team membership & join requests live-synced (Realtime + focus/visibility + 10s poll)
  useEffect(() => {
    if (!authReady || !user?.id) return
    return subscribeTeamUpdates(user.id, (latestTeams) => {
      setTeams(latestTeams)
      if (latestTeams[0]?.id) setActiveTeamId((prev) => prev || latestTeams[0].id)
    })
  }, [authReady, user?.id])

  const [syncStatus, setSyncStatus] = useState('idle') // 'idle' | 'saving' | 'synced' | 'error'
  const [syncError, setSyncError] = useState('')
  const [needsTeamColumnSql, setNeedsTeamColumnSql] = useState(false)
  const [cloudHydrated, setCloudHydrated] = useState(false)
  const contisRef = useRef(allContis)
  const activeTeamIdRef = useRef(activeTeamId)
  const userIdRef = useRef(user?.id || '')
  const cloudHydratedRef = useRef(false)
  const inFlightSavesRef = useRef(0)
  const hasUnsavedChangesRef = useRef(false)
  const dirtyVersionRef = useRef(0)
  const syncedVersionRef = useRef(0)
  const lastLocalEditAtRef = useRef(0)
  const lastRetryAtRef = useRef(0)
  const saveTimerRef = useRef(null)

  useEffect(() => {
    contisRef.current = allContis
  }, [allContis])

  useEffect(() => {
    activeTeamIdRef.current = activeTeamId
  }, [activeTeamId])

  const loadedWorkspaceUserIdRef = useRef(initialUserId)

  useEffect(() => {
    const nextUid = user?.id || ''
    userIdRef.current = nextUid
    if (nextUid === loadedWorkspaceUserIdRef.current) return
    loadedWorkspaceUserIdRef.current = nextUid

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    hasUnsavedChangesRef.current = false
    cloudHydratedRef.current = false

    if (!nextUid) {
      // Logged out: strictly hide all previously worked-on contis, library songs, and open workspace panels
      contisRef.current = []
      setContis([])
      setActiveContiId('')
      setActiveSongId('')
      setSavedLibrary([])
      setHistoryMap({})
      setLibraryModalOpen(false)
      setSongbookModalOpen(false)
      setLyricsPptModalOpen(false)
      setShareModalOpen(false)
      setPrintModalOpen(false)
      setSearchModalOpen(false)
      setActivePage('home')
      return
    }

    // Signed in (or switched account): hydrate that account's scoped local workspace
    const scopedContis = hydratePersonalAnnotationsOnContis(loadContisFromLocal(nextUid))
    contisRef.current = scopedContis
    setContis(scopedContis)
    setActiveContiId(scopedContis[0]?.id || '')
    setActiveSongId(scopedContis[0]?.songs?.[0]?.id || '')
    setSavedLibrary(loadSavedLibrarySongs(nextUid))
    setHistoryMap({})
  }, [user?.id])

  const applyRekeyedIds = useCallback((rekeyedIds) => {
    if (!rekeyedIds || typeof rekeyedIds !== 'object') return
    const entries = Object.entries(rekeyedIds)
    if (entries.length === 0) return

    const updated = contisRef.current.map((c) => (rekeyedIds[c.id] ? { ...c, id: rekeyedIds[c.id] } : c))
    contisRef.current = updated
    saveContisToLocal(updated, userIdRef.current)
    setContis(updated)
    setActiveContiId((prev) => (rekeyedIds[prev] ? rekeyedIds[prev] : prev))
  }, [])

  const flushContisToCloud = useCallback(
    async (snapshotContis, targetUserId, targetVersion, { reprobeTeamColumn = false } = {}) => {
      if (!isSupabaseConfigured || !targetUserId) return { ok: false, skipped: true }
      inFlightSavesRef.current += 1
      setSyncStatus('saving')
      try {
        const res = await saveContisToCloud(
          targetUserId,
          snapshotContis,
          activeTeamIdRef.current || null,
          { reprobeTeamColumn }
        )
        if (res?.rekeyedIds && Object.keys(res.rekeyedIds).length > 0) {
          applyRekeyedIds(res.rekeyedIds)
        }
        if (typeof res?.hasTeamIdColumn === 'boolean') {
          setNeedsTeamColumnSql(!res.hasTeamIdColumn)
        }
        if (res?.ok) {
          syncedVersionRef.current = Math.max(syncedVersionRef.current, targetVersion)
          if (syncedVersionRef.current >= dirtyVersionRef.current) {
            hasUnsavedChangesRef.current = false
          }
          setSyncError('')
          setSyncStatus('synced')
        } else if (res?.noSession) {
          hasUnsavedChangesRef.current = true
          setSyncStatus('saving')
        } else if (!res?.skipped) {
          hasUnsavedChangesRef.current = true
          setSyncError(res?.error || '클라우드 동기화에 실패했습니다.')
          setSyncStatus('error')
        }
        return res
      } catch (err) {
        hasUnsavedChangesRef.current = true
        setSyncError(err?.message || '클라우드 동기화 중 오류가 발생했습니다.')
        setSyncStatus('error')
        return { ok: false, error: err?.message || 'error' }
      } finally {
        inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1)
      }
    },
    [applyRekeyedIds]
  )

  // Compute next state OUTSIDE setContis so React StrictMode never double-triggers cloud writes
  const commitLocalContis = useCallback(
    (updater, { immediate = false, reprobeTeamColumn = false } = {}) => {
      if (isDemoEditorRef.current) {
        setDemoConti((prev) => {
          const nextArr = typeof updater === 'function' ? updater([prev]) : updater
          if (!Array.isArray(nextArr)) return prev
          return nextArr.find((c) => c.id === prev.id) || nextArr[0] || prev
        })
        return
      }
      const nextVersion = dirtyVersionRef.current + 1
      dirtyVersionRef.current = nextVersion
      hasUnsavedChangesRef.current = true
      lastLocalEditAtRef.current = Date.now()

      const prev = contisRef.current
      const next = typeof updater === 'function' ? updater(prev) : updater
      contisRef.current = next
      saveContisToLocal(next, userIdRef.current)
      setContis(next)

      const uid = userIdRef.current
      if (isSupabaseConfigured && uid) {
        if (saveTimerRef.current) {
          clearTimeout(saveTimerRef.current)
          saveTimerRef.current = null
        }
        if (immediate) {
          flushContisToCloud(next, uid, nextVersion, { reprobeTeamColumn })
        } else {
          setSyncStatus('saving')
          saveTimerRef.current = setTimeout(() => {
            saveTimerRef.current = null
            flushContisToCloud(contisRef.current, userIdRef.current || uid, dirtyVersionRef.current, {
              reprobeTeamColumn,
            })
          }, 250)
        }
      }
    },
    [flushContisToCloud]
  )

  const applyRemoteContis = useCallback(
    (incomingContis, source = 'cloud', pullStartedAt = 0) => {
      if (!Array.isArray(incomingContis)) return
      // Drop any stale cloud fetch that started BEFORE our latest local edit!
      if (source === 'cloud' && pullStartedAt && pullStartedAt < lastLocalEditAtRef.current) return
      // Never interrupt an active in-flight write or keystroke burst
      const editedJustNow = Date.now() - lastLocalEditAtRef.current < 1500
      if (inFlightSavesRef.current > 0 || editedJustNow) return

      const uid = userIdRef.current
      const diag = getCloudSyncDiagnostics()
      setNeedsTeamColumnSql(!diag.hasTeamIdColumn)

      const merged = mergeRemoteAndLocalContis(contisRef.current, incomingContis, {
        preferLocalDirty: hasUnsavedChangesRef.current && source === 'cloud',
        userId: uid,
        preserveLocalTeamId: !diag.hasTeamIdColumn,
      })

      const getContisSig = (list) =>
        (Array.isArray(list) ? list : [])
          .map(
            (c) =>
              `${c?.id || ''}:${c?.updatedAt || ''}:${c?.teamId || ''}:${c?.songs?.length || 0}:${String(c?.notes || '').length}`
          )
          .join('|')

      if (hasUnsavedChangesRef.current && source === 'cloud') {
        if (getContisSig(contisRef.current) !== getContisSig(merged)) {
          contisRef.current = merged
          saveContisToLocal(merged, uid)
          setContis(merged)
        }
        if (uid && Date.now() - lastRetryAtRef.current > 4000) {
          lastRetryAtRef.current = Date.now()
          flushContisToCloud(contisRef.current, uid, dirtyVersionRef.current)
        }
        return
      }

      if (getContisSig(contisRef.current) === getContisSig(merged)) return

      contisRef.current = merged
      saveContisToLocal(merged, uid)
      setContis(merged)
      setActiveContiId((prev) => (merged.some((c) => c.id === prev) ? prev : merged[0]?.id || ''))
      setSyncError('')
      setSyncStatus('synced')
    },
    [flushContisToCloud]
  )

  const handleCopyTeamSyncSql = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(TEAM_SYNC_MIGRATION_SQL)
      setSharedNotice(
        '찬양팀 공유 활성화 SQL을 복사했습니다! Supabase SQL Editor에 붙여넣고 [Run]을 누른 뒤 [적용 완료 · 다시 확인]을 눌러주세요.'
      )
    } catch {
      setSharedNotice('클립보드 복사에 실패했습니다. supabase/schema.sql 내용을 실행해 주세요.')
    }
  }, [])

  const handleManualSyncAll = useCallback(async () => {
    if (!user?.id) return
    setSyncStatus('saving')
    setSyncError('')
    try {
      await handleRefreshTeams()
      if (isSupabaseConfigured) {
        reprobeTeamIdColumn()
        if (hasUnsavedChangesRef.current || dirtyVersionRef.current > syncedVersionRef.current) {
          await flushContisToCloud(contisRef.current, user.id, dirtyVersionRef.current, {
            reprobeTeamColumn: true,
          })
        }
        const cloudContis = await loadContisFromCloud(user.id, { reprobe: true })
        const diag = getCloudSyncDiagnostics()
        setNeedsTeamColumnSql(!diag.hasTeamIdColumn)
        if (cloudContis !== null) {
          const nextList = mergeRemoteAndLocalContis(contisRef.current, cloudContis, {
            preferLocalDirty: hasUnsavedChangesRef.current,
            userId: user.id,
            preserveLocalTeamId: !diag.hasTeamIdColumn,
          })
          if (nextList.length > 0) {
            contisRef.current = nextList
            saveContisToLocal(nextList, user.id)
            setContis(nextList)
            setActiveContiId((prev) =>
              nextList.some((c) => c.id === prev) ? prev : nextList[0]?.id || ''
            )
          }
          // If team_id column just became available, immediately push any locally assigned teamIds to Supabase!
          if (diag.hasTeamIdColumn && nextList.some((c) => c.teamId)) {
            await flushContisToCloud(nextList, user.id, dirtyVersionRef.current)
          }
          if (!hasUnsavedChangesRef.current) {
            setSyncError('')
            setSyncStatus('synced')
          }
        } else if (diag.lastError) {
          setSyncError(diag.lastError)
          setSyncStatus('error')
        }
      }
    } catch (err) {
      setSyncError(err?.message || '동기화 중 오류가 발생했습니다.')
      setSyncStatus('error')
    }
  }, [user?.id, handleRefreshTeams, flushContisToCloud])

  // Initial Cloud Conti Hydration — waits for verified Supabase JWT session (authReady) first!
  useEffect(() => {
    cloudHydratedRef.current = false
    setCloudHydrated(false)
    if (!isSupabaseConfigured || !authReady || !user?.id) {
      if (!user?.id) {
        setSyncStatus('idle')
        setSyncError('')
        setNeedsTeamColumnSql(false)
      }
      return
    }
    let cancelled = false
    loadContisFromCloud(user.id)
      .then((cloudContis) => {
        if (cancelled) return
        const diag = getCloudSyncDiagnostics()
        setNeedsTeamColumnSql(!diag.hasTeamIdColumn)
        if (cloudContis === null) {
          if (diag.lastError) {
            setSyncError(diag.lastError)
            setSyncStatus('error')
          }
          return
        }
        cloudHydratedRef.current = true
        setCloudHydrated(true)
        if (cloudContis.length > 0) {
          const nextList = mergeRemoteAndLocalContis(contisRef.current, cloudContis, {
            preferLocalDirty: hasUnsavedChangesRef.current,
            userId: user.id,
            preserveLocalTeamId: !diag.hasTeamIdColumn,
          })
          contisRef.current = nextList
          saveContisToLocal(nextList, user.id)
          setContis(nextList)
          setActiveContiId((prev) => (nextList.some((c) => c.id === prev) ? prev : nextList[0].id))
          setSyncError('')
          setSyncStatus('synced')
          if (hasUnsavedChangesRef.current) {
            flushContisToCloud(nextList, user.id, dirtyVersionRef.current)
          }
        } else if (contisRef.current.length > 0) {
          // Brand-new authenticated cloud account: seed cloud once with initial contis
          const v = dirtyVersionRef.current + 1
          dirtyVersionRef.current = v
          hasUnsavedChangesRef.current = true
          flushContisToCloud(contisRef.current, user.id, v)
        } else {
          setSyncStatus('synced')
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [authReady, user?.id, flushContisToCloud])

  // Backfill leader's teamId onto any owned contis missing teamId so approved team members see them right away
  useEffect(() => {
    if (!isSupabaseConfigured || !authReady || !cloudHydrated || !user?.id) return
    if (!getCloudSyncDiagnostics().hasTeamIdColumn) return
    const ownedTeam =
      teams.find((t) => t.id === activeTeamId && t.ownerId === user.id) ||
      teams.find((t) => t.ownerId === user.id)
    if (!ownedTeam?.id) return

    const needsBackfill = contisRef.current.some(
      (c) => (!c.ownerId || c.ownerId === user.id) && c.teamId === undefined
    )
    if (!needsBackfill) return

    const updated = contisRef.current.map((c) =>
      (!c.ownerId || c.ownerId === user.id) && c.teamId === undefined
        ? { ...c, ownerId: user.id, teamId: ownedTeam.id }
        : c
    )
    const v = dirtyVersionRef.current + 1
    dirtyVersionRef.current = v
    hasUnsavedChangesRef.current = true
    contisRef.current = updated
    saveContisToLocal(updated, user.id)
    setContis(updated)
    flushContisToCloud(updated, user.id, v)
  }, [authReady, cloudHydrated, user?.id, teams, activeTeamId, flushContisToCloud])

  // Live Conti Sync Subscription (Supabase Realtime + focus/visibility/online + 5s foreground poll + cross-tab storage)
  useEffect(() => {
    if (isSupabaseConfigured && !authReady) return
    return subscribeContisUpdates(user?.id || '', (remoteContis, source, pullStartedAt) => {
      if (source === 'cloud' && !cloudHydratedRef.current) return
      if (remoteContis.length > 0 || source === 'cloud') {
        applyRemoteContis(remoteContis, source, pullStartedAt)
      }
    })
  }, [authReady, user?.id, applyRemoteContis])

  // Flush any pending debounced cloud save immediately when switching away or closing the iPad app
  useEffect(() => {
    if (!isSupabaseConfigured || !authReady || !user?.id) return
    const flushPendingNow = () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
        flushContisToCloud(contisRef.current, user.id, dirtyVersionRef.current)
      } else if (hasUnsavedChangesRef.current && inFlightSavesRef.current === 0) {
        flushContisToCloud(contisRef.current, user.id, dirtyVersionRef.current)
      }
    }
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') flushPendingNow()
    }
    window.addEventListener('pagehide', flushPendingNow)
    document.addEventListener('visibilitychange', onVisChange)
    return () => {
      window.removeEventListener('pagehide', flushPendingNow)
      document.removeEventListener('visibilitychange', onVisChange)
    }
  }, [authReady, user?.id, flushContisToCloud])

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
    () => (isDemoEditor ? demoConti : contis.find((c) => c.id === activeContiId) || contis[0]),
    [isDemoEditor, demoConti, contis, activeContiId]
  )

  useEffect(() => {
    if (!activeConti?.songs?.length) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    cacheContiSheetsOffline(activeConti).catch(() => {})
  }, [activeConti])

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
    setAuthReady(true)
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
    closeModal()
    enterNativeFullscreen()
    setIsDemoViewer(false)
    setIsPreviewViewer(true)
  }

  const openDemoViewer = () => {
    dismissWelcome()
    closeModal()
    enterNativeFullscreen()
    setViewerShareId(null)
    setIsPreviewViewer(false)
    setIsDemoViewer(true)
  }

  const openSharedViewer = (shareId) => {
    closeModal()
    enterNativeFullscreen()
    setViewerShareId(shareId)
    setIsDemoViewer(false)
    setIsPreviewViewer(false)
    const nextUrl = `${window.location.pathname}?view=${encodeURIComponent(shareId)}`
    window.history.pushState({}, '', nextUrl)
  }

  const goHome = () => {
    exitNativeFullscreen()
    setViewerShareId(null)
    setIsPreviewViewer(false)
    setIsDemoViewer(false)
    setIsDemoEditor(false)
    setSidebarOpenMobile(false)
    setActivePage('home')
    if (window.location.search || window.location.hash) {
      window.history.pushState({}, '', window.location.pathname)
    }
  }

  const backToEditor = () => {
    exitNativeFullscreen()
    const enteringDemoEditor = isDemoViewer || (!user && contis.length === 0)
    if (enteringDemoEditor) {
      setIsDemoEditor(true)
      setActiveContiId(demoConti.id)
      setActiveSongId((prev) =>
        demoConti.songs.some((s) => s.id === prev) ? prev : demoConti.songs[0]?.id || ''
      )
    }
    setViewerShareId(null)
    setIsPreviewViewer(false)
    setIsDemoViewer(false)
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

  const isContiOwner = useCallback(
    (conti) => !conti?.ownerId || !user?.id || conti.ownerId === user.id,
    [user?.id]
  )

  const canEditActiveConti = isContiOwner(activeConti)
  const sharedNoteTimersRef = useRef({})

  const handleOpenSearchModal = useCallback(() => {
    if (activeConti && !isContiOwner(activeConti)) {
      setSharedNotice(
        '노래 추가·삭제는 콘티를 만든 인도자만 할 수 있습니다. 본인이 만든 콘티를 선택하거나 새 콘티를 만들어 추가해 주세요.'
      )
      return
    }
    setSearchPrefill({ query: '', key: '', tab: 'search', targetSongId: null, targetSongTitle: '' })
    setSearchModalOpen(true)
  }, [activeConti, isContiOwner])

  const handleDeleteConti = (contiId) => {
    const target = contis.find((c) => c.id === contiId)
    if (target && !isContiOwner(target)) {
      setSharedNotice('콘티 삭제는 콘티를 만든 인도자만 할 수 있습니다.')
      return
    }
    // Soft delete: move to trash (restorable for 30 days)
    commitLocalContis(
      (prev) => {
        const next = prev.map((c) => (c.id === contiId ? markContiTrashed(c) : c))
        if (activeContiId === contiId) {
          const first = next.find((c) => !isContiTrashed(c))
          setActiveContiId(first?.id || '')
          setActiveSongId(first?.songs?.[0]?.id || '')
        }
        return next
      },
      { immediate: true }
    )
    setSharedNotice('휴지통으로 이동했습니다. 30일 안에 홈의 휴지통에서 복원할 수 있어요.')
  }

  const trashedContis = useMemo(
    () => allContis.filter((c) => isContiTrashed(c) && isContiOwner(c)),
    [allContis, isContiOwner]
  )

  const handleRestoreConti = (contiId) => {
    commitLocalContis(
      (prev) => prev.map((c) => (c.id === contiId ? restoreContiFromTrash(c) : c)),
      { immediate: true }
    )
    setSharedNotice('휴지통에서 복원했습니다.')
  }

  const handlePurgeConti = useCallback(
    (contiIds) => {
      const ids = new Set(Array.isArray(contiIds) ? contiIds : [contiIds])
      if (!ids.size) return
      commitLocalContis((prev) => prev.filter((c) => !ids.has(c.id)), { immediate: true })
      if (isSupabaseConfigured && user?.id) {
        ids.forEach((id) => deleteContiFromCloud(user.id, id).catch(() => {}))
      }
    },
    [commitLocalContis, user?.id]
  )

  // Auto-purge owned trash older than retention
  useEffect(() => {
    if (!user?.id) return
    const expired = allContis
      .filter((c) => isContiTrashed(c) && isContiOwner(c) && getTrashDaysLeft(c) <= 0)
      .map((c) => c.id)
    if (expired.length) handlePurgeConti(expired)
  }, [allContis, user?.id, isContiOwner, handlePurgeConti])

  const updateActiveConti = useCallback(
    (updater, options = {}) => {
      if (!activeConti) return
      const nowIso = new Date().toISOString()
      commitLocalContis(
        (prev) =>
          prev.map((c) => {
            if (c.id !== activeConti.id) return c
            const updated = typeof updater === 'function' ? updater(c) : { ...c, ...updater }
            return {
              ...updated,
              ownerId: updated.ownerId || user?.id || null,
              teamId: updated.teamId !== undefined ? updated.teamId : activeTeamIdRef.current || null,
              updatedAt: nowIso,
            }
          }),
        options
      )
    },
    [activeConti, commitLocalContis, user?.id]
  )

  const handleChangeContiTeam = useCallback(
    (contiId, nextTeamId) => {
      if (!contiId) return
      const target = contisRef.current.find((c) => c.id === contiId)
      if (target && !isContiOwner(target)) {
        setSharedNotice('공유할 찬양팀 변경은 콘티를 만든 인도자만 할 수 있습니다.')
        return
      }
      const resolvedTeamId = nextTeamId || null
      const nowIso = new Date().toISOString()
      rememberContiTeamId(contiId, resolvedTeamId)
      commitLocalContis(
        (prev) =>
          prev.map((c) =>
            c.id === contiId
              ? {
                  ...c,
                  ownerId: c.ownerId || user?.id || null,
                  teamId: resolvedTeamId,
                  updatedAt: nowIso,
                }
              : c
          ),
        { immediate: true, reprobeTeamColumn: Boolean(resolvedTeamId) }
      )
      const chosenTeam = teams.find((t) => t.id === resolvedTeamId)
      if (chosenTeam) {
        setSharedNotice(`「${chosenTeam.name}」 찬양팀과 이 콘티를 실시간 공유하도록 설정했습니다.`)
      } else {
        setSharedNotice("이 콘티를 '나만 보기(개인 콘티)'로 설정했습니다.")
      }
    },
    [commitLocalContis, isContiOwner, teams, user?.id]
  )

  const regularContis = useMemo(
    () => contis.filter((c) => !isSongbookRecord(c)),
    [contis]
  )

  const songbooks = useMemo(
    () => contis.filter((c) => isSongbookRecord(c)),
    [contis]
  )

  const teamLibrarySongs = useMemo(
    () => buildTeamSongLibrary(contis, savedLibrary, teams),
    [contis, savedLibrary, teams]
  )

  const songHistoryMap = useMemo(() => buildSongHistoryMap(regularContis), [regularContis])

  const handleCreateSongbook = useCallback(
    ({ title, subtitle, coverId }) => {
      if (!user?.id) {
        setSongbookModalOpen(false)
        setTeamModalOpen(true)
        return ''
      }
      const newBook = createSongbookRecord({
        title,
        subtitle,
        coverId,
        ownerId: user.id,
        ownerName: user.name || '나만의 악보집',
        songs: [],
      })
      commitLocalContis((prev) => [newBook, ...prev], { immediate: true })
      return newBook.id
    },
    [commitLocalContis, user?.id, user?.name]
  )

  const handleUpdateSongbook = useCallback(
    (bookId, updater) => {
      if (!bookId || typeof updater !== 'function') return
      commitLocalContis(
        (prev) => prev.map((c) => (c.id === bookId ? updater(c) : c)),
        { immediate: true }
      )
    },
    [commitLocalContis]
  )

  const handleAddSongsToSongbook = useCallback(
    (bookId, songsToAdd = []) => {
      if (!bookId || !Array.isArray(songsToAdd) || songsToAdd.length === 0) return
      const nowIso = new Date().toISOString()
      const stamped = songsToAdd.map((s, idx) => ({
        ...s,
        id: s.id || `sb-song-${Date.now().toString(36)}-${idx}`,
      }))
      commitLocalContis(
        (prev) =>
          prev.map((c) =>
            c.id === bookId
              ? { ...c, songs: [...(c.songs || []), ...stamped], updatedAt: nowIso }
              : c
          ),
        { immediate: true }
      )
    },
    [commitLocalContis]
  )

  const handleOpenSongbookInMode = useCallback(
    (bookId, targetPage = 'viewer', songId = '') => {
      const found = contis.find((c) => c.id === bookId)
      if (!found) return
      setActiveContiId(found.id)
      const resolvedSongId = songId || found.songs?.[0]?.id || ''
      setActiveSongId(resolvedSongId)
      setSongbookModalOpen(false)
      if (targetPage === 'viewer') {
        setIsPreviewViewer(true)
        setActivePage('viewer')
      } else {
        setIsPreviewViewer(false)
        setActivePage('editor')
      }
    },
    [contis]
  )

  const handlePrintSongbook = useCallback(
    (bookId) => {
      const found = contis.find((c) => c.id === bookId)
      if (!found) return
      setActiveContiId(found.id)
      setActiveSongId(found.songs?.[0]?.id || '')
      setSongbookModalOpen(false)
      setPrintModalOpen(true)
    },
    [contis]
  )

  const handleShareSongbook = useCallback(
    (bookId) => {
      const found = contis.find((c) => c.id === bookId)
      if (!found) return
      setActiveContiId(found.id)
      setActiveSongId(found.songs?.[0]?.id || '')
      setSongbookModalOpen(false)
      setShareModalOpen(true)
    },
    [contis]
  )

  const handleSearchSheetForSongbook = useCallback(
    (bookId) => {
      const found = contis.find((c) => c.id === bookId)
      if (!found) return
      setActiveContiId(found.id)
      setActiveSongId(found.songs?.[0]?.id || '')
      setSongbookModalOpen(false)
      setActivePage('editor')
      setSearchPrefill({ query: '', key: '', tab: 'search', targetSongId: null, targetSongTitle: '' })
      setSearchModalOpen(true)
    },
    [contis]
  )

  const handleCopySongbookToConti = useCallback(
    (book) => {
      if (!book) return
      const today = new Date().toISOString().slice(0, 10)
      const nowIso = new Date().toISOString()
      const clonedSongs = (book.songs || []).map((s, idx) => ({
        ...s,
        id: `song-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      }))
      const newConti = {
        id: `conti-${Date.now()}`,
        ownerId: user?.id || null,
        teamId: activeTeamIdRef.current || null,
        title: `${book.title} (예배 콘티)`,
        date: today,
        leader: user?.name || '찬양 인도자',
        theme: book.theme || '',
        notes: '',
        songs: clonedSongs,
        updatedAt: nowIso,
      }
      commitLocalContis((prev) => [newConti, ...prev], { immediate: true })
      setActiveContiId(newConti.id)
      setActiveSongId(clonedSongs[0]?.id || '')
    },
    [commitLocalContis, user?.id, user?.name]
  )

  const archiveSongsToLibraryState = useCallback(
    (songsToArchive, sourceConti = activeConti) => {
      if (!Array.isArray(songsToArchive) || songsToArchive.length === 0) return
      setSavedLibrary((prev) => {
        const next = archiveSongsIntoLibrary(prev, songsToArchive, {
          teamId: sourceConti?.teamId || activeTeamIdRef.current || null,
          lastUsedDate: sourceConti?.date || new Date().toISOString().slice(0, 10),
          sourceContiTitle: sourceConti?.title || '',
        })
        saveSavedLibrarySongs(next, userIdRef.current)
        return next
      })
    },
    [activeConti]
  )

  const handleRemoveArchivedSong = useCallback((libraryKey) => {
    setSavedLibrary((prev) => {
      const next = removeLibraryItem(prev, libraryKey)
      saveSavedLibrarySongs(next, userIdRef.current)
      return next
    })
  }, [])

  const handleImportSongsToMyLibrary = useCallback((songsToImport = [], { sourceTitle = '' } = {}) => {
    const valid = Array.isArray(songsToImport) ? songsToImport.filter((s) => s && s.title) : []
    if (valid.length === 0) return 0
    setSavedLibrary((prev) => {
      const next = archiveSongsIntoLibrary(prev, valid, {
        teamId: null,
        lastUsedDate: new Date().toISOString().slice(0, 10),
        sourceContiTitle: sourceTitle || '공유받은 악보 보관함',
      })
      saveSavedLibrarySongs(next, userIdRef.current)
      return next
    })
    return valid.length
  }, [])

  const handleCloseSharedLibrary = useCallback(() => {
    setSharedLibraryId(null)
    try {
      const url = new URL(window.location.href)
      if (url.searchParams.has('library')) {
        url.searchParams.delete('library')
        window.history.replaceState({}, '', url.pathname + url.search + url.hash)
      }
    } catch {
      // ignore history errors
    }
  }, [])

  const handleCreateConti = (template = null) => {
    const today = new Date().toISOString().slice(0, 10)
    const nowIso = new Date().toISOString()
    const presetTitle =
      typeof template === 'string' && template.trim()
        ? `${today} ${template.trim()}`
        : '새 예배 찬양 콘티'
    const newConti = {
      id: `conti-${Date.now()}`,
      ownerId: user?.id || null,
      teamId: activeTeamIdRef.current || null,
      title: presetTitle,
      date: today,
      leader: user?.name || '찬양 인도자',
      theme: typeof template === 'string' && template.trim() ? template.trim() : '',
      notes: '',
      songs: [],
      updatedAt: nowIso,
    }
    commitLocalContis((prev) => [newConti, ...prev], { immediate: true })
    setActiveContiId(newConti.id)
    setActiveSongId('')
    setActivePage('editor')
    setSearchModalOpen(true)
  }

  const handleDuplicateConti = (contiId) => {
    const src = contis.find((c) => c.id === contiId)
    if (!src) return
    const today = new Date().toISOString().slice(0, 10)
    const nowIso = new Date().toISOString()
    const clone = {
      ...src,
      id: `conti-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      ownerId: user?.id || null,
      teamId: activeTeamIdRef.current || src.teamId || null,
      title: `${src.title || '예배 콘티'} (복사본)`,
      date: today,
      leader: user?.name || src.leader || '찬양 인도자',
      notes: '',
      songs: (src.songs || []).map((s, idx) => ({
        ...s,
        id: `song-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        annotations: {
          shared: s.annotations?.shared || emptyLayer(),
          personal: emptyLayer(),
        },
      })),
      updatedAt: nowIso,
    }
    commitLocalContis((prev) => [clone, ...prev], { immediate: true })
    setActiveContiId(clone.id)
    setActiveSongId(clone.songs[0]?.id || '')
    setSharedNotice(`「${src.title}」 콘티를 복제했습니다.`)
  }

  const handleTogglePracticeCheck = (contiId) => {
    if (!user?.name && !user?.id) return
    const actorName = user?.name || user?.email?.split('@')[0] || '팀원'
    const actorKey = user?.id || actorName
    commitLocalContis(
      (prev) =>
        prev.map((c) => {
          if (c.id !== contiId) return c
          const meta = getContiStageMeta(c)
          const exists = meta.practiced.some((p) => (p.id || p.name) === actorKey || p.name === actorName)
          const nextPracticed = exists
            ? meta.practiced.filter((p) => (p.id || p.name) !== actorKey && p.name !== actorName)
            : [...meta.practiced, { id: actorKey, name: actorName, at: new Date().toISOString() }]
          return setContiStageMeta(c, { ...meta, practiced: nextPracticed })
        }),
      { immediate: true }
    )
  }

  const handleUpdateContiRoster = (contiId, nextRoster) => {
    const target = contis.find((c) => c.id === contiId)
    if (target && !isContiOwner(target)) {
      setSharedNotice('봉사자 배정은 콘티를 만든 인도자만 수정할 수 있습니다.')
      return
    }
    commitLocalContis(
      (prev) =>
        prev.map((c) => {
          if (c.id !== contiId) return c
          const meta = getContiStageMeta(c)
          return setContiStageMeta(c, { ...meta, roster: nextRoster })
        }),
      { immediate: true }
    )
  }

  const handleCreateContiWithSong = (song, { keepLibraryOpen = false } = {}) => {
    const today = new Date().toISOString().slice(0, 10)
    const nowIso = new Date().toISOString()
    const newConti = {
      id: `conti-${Date.now()}`,
      ownerId: user?.id || null,
      teamId: activeTeamIdRef.current || null,
      title: '새 예배 찬양 콘티',
      date: today,
      leader: user?.name || '찬양 인도자',
      theme: '',
      notes: '',
      songs: [song],
      updatedAt: nowIso,
    }
    commitLocalContis((prev) => [newConti, ...prev], { immediate: true })
    archiveSongsToLibraryState([song], newConti)
    setActiveContiId(newConti.id)
    setActiveSongId(song.id)
    if (!keepLibraryOpen) {
      setLibraryModalOpen(false)
      setActivePage('editor')
    }
    return newConti.id
  }

  const handleAddSongToTargetConti = (targetContiId, song) => {
    if (!song) return null
    if (!targetContiId || targetContiId === '__NEW__') {
      return handleCreateContiWithSong(song, { keepLibraryOpen: true })
    }
    const targetConti = contis.find((c) => c.id === targetContiId)
    if (!targetConti) {
      return handleCreateContiWithSong(song, { keepLibraryOpen: true })
    }
    if (!isContiOwner(targetConti)) {
      setSharedNotice('노래 추가는 해당 콘티를 만든 인도자만 할 수 있습니다.')
      return null
    }
    const nowIso = new Date().toISOString()
    commitLocalContis(
      (prev) =>
        prev.map((c) =>
          c.id === targetContiId
            ? { ...c, songs: [...(c.songs || []), song], updatedAt: nowIso }
            : c
        ),
      { immediate: true }
    )
    archiveSongsToLibraryState([song], targetConti)
    setActiveContiId(targetContiId)
    setActiveSongId(song.id)
    return targetContiId
  }

  const handleAddSongsToTargetConti = (targetContiId, songsToAdd = [], { newContiTitle = '' } = {}) => {
    const valid = Array.isArray(songsToAdd) ? songsToAdd.filter(Boolean) : []
    if (valid.length === 0) return null

    if (!targetContiId || targetContiId === '__NEW__' || !contis.some((c) => c.id === targetContiId)) {
      const today = new Date().toISOString().slice(0, 10)
      const nowIso = new Date().toISOString()
      const newConti = {
        id: `conti-${Date.now()}`,
        ownerId: user?.id || null,
        teamId: activeTeamIdRef.current || null,
        title: newContiTitle || '새 예배 찬양 콘티',
        date: today,
        leader: user?.name || '찬양 인도자',
        theme: '',
        notes: '',
        songs: valid,
        updatedAt: nowIso,
      }
      commitLocalContis((prev) => [newConti, ...prev], { immediate: true })
      archiveSongsToLibraryState(valid, newConti)
      setActiveContiId(newConti.id)
      setActiveSongId(valid[0].id)
      return newConti.id
    }

    const targetConti = contis.find((c) => c.id === targetContiId)
    if (!isContiOwner(targetConti)) {
      setSharedNotice('노래 추가는 해당 콘티를 만든 인도자만 할 수 있습니다.')
      return null
    }
    const nowIso = new Date().toISOString()
    commitLocalContis(
      (prev) =>
        prev.map((c) =>
          c.id === targetContiId
            ? { ...c, songs: [...(c.songs || []), ...valid], updatedAt: nowIso }
            : c
        ),
      { immediate: true }
    )
    archiveSongsToLibraryState(valid, targetConti)
    setActiveContiId(targetContiId)
    setActiveSongId(valid[0].id)
    return targetContiId
  }

  const handleSearchSheetFromRecommended = (title, key) => {
    setRecommendedModalOpen(false)
    setSearchPrefill({
      query: title || '',
      key: key || '',
      tab: 'search',
      targetSongId: null,
      targetSongTitle: '',
    })
    setActivePage('editor')
    setSearchModalOpen(true)
  }

  const handleSearchSheetForCurrentSong = useCallback(
    (song) => {
      if (!canEditActiveConti || !song) return
      setSearchPrefill({
        query: song.title || '',
        key: song.key || '',
        tab: 'search',
        targetSongId: song.id,
        targetSongTitle: song.title || '',
      })
      setSearchModalOpen(true)
    },
    [canEditActiveConti, setSearchModalOpen]
  )

  const handleUploadSheetForCurrentSong = useCallback(
    (song) => {
      if (!canEditActiveConti || !song) return
      setSearchPrefill({
        query: song.title || '',
        key: song.key || '',
        tab: 'import',
        targetSongId: song.id,
        targetSongTitle: song.title || '',
      })
      setSearchModalOpen(true)
    },
    [canEditActiveConti, setSearchModalOpen]
  )

  const handleApplySheetToTargetSong = (targetSongId, incomingSongs) => {
    const list = Array.isArray(incomingSongs) ? incomingSongs.filter(Boolean) : [incomingSongs].filter(Boolean)
    if (!targetSongId || list.length === 0) return
    if (!canEditActiveConti) {
      setSharedNotice('악보 적용은 콘티를 만든 인도자만 할 수 있습니다.')
      return
    }
    const primary = list[0]
    const extras = list.slice(1)
    let mergedPrimary = null
    updateActiveConti(
      (c) => {
        const idx = c.songs.findIndex((s) => s.id === targetSongId)
        if (idx === -1) return { ...c, songs: [...c.songs, ...list] }
        const current = c.songs[idx]
        mergedPrimary = {
          ...current,
          sheetType: primary.sheetType || 'image',
          imageUrl: primary.imageUrl || '',
          fallbackImageUrl: primary.fallbackImageUrl || '',
          originalImageUrl: primary.originalImageUrl || '',
          sections: primary.sections || current.sections,
          catalogId: primary.catalogId || current.catalogId,
          chordChartText: primary.chordChartText ?? current.chordChartText,
          artist: current.artist || primary.artist || '',
          key: primary.key || current.key || 'G',
          originalKey: primary.originalKey || primary.key || current.originalKey || current.key || 'G',
          bpm: current.bpm || primary.bpm || 76,
          youtubeUrl: current.youtubeUrl || primary.youtubeUrl || '',
          leaderNote: current.leaderNote || primary.leaderNote || '',
        }
        const nextSongs = [...c.songs]
        nextSongs.splice(idx, 1, mergedPrimary, ...extras)
        return { ...c, songs: nextSongs }
      },
      { immediate: true }
    )
    archiveSongsToLibraryState([mergedPrimary || primary, ...extras])
    setActiveSongId(targetSongId)
    setActivePage('editor')
  }

  const handleAddSong = (song) => {
    if (!canEditActiveConti) {
      setSharedNotice('노래 추가는 콘티를 만든 인도자만 할 수 있습니다.')
      return
    }
    updateActiveConti((c) => ({ ...c, songs: [...c.songs, song] }), { immediate: true })
    archiveSongsToLibraryState([song])
    setActiveSongId(song.id)
    setActivePage('editor')
  }

  const handleAddSongs = (songs) => {
    if (!songs || songs.length === 0) return
    if (!canEditActiveConti) {
      setSharedNotice('노래 추가는 콘티를 만든 인도자만 할 수 있습니다.')
      return
    }
    updateActiveConti((c) => ({ ...c, songs: [...c.songs, ...songs] }), { immediate: true })
    archiveSongsToLibraryState(songs)
    setActiveSongId(songs[0].id)
    setActivePage('editor')
  }

  const handleUpdateSong = (songId, patch) => {
    if (!canEditActiveConti) {
      setSharedNotice('곡 정보 수정은 콘티를 만든 인도자만 할 수 있습니다.')
      return
    }
    const existing = activeConti?.songs?.find((s) => s.id === songId)
    if (existing) {
      archiveSongsToLibraryState([{ ...existing, ...patch }])
    }
    updateActiveConti((c) => ({
      ...c,
      songs: c.songs.map((s) => (s.id === songId ? { ...s, ...patch } : s)),
    }))
  }

  const handleMoveSong = (fromIdx, toIdx) => {
    if (!canEditActiveConti) {
      setSharedNotice('곡 순서 변경은 콘티를 만든 인도자만 할 수 있습니다.')
      return
    }
    updateActiveConti(
      (c) => {
        if (toIdx < 0 || toIdx >= c.songs.length) return c
        const next = [...c.songs]
        const [moved] = next.splice(fromIdx, 1)
        next.splice(toIdx, 0, moved)
        return { ...c, songs: next }
      },
      { immediate: true }
    )
  }

  const handleDeleteSong = (songId) => {
    if (!canEditActiveConti) {
      setSharedNotice('노래 삭제는 콘티를 만든 인도자만 할 수 있습니다.')
      return
    }
    updateActiveConti(
      (c) => ({
        ...c,
        songs: c.songs.filter((s) => s.id !== songId),
      }),
      { immediate: true }
    )
  }

  const handleImportConti = (imported) => {
    const newId = `conti-imp-${Date.now()}`
    const normalized = {
      ...imported,
      id: newId,
      ownerId: user?.id || null,
      teamId: activeTeamIdRef.current || null,
      updatedAt: new Date().toISOString(),
    }
    commitLocalContis((prev) => [normalized, ...prev], { immediate: true })
    setActiveContiId(newId)
    setActiveSongId(normalized.songs?.[0]?.id || '')
    setActivePage('editor')
  }

  // Push team member's shared annotations to Supabase via secure RPC (never alters song list!)
  const pushTeamSharedAnnotations = useCallback(
    (contiId, songId, sharedLayer, { immediate = false } = {}) => {
      if (!isSupabaseConfigured || !user?.id || !contiId || !songId) return
      const key = `${contiId}::${songId}`
      const execute = async () => {
        inFlightSavesRef.current += 1
        setSyncStatus('saving')
        try {
          const res = await saveSharedSongAnnotationsToCloud(contiId, songId, sharedLayer)
          if (res?.ok) {
            setSyncError('')
            setSyncStatus('synced')
          } else if (res?.missingRpc) {
            setNeedsTeamColumnSql(true)
            setSyncError(res.error || '팀 공유 노트 저장을 위해 Supabase SQL을 한 번 실행해 주세요.')
            setSyncStatus('error')
          } else if (!res?.skipped) {
            setSyncError(res?.error || '팀 공유 노트 저장에 실패했습니다.')
            setSyncStatus('error')
          }
        } catch (err) {
          setSyncError(err?.message || '팀 공유 노트 저장 중 오류가 발생했습니다.')
          setSyncStatus('error')
        } finally {
          inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1)
        }
      }

      if (sharedNoteTimersRef.current[key]) {
        clearTimeout(sharedNoteTimersRef.current[key])
        delete sharedNoteTimersRef.current[key]
      }
      if (immediate) {
        execute()
      } else {
        setSyncStatus('saving')
        sharedNoteTimersRef.current[key] = setTimeout(() => {
          delete sharedNoteTimersRef.current[key]
          execute()
        }, 300)
      }
    },
    [user?.id]
  )

  const applySongAnnotationsSnapshot = useCallback(
    (contiId, songId, nextSnapshot, targetLayer, { immediate = false } = {}) => {
      const targetConti = contisRef.current.find((c) => c.id === contiId)
      if (!targetConti) return

      // Personal layer ALWAYS stays private on this device (never uploaded to Supabase!)
      if (targetLayer === 'personal') {
        savePersonalAnnotationsForSong(contiId, songId, nextSnapshot.personal)
        const nextContis = contisRef.current.map((c) =>
          c.id === contiId
            ? {
                ...c,
                songs: c.songs.map((s) => (s.id === songId ? { ...s, annotations: nextSnapshot } : s)),
              }
            : c
        )
        contisRef.current = nextContis
        saveContisToLocal(nextContis, userIdRef.current)
        setContis(nextContis)
        return
      }

      // Shared layer: visible to the whole worship team!
      if (isContiOwner(targetConti)) {
        updateActiveConti(
          (c) => ({
            ...c,
            songs: c.songs.map((s) => (s.id === songId ? { ...s, annotations: nextSnapshot } : s)),
          }),
          { immediate }
        )
      } else {
        // Approved team member on another leader's shared conti: update locally & sync via secure RPC!
        lastLocalEditAtRef.current = Date.now()
        const nowIso = new Date().toISOString()
        const nextContis = contisRef.current.map((c) =>
          c.id === contiId
            ? {
                ...c,
                updatedAt: nowIso,
                songs: c.songs.map((s) => (s.id === songId ? { ...s, annotations: nextSnapshot } : s)),
              }
            : c
        )
        contisRef.current = nextContis
        saveContisToLocal(nextContis, userIdRef.current)
        setContis(nextContis)
        pushTeamSharedAnnotations(contiId, songId, nextSnapshot.shared, { immediate })
      }
    },
    [isContiOwner, updateActiveConti, pushTeamSharedAnnotations]
  )

  const mutateSongAnnotations = useCallback(
    (songId, targetLayer, mutator, { immediate = false } = {}) => {
      if (!songId || !activeConti) return
      const target = activeConti.songs.find((s) => s.id === songId)
      if (!target) return

      const prevSnapshot = cloneAnnotations(target.annotations)
      const nextSnapshot = mutator(cloneAnnotations(target.annotations))

      setHistoryMap((h) => {
        const entry = h[songId] || { past: [], future: [] }
        return {
          ...h,
          [songId]: {
            past: [...entry.past.slice(-29), { snapshot: prevSnapshot, layer: targetLayer }],
            future: [],
          },
        }
      })

      applySongAnnotationsSnapshot(activeConti.id, songId, nextSnapshot, targetLayer, { immediate })
    },
    [activeConti, applySongAnnotationsSnapshot]
  )

  const handleViewerUpdateSharedAnnotations = useCallback(
    (songId, nextSharedLayer, { immediate = false } = {}) => {
      if (!activeConti || !songId) return
      const target = activeConti.songs.find((s) => s.id === songId)
      if (!target) return
      const nextSnapshot = {
        shared: nextSharedLayer,
        personal: cloneAnnotations(target.annotations).personal,
      }
      applySongAnnotationsSnapshot(activeConti.id, songId, nextSnapshot, 'shared', { immediate })
    },
    [activeConti, applySongAnnotationsSnapshot]
  )

  const handleAddStroke = useCallback(
    (songId, layer, stroke) => {
      mutateSongAnnotations(songId, layer, (ann) => {
        ann[layer] = ann[layer] || emptyLayer()
        ann[layer].strokes.push(stroke)
        return ann
      })
    },
    [mutateSongAnnotations]
  )

  const handleAddStamp = useCallback(
    (songId, layer, stamp) => {
      mutateSongAnnotations(
        songId,
        layer,
        (ann) => {
          ann[layer] = ann[layer] || emptyLayer()
          ann[layer].stamps.push(stamp)
          return ann
        },
        { immediate: true }
      )
    },
    [mutateSongAnnotations]
  )

  const handleAddText = useCallback(
    (songId, layer, textNote) => {
      mutateSongAnnotations(
        songId,
        layer,
        (ann) => {
          ann[layer] = ann[layer] || emptyLayer()
          ann[layer].texts.push(textNote)
          return ann
        },
        { immediate: true }
      )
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
      mutateSongAnnotations(songId, layer, (ann) => {
        ann[layer] = nextLayer
        return ann
      })
    },
    [activeConti, mutateSongAnnotations]
  )

  const handleUndo = useCallback(() => {
    if (!activeSong || !activeConti) return
    const entry = historyMap[activeSong.id]
    if (!entry || entry.past.length === 0) return

    const prevItem = entry.past[entry.past.length - 1]
    const previous = prevItem?.snapshot || prevItem
    const layer = prevItem?.layer || activeLayer
    const current = cloneAnnotations(activeSong.annotations)

    setHistoryMap((h) => ({
      ...h,
      [activeSong.id]: {
        past: entry.past.slice(0, -1),
        future: [{ snapshot: current, layer }, ...entry.future.slice(0, 29)],
      },
    }))

    applySongAnnotationsSnapshot(activeConti.id, activeSong.id, previous, layer, { immediate: true })
  }, [activeSong, activeConti, activeLayer, historyMap, applySongAnnotationsSnapshot])

  const handleRedo = useCallback(() => {
    if (!activeSong || !activeConti) return
    const entry = historyMap[activeSong.id]
    if (!entry || entry.future.length === 0) return

    const nextItem = entry.future[0]
    const next = nextItem?.snapshot || nextItem
    const layer = nextItem?.layer || activeLayer
    const current = cloneAnnotations(activeSong.annotations)

    setHistoryMap((h) => ({
      ...h,
      [activeSong.id]: {
        past: [...entry.past.slice(-29), { snapshot: current, layer }],
        future: entry.future.slice(1),
      },
    }))

    applySongAnnotationsSnapshot(activeConti.id, activeSong.id, next, layer, { immediate: true })
  }, [activeSong, activeConti, activeLayer, historyMap, applySongAnnotationsSnapshot])

  const handleClearLayer = () => {
    if (!activeSong) return
    mutateSongAnnotations(
      activeSong.id,
      activeLayer,
      (ann) => {
        ann[activeLayer] = emptyLayer()
        return ann
      },
      { immediate: true }
    )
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
        return
      }
      const turnDir = resolvePageTurnKey(e, { allowArrowUpDown: false, allowSpace: false })
      if (turnDir === 'prev') {
        e.preventDefault()
        goPrevSong()
      } else if (turnDir === 'next') {
        e.preventDefault()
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
  if (viewerShareId || isPreviewViewer || isDemoViewer) {
    return (
      <>
        <ViewerPage
          shareId={viewerShareId}
          previewConti={
            isDemoViewer || isDemoEditor ? demoConti : isPreviewViewer ? activeConti : null
          }
          initialSongIndex={activeSongIndex >= 0 ? activeSongIndex : 0}
          user={user}
          stageDark={stageDark}
          onToggleStageDark={() => setStageDark((d) => !d)}
          onAuthChange={handleAuthChange}
          onOpenAuthModal={() => setTeamModalOpen(true)}
          onGoHome={goHome}
          onBackToEditor={backToEditor}
          onUpdateSharedAnnotations={handleViewerUpdateSharedAnnotations}
        />
        <TeamAuthModal
          isOpen={teamModalOpen}
          onClose={() => setTeamModalOpen(false)}
          user={user}
          teams={teams}
          activeTeamId={activeTeamId}
          onSelectTeam={setActiveTeamId}
          onAuthChange={handleAuthChange}
          onRefreshTeams={handleRefreshTeams}
          passwordRecoveryMode={passwordRecoveryMode}
          onPasswordRecoveryDone={() => setPasswordRecoveryMode(false)}
        />
      </>
    )
  }

  const activeTeam = teams.find((t) => t.id === activeTeamId) || teams[0] || null
  const pendingRequests = user
    ? teams
        .filter((t) => t.ownerId === user.id)
        .flatMap((t) =>
          (t.members || [])
            .filter((m) => m.status === 'pending')
            .map((member) => ({
              teamId: t.id,
              teamName: t.name,
              member,
            }))
        )
    : []
  const pendingCount = pendingRequests.length

  const handleQuickMemberAction = async (teamId, memberUserId, action, memberName = '') => {
    if (approvalBusy) return
    setApprovalBusy(true)
    try {
      const data = await manageTeamMember(teamId, memberUserId, action)
      if (Array.isArray(data?.teams)) {
        setTeams(data.teams)
      }
      setSharedNotice(
        action === 'approve'
          ? `${memberName || '팀원'}님의 찬양팀 가입을 승인했습니다!`
          : `${memberName || '팀원'}님의 가입 신청을 거절했습니다.`
      )
    } catch (err) {
      setSharedNotice(err.message || '팀원 상태 변경에 실패했습니다.')
    } finally {
      setApprovalBusy(false)
    }
  }

  const handleApproveAllPending = async () => {
    if (approvalBusy || pendingRequests.length === 0) return
    setApprovalBusy(true)
    try {
      let latestTeams = teams
      for (const req of pendingRequests) {
        const data = await manageTeamMember(req.teamId, req.member.userId, 'approve')
        if (Array.isArray(data?.teams)) latestTeams = data.teams
      }
      setTeams(latestTeams)
      setSharedNotice(`대기 중인 팀원 ${pendingRequests.length}명을 모두 승인했습니다!`)
    } catch (err) {
      setSharedNotice(err.message || '일괄 승인 중 오류가 발생했습니다.')
    } finally {
      setApprovalBusy(false)
    }
  }

  const songHistory = activeSong ? historyMap[activeSong.id] : null
  const canUndo = Boolean(songHistory?.past?.length)
  const canRedo = Boolean(songHistory?.future?.length)

  const sharedOverlays = (
    <Suspense fallback={null}>
      <SearchAddSongModal
        isOpen={searchModalOpen}
        onClose={() => {
          setSearchModalOpen(false)
          setSearchPrefill({
            query: '',
            key: '',
            tab: 'search',
            targetSongId: null,
            targetSongTitle: '',
          })
        }}
        onAddSong={(song) =>
          searchPrefill.targetSongId
            ? handleApplySheetToTargetSong(searchPrefill.targetSongId, song)
            : handleAddSong(song)
        }
        onAddSongs={(songs) =>
          searchPrefill.targetSongId
            ? handleApplySheetToTargetSong(searchPrefill.targetSongId, songs)
            : handleAddSongs(songs)
        }
        librarySongs={teamLibrarySongs}
        initialQuery={searchPrefill.query}
        initialKey={searchPrefill.key}
        initialTab={searchPrefill.tab}
        targetSongTitle={searchPrefill.targetSongTitle}
      />
      <TeamLibraryModal
        isOpen={libraryModalOpen}
        onClose={() => setLibraryModalOpen(false)}
        librarySongs={teamLibrarySongs}
        user={user}
        teams={teams}
        editableContis={regularContis.filter((c) => isContiOwner(c))}
        songbooks={songbooks}
        activeConti={activeConti}
        canAddToActiveConti={canEditActiveConti}
        onAddSongToConti={handleAddSong}
        onAddSongToTargetConti={handleAddSongToTargetConti}
        onAddSongsToTargetConti={handleAddSongsToTargetConti}
        onAddSongsToSongbook={handleAddSongsToSongbook}
        onCreateContiWithSong={handleCreateContiWithSong}
        onOpenTargetConti={(contiId) => {
          if (contiId && contiId !== '__NEW__') {
            setActiveContiId(contiId)
          }
          setLibraryModalOpen(false)
          setActivePage('editor')
        }}
        onRemoveArchivedSong={handleRemoveArchivedSong}
        onImportSongsToMyLibrary={handleImportSongsToMyLibrary}
        onOpenSharedLibraryPreview={(shareId) => {
          setLibraryModalOpen(false)
          setSharedLibraryId(shareId)
        }}
      />
      <SharedLibraryModal
        shareId={sharedLibraryId}
        onClose={handleCloseSharedLibrary}
        user={user}
        onOpenAuthModal={() => setTeamModalOpen(true)}
        onImportSongsToMyLibrary={handleImportSongsToMyLibrary}
        onCreateContiFromSharedSongs={(songsToAdd, title) => {
          const newId = handleAddSongsToTargetConti('__NEW__', songsToAdd, {
            newContiTitle: title || '공유받은 악보 콘티',
          })
          if (newId) {
            setActiveContiId(newId)
            setActivePage('editor')
          }
        }}
      />
      <RecommendedSongsModal
        isOpen={recommendedModalOpen}
        songHistoryMap={songHistoryMap}
        initialDeepLink={recommendedDeepLink}
        onClose={() => {
          setRecommendedModalOpen(false)
          if (recommendedDeepLink) {
            setRecommendedDeepLink(null)
            try {
              const url = new URL(window.location.href)
              url.searchParams.delete('recommended')
              url.searchParams.delete('tab')
              url.searchParams.delete('mode')
              url.searchParams.delete('key')
              url.searchParams.delete('team')
              window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
            } catch {
              // ignore history cleanup failures
            }
          }
        }}
        editableContis={contis.filter((c) => isContiOwner(c))}
        activeConti={activeConti}
        canAddToActiveConti={canEditActiveConti}
        onAddSongsToTargetConti={handleAddSongsToTargetConti}
        onOpenTargetConti={(contiId) => {
          if (contiId && contiId !== '__NEW__') {
            setActiveContiId(contiId)
          }
          setRecommendedModalOpen(false)
          setActivePage('editor')
        }}
        onSearchSheetForSong={handleSearchSheetFromRecommended}
        liveUpdates={liveWorshipUpdates}
        liveLoading={liveWorshipLoading}
        liveError={liveWorshipError}
        onRefreshLiveUpdates={handleRefreshLiveWorshipUpdates}
      />
      <LiveWorshipModal
        isOpen={liveWorshipModalOpen}
        onClose={() => setLiveWorshipModalOpen(false)}
        editableContis={contis.filter((c) => isContiOwner(c))}
        activeConti={activeConti}
        canAddToActiveConti={canEditActiveConti}
        onAddSongsToTargetConti={handleAddSongsToTargetConti}
        onSearchSheetForSong={handleSearchSheetFromRecommended}
        liveUpdates={liveWorshipUpdates}
        liveLoading={liveWorshipLoading}
        liveError={liveWorshipError}
        onRefreshLiveUpdates={handleRefreshLiveWorshipUpdates}
        activeTrackId={activeMusicTrackId}
        onPlayQueue={handlePlayMusicQueue}
      />
      <SermonRecommendModal
        isOpen={sermonRecommendModalOpen}
        onClose={() => setSermonRecommendModalOpen(false)}
        editableContis={contis.filter((c) => isContiOwner(c))}
        activeConti={activeConti}
        canAddToActiveConti={canEditActiveConti}
        onAddSongsToTargetConti={handleAddSongsToTargetConti}
        onSearchSheetForSong={handleSearchSheetFromRecommended}
      />
      <WorshipMusicPlayer
        queue={musicQueue}
        currentIndex={musicIndex}
        queueLabel={musicQueueLabel}
        shuffle={musicShuffle}
        repeat={musicRepeat}
        onChangeIndex={(idx) => setMusicIndex(idx)}
        onToggleShuffle={() => setMusicShuffle((s) => !s)}
        onCycleRepeat={() =>
          setMusicRepeat((r) => (r === 'all' ? 'one' : r === 'one' ? 'off' : 'all'))
        }
        onClose={() => {
          setMusicQueue([])
          setMusicIndex(-1)
        }}
      />
      <ShareModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        conti={activeConti || DEMO_CONTI}
        user={user}
        teams={teams}
        activeTeamId={activeTeamId}
        onOpenTeamModal={() => setTeamModalOpen(true)}
        onOpenViewerPreview={openSharedViewer}
        onImportConti={handleImportConti}
        onChangeContiTeam={handleChangeContiTeam}
      />
      <TeamAuthModal
        isOpen={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        user={user}
        teams={teams}
        activeTeamId={activeTeamId}
        onSelectTeam={setActiveTeamId}
        onAuthChange={handleAuthChange}
        onRefreshTeams={handleRefreshTeams}
        passwordRecoveryMode={passwordRecoveryMode}
        onPasswordRecoveryDone={() => setPasswordRecoveryMode(false)}
        onOpenLegal={(tab) => setLegalModalTab(tab || 'copyright')}
      />
      <PrintSettingsModal
        isOpen={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        conti={activeConti || DEMO_CONTI}
        activeSong={activeSong || DEMO_CONTI.songs[0]}
        printOptions={printOptions}
        setPrintOptions={setPrintOptions}
        onExecutePrint={handleExecutePrint}
      />
      <LyricsPptModal
        isOpen={lyricsPptModalOpen}
        onClose={() => setLyricsPptModalOpen(false)}
        conti={activeConti || DEMO_CONTI}
        librarySongs={teamLibrarySongs}
        onUpdateSong={handleUpdateSong}
      />
      <TrashModal
        isOpen={trashModalOpen && Boolean(user)}
        onClose={() => setTrashModalOpen(false)}
        items={trashedContis}
        onRestore={handleRestoreConti}
        onPurge={handlePurgeConti}
      />
      <MySongbooksModal
        isOpen={songbookModalOpen}
        onClose={() => setSongbookModalOpen(false)}
        user={user}
        songbooks={songbooks}
        librarySongs={teamLibrarySongs}
        onOpenAuth={() => setTeamModalOpen(true)}
        onCreateSongbook={handleCreateSongbook}
        onUpdateSongbook={handleUpdateSongbook}
        onDeleteSongbook={handleDeleteConti}
        onAddSongsToSongbook={handleAddSongsToSongbook}
        onArchiveUploadedSongs={handleImportSongsToMyLibrary}
        onOpenSongbookInMode={handleOpenSongbookInMode}
        onPrintSongbook={handlePrintSongbook}
        onShareSongbook={handleShareSongbook}
        onSearchSheetForSongbook={handleSearchSheetForSongbook}
        onCopySongbookToConti={handleCopySongbookToConti}
      />
      <InstallAppModal
        isOpen={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
        pwa={pwa}
      />
      <UserGuideModal
        isOpen={userGuideOpen}
        onClose={() => setUserGuideOpen(false)}
        user={user}
        onOpenAuth={() => setTeamModalOpen(true)}
        onOpenInstallGuide={() => setInstallGuideOpen(true)}
        onOpenRecommended={() => setRecommendedModalOpen(true)}
      />
      <LegalNoticeModal
        isOpen={Boolean(legalModalTab)}
        initialTab={legalModalTab || 'copyright'}
        onClose={() => setLegalModalTab('')}
      />
      <UpgradeModal
        isOpen={upgradeModalOpen}
        onClose={() => setUpgradeModalOpen(false)}
        user={user}
        entitlement={entitlement}
        onOpenAuth={() => setTeamModalOpen(true)}
        onOpenLegal={(tab) => setLegalModalTab(tab || 'refund')}
        onUnlocked={(rec) => setEntitlementRecord(rec)}
      />
      {isOwnerUser(user) && (
        <AdminModal
          isOpen={adminModalOpen}
          onClose={() => setAdminModalOpen(false)}
          user={user}
        />
      )}
      <WelcomeLandingModal
        isOpen={showWelcome && !activeModal && !user && !viewerShareId}
        stageDark={stageDark}
        onStart={dismissWelcome}
        onOpenAuth={() => {
          dismissWelcome()
          openModal('team')
        }}
      />
      <PrintDocument
        conti={activeConti || DEMO_CONTI}
        activeSongId={activeSong?.id || DEMO_CONTI.songs[0]?.id}
        printOptions={printOptions}
      />
    </Suspense>
  )

  // ==================== APP MAIN HOME MENU PAGE ====================
  if (activePage === 'home') {
    return (
      <>
        <HomePage
          contis={regularContis}
          songbooks={songbooks}
          activeConti={activeConti}
          user={user}
          teams={teams}
          activeTeam={activeTeam}
          libraryCount={teamLibrarySongs.length}
          recommendedCount={totalRecommendedSongCount}
          newReleaseCount={recentNewReleaseCount}
          pendingCount={pendingCount}
          pendingRequests={pendingRequests}
          approvalBusy={approvalBusy}
          syncStatus={syncStatus}
          syncError={syncError}
          needsTeamColumnSql={needsTeamColumnSql}
          stageDark={stageDark}
          pwa={pwa}
          entitlement={entitlement}
          onOpenUpgrade={() => setUpgradeModalOpen(true)}
          isOwner={isOwnerUser(user)}
          onOpenAdmin={() => setAdminModalOpen(true)}
          onManualSync={handleManualSyncAll}
          onCopyTeamSyncSql={handleCopyTeamSyncSql}
          onToggleStageDark={() => setStageDark((d) => !d)}
          onOpenEditor={() => {
            if (!requireActivePlan()) return
            setActivePage('editor')
          }}
          onOpenViewer={openPreviewViewer}
          onOpenDemoViewer={openDemoViewer}
          onOpenSearch={handleOpenSearchModal}
          onOpenLibrary={() => {
            if (!requireActivePlan()) return
            setLibraryModalOpen(true)
          }}
          onOpenSongbooks={() => {
            if (!requireActivePlan()) return
            setSongbookModalOpen(true)
          }}
          trashCount={trashedContis.length}
          onOpenTrash={() => setTrashModalOpen(true)}
          onOpenLegal={(tab) => setLegalModalTab(tab || 'copyright')}
          onOpenRecommended={() => setRecommendedModalOpen(true)}
          onOpenLiveWorship={() => setLiveWorshipModalOpen(true)}
          onOpenSermonRecommend={() => setSermonRecommendModalOpen(true)}
          onOpenLyricsPpt={() => setLyricsPptModalOpen(true)}
          onOpenShare={() => setShareModalOpen(true)}
          onOpenPrint={() => setPrintModalOpen(true)}
          onOpenTeam={() => setTeamModalOpen(true)}
          onOpenInstallGuide={async () => {
            if (pwa.canPromptInstall) {
              const res = await pwa.triggerNativeInstall()
              if (res?.supported) return
            }
            setInstallGuideOpen(true)
          }}
          onOpenUserGuide={() => setUserGuideOpen(true)}
          onQuickMemberAction={handleQuickMemberAction}
          onApproveAllPending={handleApproveAllPending}
          onRefreshTeams={handleRefreshTeams}
          onCreateConti={handleCreateConti}
          onDuplicateConti={handleDuplicateConti}
          onTogglePracticeCheck={handleTogglePracticeCheck}
          onUpdateContiRoster={handleUpdateContiRoster}
          onDeleteConti={handleDeleteConti}
          onChangeContiTeam={handleChangeContiTeam}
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
            <span className="brand-mark brand-mark-logo" aria-hidden="true">
              <img src="./logo.png" alt="워십북 로고" className="brand-logo-img" />
            </span>
            <div className="brand-text">
              <h1>워십북</h1>
              <span>Worship-Book · 스튜디오</span>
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
            id="btn-topbar-lyrics-ppt"
            type="button"
            className="btn-secondary-sm"
            onClick={() => setLyricsPptModalOpen(true)}
            title="완성된 콘티의 가사만 텍스트로 추출하고 방송실용 PPT를 자동 생성합니다"
          >
            <Presentation size={15} />
            <span>가사·PPT</span>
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

      {isDemoEditor && !user && (
        <div id="demo-editor-banner" className="demo-editor-banner no-print" role="status">
          <div className="demo-editor-banner-text">
            <Sparkles size={14} />
            <span>샘플 콘티 체험 중 · 수정 내용은 임시로만 유지되며 저장하려면 로그인하세요</span>
          </div>
          <button
            type="button"
            className="btn-primary-sm"
            onClick={() => openModal('team')}
          >
            로그인 · 회원가입
          </button>
        </div>
      )}

      {pendingRequests.length > 0 && (
        <div id="editor-pending-strip" className="editor-approval-strip no-print" role="status">
          <div className="editor-approval-text">
            <Bell size={14} />
            <span>
              <strong>
                {pendingRequests[0].member.name} ({pendingRequests[0].member.instrument || '팀원'})
              </strong>
              {pendingRequests.length > 1
                ? ` 외 ${pendingRequests.length - 1}명이 팀 가입을 신청했습니다.`
                : `님이 "${pendingRequests[0].teamName}" 가입을 신청했습니다.`}
            </span>
          </div>
          <div className="editor-approval-actions">
            {pendingRequests.length === 1 ? (
              <button
                type="button"
                className="btn-approve-now"
                disabled={approvalBusy}
                onClick={() =>
                  handleQuickMemberAction(
                    pendingRequests[0].teamId,
                    pendingRequests[0].member.userId,
                    'approve',
                    pendingRequests[0].member.name
                  )
                }
              >
                <UserCheck size={13} />
                <span>바로 승인</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn-approve-now"
                disabled={approvalBusy}
                onClick={handleApproveAllPending}
              >
                <UserCheck size={13} />
                <span>{pendingRequests.length}명 모두 승인</span>
              </button>
            )}
            <button
              type="button"
              className="btn-secondary-sm"
              onClick={() => {
                setActiveTeamId(pendingRequests[0].teamId)
                setTeamModalOpen(true)
              }}
            >
              상세 보기
            </button>
          </div>
        </div>
      )}

      {syncStatus === 'error' && syncError && (
        <div id="editor-sync-error" className="sync-error-banner no-print" role="alert">
          <span>클라우드 동기화 오류: {syncError}</span>
          <button type="button" onClick={handleManualSyncAll}>
            지금 다시 동기화
          </button>
        </div>
      )}

      {needsTeamColumnSql && isSupabaseConfigured && user && teams.length > 0 && (
        <div id="editor-team-sql-banner" className="sql-upgrade-banner no-print" role="status">
          <span>
            찬양팀원 기기에도 콘티가 실시간 공유되려면 Supabase SQL을 한 번만 실행해 주세요.
          </span>
          <div className="sql-upgrade-actions">
            <button type="button" className="primary" onClick={handleCopyTeamSyncSql}>
              SQL 복사
            </button>
            <a
              href="https://supabase.com/dashboard/project/yobeshbohoawjscibudu/sql/new"
              target="_blank"
              rel="noreferrer"
            >
              Supabase SQL 열기
            </a>
            <button type="button" onClick={handleManualSyncAll}>
              적용 완료 · 확인
            </button>
          </div>
        </div>
      )}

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
          contis={isDemoEditor ? [demoConti] : contis}
          activeConti={activeConti}
          activeSongId={activeSong?.id}
          teams={teams}
          user={user}
          onSelectConti={(id) => {
            setActiveContiId(id)
            const found = contis.find((c) => c.id === id)
            setActiveSongId(found?.songs?.[0]?.id || '')
          }}
          onCreateConti={handleCreateConti}
          onUpdateContiMeta={(patch) => updateActiveConti(patch)}
          onChangeContiTeam={handleChangeContiTeam}
          onOpenTeamModal={() => setTeamModalOpen(true)}
          onSelectSong={setActiveSongId}
          onUpdateSong={handleUpdateSong}
          onMoveSong={handleMoveSong}
          onDeleteSong={handleDeleteSong}
          onOpenSearchModal={handleOpenSearchModal}
          isOpenMobile={sidebarOpenMobile}
          onCloseMobile={() => setSidebarOpenMobile(false)}
        />

        <main
          className="sheet-stage"
          onTouchStart={handleStageTouchStart}
          onTouchEnd={handleStageTouchEnd}
        >
          {activeConti && !activeSong && (
            <div className="song-stage-bar empty-conti-team-bar">
              <div className="stage-song-identity">
                <strong>{activeConti.title}</strong>
              </div>
              <div className="stage-quick-controls">
                {canEditActiveConti ? (
                  teams.length > 0 ? (
                    <label
                      className={`stage-team-pill ${activeConti.teamId ? 'is-shared' : ''}`}
                      title="이 콘티를 공유할 찬양팀 선택"
                    >
                      <Users size={12} />
                      <select
                        id="editor-conti-team-select"
                        value={activeConti.teamId || ''}
                        onChange={(e) => handleChangeContiTeam(activeConti.id, e.target.value || null)}
                        aria-label="이 콘티를 공유할 찬양팀 선택"
                      >
                        <option value="">나만 보기</option>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      onClick={() => setTeamModalOpen(true)}
                    >
                      <Users size={13} />
                      <span>찬양팀 연결 · 공유</span>
                    </button>
                  )
                ) : (
                  <span className="stage-shared-readonly-pill">
                    <Users size={12} />
                    <span>팀 공유 콘티 · 노트 작성 가능</span>
                  </span>
                )}
              </div>
            </div>
          )}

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
                {!canEditActiveConti && (
                  <span
                    id="badge-team-member-mode"
                    className="stage-shared-readonly-pill"
                    title="곡 추가·삭제는 콘티 작성자만 가능하며, 하단 도구로 팀 공유/나만 보기 노트를 남길 수 있습니다"
                  >
                    <Users size={12} />
                    <span>팀 공유 · 노트 가능</span>
                  </span>
                )}
                {canEditActiveConti && teams.length > 0 && (
                  <label
                    className={`stage-team-pill ${activeConti?.teamId ? 'is-shared' : ''}`}
                    title="이 콘티를 실시간으로 공유할 찬양팀을 선택합니다"
                  >
                    <Users size={12} />
                    <select
                      id="editor-conti-team-select"
                      value={activeConti?.teamId || ''}
                      onChange={(e) =>
                        activeConti?.id && handleChangeContiTeam(activeConti.id, e.target.value || null)
                      }
                      aria-label="이 콘티를 공유할 찬양팀 선택"
                    >
                      <option value="">나만 보기</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {(activeSong.youtubeUrl || canEditActiveConti) && (
                  <button
                    id="btn-toggle-youtube"
                    type="button"
                    className={`stage-yt-trigger ${youtubePanelOpen ? 'open' : ''} ${
                      activeSong.youtubeUrl ? 'has-yt' : ''
                    }`}
                    onClick={() => setYoutubePanelOpen((v) => !v)}
                    title={
                      activeSong.youtubeUrl
                        ? '연결된 유튜브 레퍼런스 바로 재생'
                        : '유튜브 레퍼런스 링크 연결'
                    }
                  >
                    <CirclePlay size={13} />
                    <span>{activeSong.youtubeUrl ? '레퍼런스' : '유튜브'}</span>
                  </button>
                )}
                {canEditActiveConti && (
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
                )}
                {canEditActiveConti &&
                  (activeSong.sheetType === 'image' || activeSong.sheetType === 'smart-image') && (
                    <button
                      id="btn-toggle-remaster"
                      type="button"
                      className={`stage-remaster-trigger ${remasterPanelOpen ? 'open' : ''}`}
                      onClick={() => setRemasterPanelOpen((v) => !v)}
                      title="가져온 악보 깔끔 보정"
                    >
                      <Sparkles size={13} />
                      <span>악보 다듬기</span>
                    </button>
                  )}
                {canEditActiveConti && activeSong.sheetType === 'chordchart' && (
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
                {canEditActiveConti ? (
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
                ) : (
                  <span className="stage-key-pill readonly">
                    <span>Key</span>
                    <strong>{activeSong.key}</strong>
                  </span>
                )}
                {isSupabaseConfigured && user && (
                  <button
                    id="btn-editor-live-sync"
                    type="button"
                    className={`home-cloud-chip editor-sync-chip is-${syncStatus}`}
                    onClick={handleManualSyncAll}
                    title={
                      syncError
                        ? `동기화 오류: ${syncError} (눌러서 다시 시도)`
                        : '클라우드 실시간 동기화 (누르면 즉시 최신 콘티 불러오기 · 저장)'
                    }
                  >
                    <Cloud size={12} />
                    <span>
                      {syncStatus === 'saving'
                        ? '저장 중...'
                        : syncStatus === 'error'
                          ? '동기화 오류'
                          : '동기화 ✓'}
                    </span>
                  </button>
                )}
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

          {activeSong && youtubePanelOpen && (
            <YoutubeReferenceBar
              song={activeSong}
              canEdit={canEditActiveConti}
              onSaveYoutubeUrl={(nextUrl) =>
                handleUpdateSong(activeSong.id, { youtubeUrl: nextUrl })
              }
              onClose={() => setYoutubePanelOpen(false)}
            />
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
              <div className="remaster-bar no-print" role="region" aria-label="악보 깔끔 보정 도구">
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
                                autoCrop: activeSong.remaster?.autoCrop !== false,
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
                </div>

                {(activeSong.remaster?.mode || 'original') !== 'original' && (
                  <div className="remaster-bar-right">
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
                              autoCrop: activeSong.remaster?.autoCrop !== false,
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
                <h2>
                  {canEditActiveConti
                    ? '콘티에 첫 번째 찬양을 추가해 보세요'
                    : '아직 등록된 악보가 없습니다'}
                </h2>
                <p>
                  {canEditActiveConti
                    ? '검색엔진으로 악보 이미지를 찾아 클릭 한 번으로 A4 규격에 넣을 수 있습니다.'
                    : '콘티를 만든 인도자가 악보를 추가하면 실시간으로 표시됩니다.'}
                </p>
                {canEditActiveConti && (
                  <button type="button" className="btn-primary" onClick={handleOpenSearchModal}>
                    <Plus size={16} />
                    <span>검색엔진으로 악보 추가</span>
                  </button>
                )}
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
                      canEdit={canEditActiveConti}
                      onSearchSheetForCurrentSong={handleSearchSheetForCurrentSong}
                      onUploadSheetForCurrentSong={handleUploadSheetForCurrentSong}
                    />
                    <AnnotationCanvas
                      annotations={activeSong.annotations}
                      activeLayer={activeLayer}
                      canWriteShared
                      onChangeActiveLayer={setActiveLayer}
                      showShared={showShared}
                      showPersonal={showPersonal}
                      tool={tool}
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
                        canEdit={canEditActiveConti}
                        onSearchSheetForCurrentSong={handleSearchSheetForCurrentSong}
                        onUploadSheetForCurrentSong={handleUploadSheetForCurrentSong}
                      />
                      <AnnotationCanvas
                        annotations={nextSong.annotations}
                        activeLayer={activeLayer}
                        canWriteShared
                        onChangeActiveLayer={setActiveLayer}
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
              canWriteShared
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
        onOpenSearch={handleOpenSearchModal}
        onTogglePencil={() => setTool((t) => (t === 'view' ? 'pen' : 'view'))}
        onOpenShare={() => setShareModalOpen(true)}
      />

      {sharedOverlays}
    </div>
  )
}

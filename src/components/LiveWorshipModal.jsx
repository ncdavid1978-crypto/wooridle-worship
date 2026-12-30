import React, { useEffect, useMemo, useState } from 'react'
import {
  Calendar,
  Check,
  ExternalLink,
  Eye,
  Flame,
  Headphones,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Shuffle,
  Trophy,
  X,
} from 'lucide-react'
import { getAllPopularTeamSongs, POPULAR_WORSHIP_TEAMS } from '../data/popularWorshipTeams'
import { createBlankSong } from '../data/worshipCatalog'
import {
  buildWorshipChartLists,
  formatLastSyncedTime,
  formatPublishDateLabel,
  formatViewCountLabel,
  isWithinRecentDays,
} from '../utils/worshipUpdates'
import { buildYoutubeSearchUrl } from '../utils/youtube'

const CHART_TABS = [
  {
    id: 'latest',
    label: '유튜브 찬양 신곡',
    icon: Radio,
    subtitle: '10개 인기 예배팀 공식 유튜브 최신 업로드순 (쇼츠·팟캐스트·설교 제외)',
  },
  {
    id: 'weekly',
    label: '주간 베스트',
    icon: Flame,
    subtitle: '최근 7일(부족 시 14일) 업로드 곡 중 유튜브 조회수 높은 순',
  },
  {
    id: 'monthly',
    label: '월간 베스트',
    icon: Trophy,
    subtitle: '최근 30일 업로드 곡 중 유튜브 조회수 높은 순',
  },
]

export default function LiveWorshipModal({
  isOpen,
  onClose,
  editableContis = [],
  activeConti,
  canAddToActiveConti = true,
  onAddSongsToTargetConti,
  onSearchSheetForSong,
  liveUpdates = null,
  liveLoading = false,
  liveError = '',
  onRefreshLiveUpdates,
  activeTrackId = '',
  onPlayQueue,
}) {
  const [chartTab, setChartTab] = useState('latest') // 'latest' | 'weekly' | 'monthly'
  const [teamFilter, setTeamFilter] = useState('all')
  const [justAddedId, setJustAddedId] = useState('')
  const [toastMsg, setToastMsg] = useState('')

  const defaultTargetId = useMemo(() => {
    if (canAddToActiveConti && activeConti?.id) return activeConti.id
    if (editableContis.length > 0) return editableContis[0].id
    return '__NEW__'
  }, [canAddToActiveConti, activeConti?.id, editableContis])

  const [selectedTargetContiId, setSelectedTargetContiId] = useState(defaultTargetId)

  useEffect(() => {
    if (isOpen) {
      setSelectedTargetContiId(defaultTargetId)
      setToastMsg('')
    }
  }, [isOpen, defaultTargetId])

  const effectiveTargetId = useMemo(() => {
    if (selectedTargetContiId === '__NEW__') return '__NEW__'
    if (editableContis.some((c) => c.id === selectedTargetContiId)) return selectedTargetContiId
    return defaultTargetId
  }, [selectedTargetContiId, editableContis, defaultTargetId])

  const allLiveItems = useMemo(() => {
    const list = Array.isArray(liveUpdates?.latestSongs) ? liveUpdates.latestSongs : []
    if (teamFilter === 'all') return list
    return list.filter((item) => item.teamId === teamFilter)
  }, [liveUpdates, teamFilter])

  const chartLists = useMemo(() => {
    if (teamFilter === 'all' && Array.isArray(liveUpdates?.weeklyBest) && Array.isArray(liveUpdates?.monthlyBest)) {
      return {
        latestSongs: Array.isArray(liveUpdates?.latestSongs) ? liveUpdates.latestSongs : [],
        weeklyBest: liveUpdates.weeklyBest,
        monthlyBest: liveUpdates.monthlyBest,
      }
    }
    return buildWorshipChartLists(allLiveItems)
  }, [liveUpdates, teamFilter, allLiveItems])

  const recentNewCount = useMemo(() => {
    const raw = Array.isArray(liveUpdates?.latestSongs) ? liveUpdates.latestSongs : []
    return raw.filter((item) => isWithinRecentDays(item.publishedAt, 14)).length
  }, [liveUpdates])

  const fallbackCuratedShowcase = useMemo(() => {
    const all = getAllPopularTeamSongs()
    if (teamFilter === 'all') return all.slice(0, 30)
    return all.filter((item) => item.teamId === teamFilter)
  }, [teamFilter])

  const displayedItems = useMemo(() => {
    if (chartTab === 'weekly') return chartLists.weeklyBest
    if (chartTab === 'monthly') return chartLists.monthlyBest
    return chartLists.latestSongs
  }, [chartTab, chartLists])

  const activeTabMeta = CHART_TABS.find((t) => t.id === chartTab) || CHART_TABS[0]
  const isRankMode = chartTab === 'weekly' || chartTab === 'monthly'
  const hasLiveData = displayedItems.length > 0
  const rowsToRender = hasLiveData ? displayedItems : fallbackCuratedShowcase

  const showToast = (msg) => {
    setToastMsg(msg)
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev))
    }, 2600)
  }

  const normalizeForPlayer = (item, idx) => ({
    id: item.id || `${item.title}-${idx}`,
    title: item.title,
    teamName: item.teamName || item.artist || '',
    artist: item.teamName || item.artist || '',
    key: item.key || '',
    videoId: item.videoId || '',
    youtubeUrl: item.youtubeUrl || buildYoutubeSearchUrl(item.title, item.teamName || item.artist || ''),
    thumbnailUrl: item.thumbnailUrl || '',
  })

  const playableQueue = useMemo(
    () => rowsToRender.map((item, idx) => normalizeForPlayer(item, idx)),
    [rowsToRender]
  )

  const handlePlayAll = (shuffleMode = false) => {
    if (!playableQueue.length || !onPlayQueue) return
    const startIdx = shuffleMode ? Math.floor(Math.random() * playableQueue.length) : 0
    onPlayQueue(playableQueue, startIdx, {
      shuffle: shuffleMode,
      label: activeTabMeta.label,
    })
  }

  const handlePlaySingle = (idx) => {
    if (!playableQueue.length || !onPlayQueue) return
    onPlayQueue(playableQueue, idx, {
      shuffle: false,
      label: activeTabMeta.label,
    })
  }

  const handleAddToConti = (item) => {
    if (!onAddSongsToTargetConti) return
    const created = createBlankSong(item.title, item.key || 'G')
    created.artist = item.teamName || item.artist || ''
    created.youtubeUrl = item.youtubeUrl || buildYoutubeSearchUrl(item.title, created.artist)
    onAddSongsToTargetConti([created], effectiveTargetId)
    setJustAddedId(item.id)
    window.setTimeout(() => setJustAddedId((prev) => (prev === item.id ? '' : prev)), 1400)
    showToast(`「${item.title}」을(를) 콘티에 담았습니다.`)
  }

  if (!isOpen) return null

  return (
    <div
      id="modal-live-worship"
      className="modal-backdrop no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-worship-title"
    >
      <div className="modal-panel modal-xl recommended-songs-modal live-worship-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <div className="modal-title-status-row">
              <h2 id="live-worship-title">
                <Headphones size={19} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                실시간 찬양 · 베스트 듣기
              </h2>
              {recentNewCount > 0 && <em className="rec-tab-new-pill">NEW {recentNewCount}</em>}
            </div>
            <p className="modal-subtitle">
              창을 닫아도 앱 자체 플레이어로 계속 재생됩니다. 전체 재생·랜덤 재생·잠금화면 컨트롤을 지원합니다.
            </p>
          </div>
          <div className="rec-header-actions">
            {onRefreshLiveUpdates && (
              <button
                id="btn-live-refresh"
                type="button"
                className="rec-refresh-btn is-primary"
                disabled={liveLoading}
                onClick={() => onRefreshLiveUpdates(true)}
              >
                <RefreshCw size={13} className={liveLoading ? 'spin-icon' : ''} />
                <span>{liveLoading ? '불러오는 중...' : '업데이트 확인'}</span>
              </button>
            )}
            <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
              <X size={20} />
            </button>
          </div>
        </header>

        <div className="modal-body rec-modal-body">
          {toastMsg && (
            <div className="rec-inline-toast" role="status">
              <Check size={14} />
              <span>{toastMsg}</span>
            </div>
          )}

          {/* 3 Chart Tabs: 신곡 / 주간 베스트 / 월간 베스트 */}
          <div className="rec-mode-tabs live-chart-tabs" role="tablist" aria-label="실시간 찬양 분류">
            {CHART_TABS.map((tab) => {
              const Icon = tab.icon
              const count =
                tab.id === 'weekly'
                  ? chartLists.weeklyBest.length
                  : tab.id === 'monthly'
                    ? chartLists.monthlyBest.length
                    : chartLists.latestSongs.length
              return (
                <button
                  key={tab.id}
                  id={`tab-live-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={chartTab === tab.id}
                  className={`rec-mode-tab ${chartTab === tab.id ? 'active' : ''}`}
                  onClick={() => setChartTab(tab.id)}
                >
                  <Icon size={14} />
                  <span>{tab.label}</span>
                  {count > 0 && <em className="live-tab-count">{count}</em>}
                </button>
              )
            })}
          </div>

          {/* Play All / Shuffle Play + Target Conti Bar */}
          <div className="live-toolbar-row">
            <div className="live-play-actions">
              <button
                id="btn-live-play-all"
                type="button"
                className="btn-live-play-all"
                onClick={() => handlePlayAll(false)}
                disabled={playableQueue.length === 0}
              >
                <Play size={14} />
                <span>전체 재생 ({playableQueue.length})</span>
              </button>
              <button
                id="btn-live-shuffle-play"
                type="button"
                className="btn-live-shuffle-play"
                onClick={() => handlePlayAll(true)}
                disabled={playableQueue.length === 0}
              >
                <Shuffle size={14} />
                <span>랜덤 재생</span>
              </button>
            </div>

            {editableContis.length > 0 && onAddSongsToTargetConti && (
              <div className="rec-target-bar">
                <label htmlFor="live-target-conti-select">담을 콘티:</label>
                <select
                  id="live-target-conti-select"
                  value={effectiveTargetId}
                  onChange={(e) => setSelectedTargetContiId(e.target.value)}
                >
                  {editableContis.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title || c.date || '콘티'} ({c.songs?.length || 0}곡)
                    </option>
                  ))}
                  <option value="__NEW__">+ 새 콘티로 만들기</option>
                </select>
              </div>
            )}
          </div>

          {/* Status Banner */}
          <div className="rec-live-status-banner">
            <div className="rec-live-status-left">
              <span className="rec-live-dot-badge">
                {chartTab === 'weekly' ? (
                  <Flame size={13} />
                ) : chartTab === 'monthly' ? (
                  <Calendar size={13} />
                ) : (
                  <Radio size={13} />
                )}
                <span>{activeTabMeta.label}</span>
              </span>
              <div>
                <strong>{activeTabMeta.subtitle}</strong>
                <p>
                  {liveUpdates?.updatedAt
                    ? `최근 동기화: ${formatLastSyncedTime(liveUpdates.updatedAt)} · 총 ${liveUpdates.totalCount || 0}곡`
                    : '유튜브 공식 채널 RSS에서 자동으로 최신 찬양과 조회수를 집계합니다.'}
                </p>
              </div>
            </div>
          </div>

          {/* Team Filter Chips */}
          <div className="rec-theme-ribbon" role="group" aria-label="예배팀 필터">
            <button
              type="button"
              className={`rec-theme-chip ${teamFilter === 'all' ? 'active' : ''}`}
              onClick={() => setTeamFilter('all')}
            >
              전체 10팀
            </button>
            {POPULAR_WORSHIP_TEAMS.map((team) => (
              <button
                key={team.id}
                type="button"
                className={`rec-theme-chip ${teamFilter === team.id ? 'active' : ''}`}
                onClick={() => setTeamFilter(team.id)}
              >
                {team.name}
              </button>
            ))}
          </div>

          {liveError && !hasLiveData && (
            <div className="rec-live-fallback-note" role="status">
              <span>
                실시간 피드 안내: {liveError} 아래의 엄선된 인기 예배팀 찬양을 앱 자체 플레이어로 바로 재생할 수 있습니다.
              </span>
            </div>
          )}

          {/* Song List */}
          <ul className="rec-title-only-list live-chart-list">
            {rowsToRender.map((item, idx) => {
              const playerItem = playableQueue[idx]
              const isPlaying = Boolean(activeTrackId && playerItem?.id === activeTrackId)
              const isAdded = justAddedId === item.id
              const viewLabel = formatViewCountLabel(item.viewCount)
              const dateLabel = formatPublishDateLabel(item.publishedAt)
              const isNew = hasLiveData && isWithinRecentDays(item.publishedAt, 14)
              const ytUrl = item.youtubeUrl || buildYoutubeSearchUrl(item.title, item.teamName || item.artist || '')
              return (
                <li
                  key={playerItem?.id || `${item.title}-${idx}`}
                  className={`rec-title-only-row ${isPlaying ? 'is-playing' : ''}`}
                >
                  <button
                    type="button"
                    className="rec-title-row-main live-row-hit"
                    onClick={() => handlePlaySingle(idx)}
                    title="앱 자체 플레이어로 바로 재생"
                  >
                    {isRankMode && hasLiveData && (
                      <span className={`live-rank-badge ${idx < 3 ? `is-top-${idx + 1}` : ''}`}>
                        {idx + 1}
                      </span>
                    )}
                    <div className="live-row-copy">
                      <div className="live-row-title-line">
                        <strong className="rec-title-text">{item.title}</strong>
                        {item.key && <span className="rec-key-badge">{item.key}</span>}
                        {isNew && chartTab === 'latest' && <em className="rec-row-new-badge">NEW</em>}
                      </div>
                      <div className="live-row-meta-line">
                        {(item.teamName || item.artist) && (
                          <span className="rec-team-tag">{item.teamName || item.artist}</span>
                        )}
                        {dateLabel && <span className="live-meta-item">{dateLabel}</span>}
                        {viewLabel && (
                          <span className="live-meta-views" title="유튜브 조회수">
                            <Eye size={11} />
                            {viewLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                  <div className="rec-title-row-actions">
                    <button
                      type="button"
                      className={`btn-rec-listen ${isPlaying ? 'is-active' : ''}`}
                      onClick={() => handlePlaySingle(idx)}
                      title="앱 자체 플레이어로 재생"
                    >
                      <Headphones size={13} />
                      <span>{isPlaying ? '재생 중' : '듣기'}</span>
                    </button>
                    <a
                      href={ytUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-rec-action-ghost"
                      title="유튜브에서 열기 (선택)"
                    >
                      <ExternalLink size={13} />
                    </a>
                    {onSearchSheetForSong && (
                      <button
                        type="button"
                        className="btn-rec-action-ghost"
                        onClick={() => onSearchSheetForSong(item.title, item.key || '')}
                        title="악보 검색"
                      >
                        <Search size={13} />
                      </button>
                    )}
                    {onAddSongsToTargetConti && (
                      <button
                        type="button"
                        className="btn-rec-add"
                        onClick={() => handleAddToConti(item)}
                        title="선택한 콘티에 추가"
                      >
                        {isAdded ? <Check size={13} /> : <Plus size={13} />}
                        <span>{isAdded ? '담김' : '담기'}</span>
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </div>
  )
}

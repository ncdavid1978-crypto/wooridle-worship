import React, { useMemo, useRef, useState } from 'react'
import {
  BookOpenText,
  Calendar,
  Check,
  Copy,
  Eraser,
  ExternalLink,
  ListMusic,
  Loader2,
  Music2,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import { RECENT_PRAISE_CONTIS } from '../data/recentPraiseContis'
import { createBlankSong } from '../data/worshipCatalog'
import { buildYoutubeSearchUrl } from '../utils/youtube'

const SAMPLE_PASSAGES = [
  {
    label: '시편 23편',
    text: '시편 23편 1-6절\n여호와는 나의 목자시니 내게 부족함이 없으리로다. 그가 나를 푸른 풀밭에 누이시며 쉴 만한 물 가로 인도하시는도다.',
  },
  {
    label: '요한복음 3:16',
    text: '요한복음 3장 16절\n하나님이 세상을 이처럼 사랑하사 독생자를 주셨으니 이는 그를 믿는 자마다 멸망하지 않고 영생을 얻게 하려 하심이라.',
  },
  {
    label: '마태복음 11:28',
    text: '마태복음 11장 28절\n수고하고 무거운 짐 진 자들아 다 내게로 오라 내가 너희를 쉬게 하리라.',
  },
  {
    label: '이사야 40:31',
    text: '이사야 40장 31절\n오직 여호와를 앙망하는 자는 새 힘을 얻으리니 독수리가 날개치며 올라감 같을 것이요.',
  },
  {
    label: '로마서 8:28',
    text: '로마서 8장 28절\n하나님을 사랑하는 자 곧 그의 뜻대로 부르심을 입은 자들에게는 모든 것이 합력하여 선을 이루느니라.',
  },
]

const MAIN_MODES = [
  {
    key: 'conti',
    label: '예배 콘티 추천',
    desc: '빠른 찬양부터 고백까지 주제·분위기·키 흐름 맞춤 콘티 + 어울리는 곡 목록',
    icon: ListMusic,
  },
  {
    key: 'closing',
    label: '설교 후 결단찬양',
    desc: '설교 마지막 응답·결단에 딱 맞는 찬송가 · CCM · 복음성가 추천',
    icon: Sparkles,
  },
  {
    key: 'gatherings',
    label: '최근 찬양집회 콘티',
    desc: '최근 몇 주간 찬양집회에서 많이 불린 실제 집회 흐름 콘티 모음',
    icon: Calendar,
  },
]

const COUNT_OPTIONS = [6, 9, 12]
const CATEGORY_TABS = ['전체', '찬송가', 'CCM', '복음성가', '최신곡']

function buildSongPayloadFromRec(rec) {
  const bpm = Number(rec.bpm) || (rec.tempo === '느림' ? 68 : rec.tempo === '빠름' ? 124 : 84)
  return createBlankSong({
    title: rec.title,
    artist: rec.source || rec.category || '',
    key: rec.key || 'G',
    originalKey: rec.key || 'G',
    bpm,
    leaderNote: [rec.category, rec.fitRole || rec.role, rec.note || rec.reason].filter(Boolean).join(' · '),
  })
}

function getCatSlug(cat) {
  if (cat === '찬송가') return 'hymn'
  if (cat === '복음성가') return 'gospel'
  return 'ccm'
}

export default function SermonRecommendModal({
  isOpen,
  onClose,
  editableContis = [],
  activeConti,
  canAddToActiveConti = false,
  onAddSongsToTargetConti,
  onSearchSheetForSong,
}) {
  const [activeMode, setActiveMode] = useState('conti') // 'conti' | 'closing' | 'gatherings'
  const [inputText, setInputText] = useState('')
  const [songCount, setSongCount] = useState(9)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [resultsByMode, setResultsByMode] = useState({ conti: null, closing: null })
  const [activeCategory, setActiveCategory] = useState('전체')
  const [addedTitles, setAddedTitles] = useState({})
  const [addedContiKeys, setAddedContiKeys] = useState({})
  const [copiedKey, setCopiedKey] = useState('')
  const [pendingAdd, setPendingAdd] = useState(null)
  const [selectedTargetId, setSelectedTargetId] = useState('')
  const [newContiTitle, setNewContiTitle] = useState('')
  const [addToast, setAddToast] = useState('')
  const textareaRef = useRef(null)

  const currentResult = activeMode === 'closing' ? resultsByMode.closing : resultsByMode.conti
  const songs = useMemo(() => (Array.isArray(currentResult?.songs) ? currentResult.songs : []), [currentResult])

  const defaultTargetContiId = useMemo(() => {
    if (canAddToActiveConti && activeConti?.id && editableContis.some((c) => c.id === activeConti.id)) {
      return activeConti.id
    }
    if (editableContis.length > 0) return editableContis[0].id
    return '__NEW__'
  }, [canAddToActiveConti, activeConti?.id, editableContis])

  const categoryCounts = useMemo(() => {
    const counts = { 전체: songs.length, 찬송가: 0, CCM: 0, 복음성가: 0, 최신곡: 0 }
    songs.forEach((s) => {
      if (counts[s.category] !== undefined) counts[s.category] += 1
      if (s.isRecent) counts['최신곡'] += 1
    })
    return counts
  }, [songs])

  const visibleSongs = useMemo(() => {
    if (activeCategory === '전체') return songs
    if (activeCategory === '최신곡') return songs.filter((s) => s.isRecent)
    return songs.filter((s) => s.category === activeCategory)
  }, [songs, activeCategory])

  if (!isOpen) return null

  const handleClearInput = () => {
    setInputText('')
    setError('')
    textareaRef.current?.focus()
  }

  const handleRecommend = async (overrideMode) => {
    const targetMode = overrideMode === 'closing' || overrideMode === 'conti' ? overrideMode : activeMode === 'closing' ? 'closing' : 'conti'
    const text = inputText.trim()
    if (text.length < 2) {
      setError('성경구절, 설교 본문 또는 설교 내용을 입력해 주세요.')
      return
    }
    setLoading(true)
    setError('')
    setActiveCategory('전체')
    try {
      const res = await fetch('/api/sermon-recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, mode: targetMode, count: songCount }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || '추천 목록을 불러오지 못했습니다.')
      }
      setResultsByMode((prev) => ({ ...prev, [targetMode]: data }))
    } catch (err) {
      setError(err?.message || '추천 요청 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setLoading(false)
    }
  }

  const openTargetPickerForSingle = (rec) => {
    if (!onAddSongsToTargetConti) return
    setSelectedTargetId(defaultTargetContiId)
    setNewContiTitle(`${rec.title} 예배 콘티`)
    setPendingAdd({
      type: 'single',
      songs: [rec],
      label: `${rec.title} (Key ${rec.key || 'G'})`,
    })
  }

  const openTargetPickerForConti = (contiKey, songList, contiTitle = '') => {
    if (!onAddSongsToTargetConti || !Array.isArray(songList) || songList.length === 0) return
    setSelectedTargetId(defaultTargetContiId)
    setNewContiTitle(contiTitle || '말씀 맞춤 예배 콘티')
    setPendingAdd({
      type: 'conti',
      contiKey,
      songs: songList,
      label: `${contiTitle || '추천 콘티'} (${songList.length}곡)`,
    })
  }

  const handleConfirmTargetAdd = () => {
    if (!pendingAdd || !onAddSongsToTargetConti) return
    const targetId = selectedTargetId || defaultTargetContiId
    const customTitle = newContiTitle.trim() || '새 예배 찬양 콘티'
    const payloads = pendingAdd.songs.map((s) => buildSongPayloadFromRec(s))
    onAddSongsToTargetConti(targetId, payloads, { newContiTitle: customTitle })

    if (pendingAdd.type === 'single') {
      const songTitle = pendingAdd.songs[0]?.title
      if (songTitle) setAddedTitles((prev) => ({ ...prev, [songTitle]: true }))
    } else if (pendingAdd.contiKey) {
      setAddedContiKeys((prev) => ({ ...prev, [pendingAdd.contiKey]: true }))
    }

    const targetContiName =
      targetId === '__NEW__'
        ? customTitle
        : editableContis.find((c) => c.id === targetId)?.title || '선택한 콘티'
    setAddToast(`"${targetContiName}"에 ${payloads.length}곡을 추가했습니다.`)
    setTimeout(() => setAddToast(''), 2800)
    setPendingAdd(null)
  }

  const handleAddSingleSong = (rec) => openTargetPickerForSingle(rec)

  const handleAddWholeConti = (contiKey, songList, contiTitle = '') =>
    openTargetPickerForConti(contiKey, songList, contiTitle)

  const handleCopyText = async (key, lines) => {
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(''), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  const currentModeInfo = MAIN_MODES.find((m) => m.key === activeMode) || MAIN_MODES[0]

  return (
    <div
      id="modal-sermon-recommend"
      className="modal-backdrop no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sermon-rec-title"
    >
      <div className="modal-panel modal-xl sermon-rec-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <div className="modal-title-status-row">
              <h2 id="sermon-rec-title">
                <BookOpenText size={19} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                말씀 · 설교 찬양 &amp; 콘티 추천
              </h2>
              <em className="sermon-rec-ai-badge">
                <Sparkles size={11} /> AI
              </em>
            </div>
            <p className="modal-subtitle">{currentModeInfo.desc}</p>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        <div className="modal-body sermon-rec-body">
          {/* 3 Mode Switcher Tabs */}
          <div className="sermon-rec-mode-tabs" role="tablist" aria-label="추천 방식 선택">
            {MAIN_MODES.map((m) => {
              const Icon = m.icon
              const isSelected = activeMode === m.key
              return (
                <button
                  key={m.key}
                  id={`tab-sermon-mode-${m.key}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`sermon-rec-mode-tab ${isSelected ? 'active' : ''}`}
                  onClick={() => {
                    setActiveMode(m.key)
                    setError('')
                    setActiveCategory('전체')
                  }}
                >
                  <Icon size={14} />
                  <span>{m.label}</span>
                </button>
              )
            })}
          </div>

          {activeMode === 'gatherings' ? (
            /* Tab 3: Recent Weekly Praise Gathering Contis */
            <section className="sermon-gatherings-section">
              <div className="sermon-gatherings-banner">
                <Music2 size={16} />
                <span>
                  최근 몇 주간 주요 찬양집회 흐름을 반영한 실전 콘티입니다. 빠른 찬양으로 시작해 키와 분위기가 자연스럽게 이어집니다.
                </span>
              </div>

              <div className="sermon-gatherings-list">
                {RECENT_PRAISE_CONTIS.map((gathering) => {
                  const isContiAdded = Boolean(addedContiKeys[gathering.id])
                  const copyLines = [
                    `[${gathering.weekLabel}] ${gathering.title} (${gathering.team})`,
                    `Key 흐름: ${gathering.keyFlow}`,
                    ...gathering.songs.map(
                      (s, idx) => `${idx + 1}. ${s.title} (Key: ${s.key} · ${s.tempo} · ${s.role}) - ${s.note}`
                    ),
                  ]
                  return (
                    <article key={gathering.id} className="sermon-gathering-card">
                      <div className="sermon-gathering-head">
                        <div>
                          <div className="sermon-gathering-meta">
                            <span className="sermon-gathering-week">{gathering.weekLabel}</span>
                            <span className="sermon-gathering-team">{gathering.team}</span>
                            <span className="sermon-gathering-date">{gathering.date}</span>
                          </div>
                          <h3 className="sermon-gathering-title">{gathering.title}</h3>
                          <p className="sermon-gathering-theme">{gathering.theme}</p>
                        </div>

                        <div className="sermon-gathering-head-actions">
                          <button
                            type="button"
                            className="sermon-rec-copy-btn"
                            onClick={() => handleCopyText(gathering.id, copyLines)}
                          >
                            {copiedKey === gathering.id ? <Check size={13} /> : <Copy size={13} />}
                            <span>{copiedKey === gathering.id ? '복사됨!' : '콘티 복사'}</span>
                          </button>
                          {onAddSongsToTargetConti && (
                            <button
                              type="button"
                              className={`sermon-rec-action-btn is-primary ${isContiAdded ? 'is-added' : ''}`}
                              onClick={() => handleAddWholeConti(gathering.id, gathering.songs, gathering.title)}
                            >
                              {isContiAdded ? <Check size={13} /> : <Plus size={13} />}
                              <span>{isContiAdded ? '콘티 담김 ✓' : '콘티 전체 담기'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="sermon-gathering-flow-bar">
                        <span>
                          <strong>Key 흐름:</strong> {gathering.keyFlow}
                        </span>
                        <span>
                          <strong>템포 흐름:</strong> {gathering.tempoFlow}
                        </span>
                      </div>

                      <ol className="sermon-gathering-songs">
                        {gathering.songs.map((song, idx) => (
                          <li key={`${gathering.id}-${idx}`} className="sermon-gathering-song-row">
                            <span className="sermon-gathering-num">{idx + 1}</span>
                            <div className="sermon-gathering-song-main">
                              <div className="sermon-gathering-song-top">
                                <strong>{song.title}</strong>
                                <span className={`sermon-rec-cat-badge is-${getCatSlug(song.category)}`}>
                                  {song.category}
                                </span>
                                <span className="sermon-rec-meta-pill">Key {song.key}</span>
                                <span
                                  className={`sermon-rec-tempo-pill ${
                                    song.tempo === '빠름' ? 'is-fast' : song.tempo === '느림' ? 'is-slow' : ''
                                  }`}
                                >
                                  {song.tempo} · {song.bpm} BPM
                                </span>
                                <span className="sermon-rec-role-pill">{song.role}</span>
                              </div>
                              <p className="sermon-gathering-song-note">
                                {song.source} · {song.note}
                              </p>
                            </div>
                            <div className="sermon-gathering-song-btns">
                              {onAddSongsToTargetConti && (
                                <button
                                  type="button"
                                  className={`sermon-rec-action-btn ${addedTitles[song.title] ? 'is-added' : ''}`}
                                  onClick={() => handleAddSingleSong(song)}
                                  title="추가할 콘티 선택"
                                >
                                  {addedTitles[song.title] ? <Check size={12} /> : <Plus size={12} />}
                                  <span>추가</span>
                                </button>
                              )}
                              {onSearchSheetForSong && (
                                <button
                                  type="button"
                                  className="sermon-rec-action-btn"
                                  onClick={() => {
                                    onClose?.()
                                    onSearchSheetForSong(song.title)
                                  }}
                                >
                                  <Search size={12} />
                                  <span>악보</span>
                                </button>
                              )}
                              <a
                                className="sermon-rec-action-btn"
                                href={buildYoutubeSearchUrl(`${song.title} 찬양`)}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <ExternalLink size={12} />
                                <span>듣기</span>
                              </a>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </article>
                  )
                })}
              </div>
            </section>
          ) : (
            /* Tabs 1 & 2: Sermon / Bible Passage Input + Results */
            <>
              <section className="sermon-rec-input-card">
                <div className="sermon-rec-input-top">
                  <div className="sermon-rec-sample-row">
                    <span className="sermon-rec-sample-label">예시 말씀:</span>
                    {SAMPLE_PASSAGES.map((sample) => (
                      <button
                        key={sample.label}
                        type="button"
                        className="sermon-rec-sample-chip"
                        onClick={() => {
                          setInputText(sample.text)
                          setError('')
                        }}
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>

                  {inputText.length > 0 && (
                    <button
                      id="btn-sermon-clear-input"
                      type="button"
                      className="sermon-rec-clear-btn"
                      onClick={handleClearInput}
                      title="붙여넣은 내용 모두 지우기"
                    >
                      <Eraser size={13} />
                      <span>내용 지우기</span>
                    </button>
                  )}
                </div>

                <textarea
                  ref={textareaRef}
                  id="sermon-rec-textarea"
                  className="sermon-rec-textarea"
                  rows={5}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="예: 요한복음 3장 16절, 또는 이번 주 설교 본문·요약·설교문을 그대로 붙여넣어 주세요. (최대 12,000자)"
                  maxLength={12000}
                />

                <div className="sermon-rec-controls">
                  <div className="sermon-rec-count-group" role="group" aria-label="추천 곡 수">
                    <span className="sermon-rec-count-label">
                      {activeMode === 'conti' ? '추가 곡 목록 수' : '추천 곡 수'}
                    </span>
                    {COUNT_OPTIONS.map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        className={`sermon-rec-count-btn ${songCount === cnt ? 'active' : ''}`}
                        onClick={() => setSongCount(cnt)}
                      >
                        {cnt}곡
                      </button>
                    ))}
                  </div>

                  <button
                    id="btn-sermon-recommend-submit"
                    type="button"
                    className="btn-primary sermon-rec-submit-btn"
                    disabled={loading}
                    onClick={() => handleRecommend()}
                  >
                    {loading ? <Loader2 size={15} className="spin-icon" /> : <Sparkles size={15} />}
                    <span>
                      {loading
                        ? '말씀 분석 중...'
                        : activeMode === 'conti'
                          ? '예배 콘티 · 어울리는 곡 추천받기'
                          : '설교 후 결단찬양 추천받기'}
                    </span>
                  </button>
                </div>

                {error && <p className="sermon-rec-error">{error}</p>}
              </section>

              {currentResult && (
                <section className="sermon-rec-results">
                  <div className="sermon-rec-summary-box">
                    <div className="sermon-rec-summary-head">
                      <div className="sermon-rec-summary-title-wrap">
                        <strong>
                          {activeMode === 'conti' ? '말씀 묵상 · 예배 흐름' : '말씀 묵상 · 설교 결단 메시지'}
                        </strong>
                        {currentResult?.source === 'gemini' && currentResult?.model && (
                          <span className="sermon-rec-model-pill">{currentResult.model}</span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="sermon-rec-copy-btn"
                        onClick={() => {
                          const lines = [
                            activeMode === 'conti'
                              ? `[말씀 맞춤 예배 콘티 & 추천 곡]`
                              : `[설교 후 결단찬양 추천]`,
                            currentResult?.meditation ? `말씀 묵상: ${currentResult.meditation}` : '',
                            currentResult?.comparisonNote ? `선곡 비교: ${currentResult.comparisonNote}` : '',
                            currentResult?.summary ? `핵심 메시지: ${currentResult.summary}` : '',
                            ...(currentResult?.contiPlan?.songs
                              ? [
                                  '',
                                  `▶ 추천 예배 콘티: ${currentResult.contiPlan.title} (${currentResult.contiPlan.keyFlow})`,
                                  ...currentResult.contiPlan.songs.map(
                                    (s, idx) =>
                                      `${idx + 1}. ${s.title}${s.isRecent ? ' [최신곡]' : ''} (${s.key} · ${s.tempo} · ${s.fitRole}) — ${s.reason}`
                                  ),
                                ]
                              : []),
                            '',
                            '▶ 어울리는 추천 곡 목록',
                            ...songs.map(
                              (s, i) =>
                                `${i + 1}. [${s.category}${s.isRecent ? '·최신곡' : ''}] ${s.title} (${s.source || s.category}, Key: ${s.key}) — ${s.reason}`
                            ),
                          ].filter((l) => l !== '')
                          handleCopyText(`result-${activeMode}`, lines)
                        }}
                      >
                        {copiedKey === `result-${activeMode}` ? <Check size={13} /> : <Copy size={13} />}
                        <span>{copiedKey === `result-${activeMode}` ? '복사됨!' : '전체 복사'}</span>
                      </button>
                    </div>
                    {currentResult.meditation && (
                      <p className="sermon-rec-meditation">{currentResult.meditation}</p>
                    )}
                    {currentResult.comparisonNote && (
                      <p className="sermon-rec-comparison">
                        <strong>찬송가 · 찬양 비교 선별:</strong> {currentResult.comparisonNote}
                      </p>
                    )}
                    <p className="sermon-rec-summary-sub">{currentResult.summary}</p>
                    {Array.isArray(currentResult.keywords) && currentResult.keywords.length > 0 && (
                      <div className="sermon-rec-keywords">
                        {currentResult.keywords.map((kw) => (
                          <span key={kw} className="sermon-rec-keyword-chip">
                            #{kw}
                          </span>
                        ))}
                      </div>
                    )}
                    {currentResult.notice && <div className="sermon-rec-notice">{currentResult.notice}</div>}
                  </div>

                  {/* Mode 1 Special: Flowing Worship Conti Plan (with Fast Songs) */}
                  {activeMode === 'conti' && currentResult.contiPlan?.songs?.length > 0 && (
                    <div className="sermon-conti-plan-card">
                      <div className="sermon-conti-plan-head">
                        <div>
                          <span className="sermon-conti-plan-eyebrow">WORSHIP CONTI FLOW · 빠른 곡 &amp; 최신곡 포함</span>
                          <h3>{currentResult.contiPlan.title}</h3>
                          {currentResult.contiPlan.flowNote && (
                            <p className="sermon-conti-plan-note">{currentResult.contiPlan.flowNote}</p>
                          )}
                        </div>
                        {onAddSongsToTargetConti && (
                          <button
                            id="btn-add-recommended-conti"
                            type="button"
                            className={`sermon-rec-action-btn is-primary ${
                              addedContiKeys[`ai-${currentResult.contiPlan.title}`] ? 'is-added' : ''
                            }`}
                            onClick={() =>
                              handleAddWholeConti(
                                `ai-${currentResult.contiPlan.title}`,
                                currentResult.contiPlan.songs,
                                currentResult.contiPlan.title
                              )
                            }
                          >
                            {addedContiKeys[`ai-${currentResult.contiPlan.title}`] ? (
                              <Check size={14} />
                            ) : (
                              <Plus size={14} />
                            )}
                            <span>
                              {addedContiKeys[`ai-${currentResult.contiPlan.title}`]
                                ? '콘티 담김 ✓'
                                : '이 콘티 전체 담기'}
                            </span>
                          </button>
                        )}
                      </div>

                      {currentResult.contiPlan.keyFlow && (
                        <div className="sermon-gathering-flow-bar">
                          <span>
                            <strong>Key 진행:</strong> {currentResult.contiPlan.keyFlow}
                          </span>
                          <span>
                            <strong>구성:</strong>{' '}
                            {currentResult.contiPlan.songs.map((s) => `${s.tempo}`).join(' → ')}
                          </span>
                        </div>
                      )}

                      <ol className="sermon-gathering-songs">
                        {currentResult.contiPlan.songs.map((song, idx) => (
                          <li key={`plan-${song.title}-${idx}`} className="sermon-gathering-song-row">
                            <span className="sermon-gathering-num">{song.order || idx + 1}</span>
                            <div className="sermon-gathering-song-main">
                              <div className="sermon-gathering-song-top">
                                <strong>{song.title}</strong>
                                <span className={`sermon-rec-cat-badge is-${getCatSlug(song.category)}`}>
                                  {song.category}
                                </span>
                                {song.isRecent && <span className="sermon-rec-recent-badge">최신곡</span>}
                                <span className="sermon-rec-meta-pill">Key {song.key}</span>
                                <span
                                  className={`sermon-rec-tempo-pill ${
                                    song.tempo === '빠름' ? 'is-fast' : song.tempo === '느림' ? 'is-slow' : ''
                                  }`}
                                >
                                  {song.tempo}
                                  {song.bpm ? ` · ${song.bpm} BPM` : ''}
                                </span>
                                {song.fitRole && <span className="sermon-rec-role-pill">{song.fitRole}</span>}
                              </div>
                              <p className="sermon-gathering-song-note">
                                {song.source}
                                {song.reason ? ` · ${song.reason}` : ''}
                                {song.transitionTip ? ` (${song.transitionTip})` : ''}
                              </p>
                            </div>
                            <div className="sermon-gathering-song-btns">
                              {onAddSongsToTargetConti && (
                                <button
                                  type="button"
                                  className={`sermon-rec-action-btn ${addedTitles[song.title] ? 'is-added' : ''}`}
                                  onClick={() => handleAddSingleSong(song)}
                                >
                                  {addedTitles[song.title] ? <Check size={12} /> : <Plus size={12} />}
                                  <span>추가</span>
                                </button>
                              )}
                              {onSearchSheetForSong && (
                                <button
                                  type="button"
                                  className="sermon-rec-action-btn"
                                  onClick={() => {
                                    onClose?.()
                                    onSearchSheetForSong(song.title)
                                  }}
                                >
                                  <Search size={12} />
                                  <span>악보</span>
                                </button>
                              )}
                              <a
                                className="sermon-rec-action-btn"
                                href={buildYoutubeSearchUrl(`${song.title} 찬양`)}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <ExternalLink size={12} />
                                <span>듣기</span>
                              </a>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {/* Song Pool Header */}
                  <div className="sermon-rec-pool-header">
                    <h4>
                      {activeMode === 'conti'
                        ? '콘티에 어울리는 추천 곡 목록 (교체·추가용)'
                        : '설교 마지막 결단찬양 추천 목록'}
                    </h4>
                  </div>

                  <div className="sermon-rec-tabs" role="tablist" aria-label="찬양 분류 필터">
                    {CATEGORY_TABS.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        role="tab"
                        aria-selected={activeCategory === cat}
                        className={`sermon-rec-tab ${activeCategory === cat ? 'active' : ''}`}
                        onClick={() => setActiveCategory(cat)}
                      >
                        {cat} <span>{categoryCounts[cat] ?? 0}</span>
                      </button>
                    ))}
                  </div>

                  <div className="sermon-rec-grid">
                    {visibleSongs.map((rec, idx) => {
                      const isAdded = Boolean(addedTitles[rec.title])
                      return (
                        <article key={`${rec.category}-${rec.title}-${idx}`} className="sermon-rec-card">
                          <div className="sermon-rec-card-top">
                            <span className={`sermon-rec-cat-badge is-${getCatSlug(rec.category)}`}>
                              {rec.category}
                            </span>
                            {rec.isRecent && <span className="sermon-rec-recent-badge">최신곡</span>}
                            <span className="sermon-rec-meta-pill">Key {rec.key || 'G'}</span>
                            {rec.tempo && (
                              <span
                                className={`sermon-rec-tempo-pill ${
                                  rec.tempo === '빠름' ? 'is-fast' : rec.tempo === '느림' ? 'is-slow' : ''
                                }`}
                              >
                                {rec.tempo}
                              </span>
                            )}
                            {rec.fitRole && <span className="sermon-rec-role-pill">{rec.fitRole}</span>}
                          </div>

                          <h3 className="sermon-rec-song-title">{rec.title}</h3>
                          <div className="sermon-rec-song-source">{rec.source}</div>

                          {rec.lyricMatch && (
                            <div className="sermon-rec-lyric-line">
                              <strong>가사 연결:</strong> {rec.lyricMatch}
                            </div>
                          )}
                          {rec.reason && <p className="sermon-rec-reason">{rec.reason}</p>}

                          <div className="sermon-rec-card-actions">
                            {onAddSongsToTargetConti && (
                              <button
                                type="button"
                                className={`sermon-rec-action-btn is-primary ${isAdded ? 'is-added' : ''}`}
                                onClick={() => handleAddSingleSong(rec)}
                              >
                                {isAdded ? <Check size={13} /> : <Plus size={13} />}
                                <span>{isAdded ? '담김 ✓' : '콘티에 추가'}</span>
                              </button>
                            )}
                            {onSearchSheetForSong && (
                              <button
                                type="button"
                                className="sermon-rec-action-btn"
                                onClick={() => {
                                  onClose?.()
                                  onSearchSheetForSong(rec.title)
                                }}
                              >
                                <Search size={13} />
                                <span>악보 검색</span>
                              </button>
                            )}
                            <a
                              className="sermon-rec-action-btn"
                              href={buildYoutubeSearchUrl(`${rec.title} 찬양`)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <ExternalLink size={13} />
                              <span>유튜브 듣기</span>
                            </a>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        {addToast && (
          <div className="sermon-rec-toast" role="status">
            <Check size={14} />
            <span>{addToast}</span>
          </div>
        )}

        {pendingAdd && (
          <div
            className="sermon-target-picker-backdrop"
            onClick={() => setPendingAdd(null)}
            role="dialog"
            aria-modal="true"
            aria-label="추가할 콘티 선택"
          >
            <div className="sermon-target-picker" onClick={(e) => e.stopPropagation()}>
              <div className="sermon-target-picker-head">
                <div>
                  <strong>어느 콘티에 추가할까요?</strong>
                  <span>{pendingAdd.label}</span>
                </div>
                <button
                  type="button"
                  className="icon-btn-subtle"
                  onClick={() => setPendingAdd(null)}
                  aria-label="닫기"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="sermon-target-list" role="radiogroup" aria-label="대상 콘티 목록">
                {editableContis.map((c) => {
                  const selected = selectedTargetId === c.id
                  const isCurrent = activeConti?.id === c.id
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`sermon-target-option ${selected ? 'active' : ''}`}
                      onClick={() => setSelectedTargetId(c.id)}
                    >
                      <div className="sermon-target-opt-main">
                        <strong>{c.title || '제목 없는 콘티'}</strong>
                        <span>
                          {c.date || '날짜 미정'} · {c.songs?.length || 0}곡
                        </span>
                      </div>
                      {isCurrent && <em className="sermon-target-current-pill">현재 콘티</em>}
                    </button>
                  )
                })}

                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedTargetId === '__NEW__'}
                  className={`sermon-target-option is-new ${selectedTargetId === '__NEW__' ? 'active' : ''}`}
                  onClick={() => setSelectedTargetId('__NEW__')}
                >
                  <div className="sermon-target-opt-main">
                    <strong>+ 새 콘티로 만들기</strong>
                    <span>새로운 예배 콘티를 생성해 바로 담습니다</span>
                  </div>
                </button>
              </div>

              {selectedTargetId === '__NEW__' && (
                <input
                  type="text"
                  className="sermon-target-new-input"
                  value={newContiTitle}
                  onChange={(e) => setNewContiTitle(e.target.value)}
                  placeholder="새 콘티 제목을 입력하세요"
                />
              )}

              <div className="sermon-target-picker-actions">
                <button type="button" className="btn-ghost" onClick={() => setPendingAdd(null)}>
                  취소
                </button>
                <button
                  id="btn-confirm-target-conti-add"
                  type="button"
                  className="btn-primary"
                  onClick={handleConfirmTargetAdd}
                >
                  <Check size={15} />
                  <span>
                    {selectedTargetId === '__NEW__' ? '새 콘티 만들어 추가' : '선택한 콘티에 추가'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

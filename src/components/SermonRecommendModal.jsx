import React, { useMemo, useState } from 'react'
import {
  BookOpenText,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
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

const COUNT_OPTIONS = [6, 9, 12]
const CATEGORY_TABS = ['전체', '찬송가', 'CCM', '복음성가']

function buildSongPayloadFromRec(rec) {
  const bpm = rec.tempo === '느림' ? 68 : rec.tempo === '빠름' ? 124 : 84
  return createBlankSong({
    title: rec.title,
    artist: rec.source || rec.category,
    key: rec.key || 'G',
    originalKey: rec.key || 'G',
    bpm,
    leaderNote: [rec.category, rec.fitRole, rec.reason].filter(Boolean).join(' · '),
  })
}

export default function SermonRecommendModal({
  isOpen,
  onClose,
  activeConti,
  canAddToActiveConti = false,
  onAddSongsToTargetConti,
  onSearchSheetForSong,
}) {
  const [inputText, setInputText] = useState('')
  const [songCount, setSongCount] = useState(9)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [activeCategory, setActiveCategory] = useState('전체')
  const [addedTitles, setAddedTitles] = useState({})
  const [copiedAll, setCopiedAll] = useState(false)

  const songs = useMemo(() => (Array.isArray(result?.songs) ? result.songs : []), [result])

  const categoryCounts = useMemo(() => {
    const counts = { 전체: songs.length, 찬송가: 0, CCM: 0, 복음성가: 0 }
    songs.forEach((s) => {
      if (counts[s.category] !== undefined) counts[s.category] += 1
    })
    return counts
  }, [songs])

  const visibleSongs = useMemo(() => {
    if (activeCategory === '전체') return songs
    return songs.filter((s) => s.category === activeCategory)
  }, [songs, activeCategory])

  if (!isOpen) return null

  const handleRecommend = async (overrideText) => {
    const text = String(overrideText ?? inputText).trim()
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
        body: JSON.stringify({ text, count: songCount }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || '추천 목록을 불러오지 못했습니다.')
      }
      setResult(data)
    } catch (err) {
      setError(err?.message || '추천 요청 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setLoading(false)
    }
  }

  const handleAddSingleSong = (rec) => {
    if (!onAddSongsToTargetConti || !activeConti?.id) return
    const payload = buildSongPayloadFromRec(rec)
    onAddSongsToTargetConti(activeConti.id, [payload])
    setAddedTitles((prev) => ({ ...prev, [rec.title]: true }))
  }

  const handleCopyAll = async () => {
    if (songs.length === 0) return
    const lines = [
      `[말씀 · 설교 맞춤 추천 찬양]`,
      result?.summary ? `핵심 메시지: ${result.summary}` : '',
      '',
      ...songs.map(
        (s, i) =>
          `${i + 1}. [${s.category}] ${s.title} (${s.source || s.category}, Key: ${s.key}) — ${s.reason}`
      ),
    ].filter((l) => l !== '')
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopiedAll(true)
      setTimeout(() => setCopiedAll(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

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
                말씀 · 설교 찬양 추천
              </h2>
              <em className="sermon-rec-ai-badge">
                <Sparkles size={11} /> AI
              </em>
            </div>
            <p className="modal-subtitle">
              성경구절, 설교 본문, 설교문을 넣으면 내용과 가사에 어울리는 찬송가 · CCM · 복음성가를 골고루 추천해 드립니다.
            </p>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        <div className="modal-body sermon-rec-body">
          {/* Input Section */}
          <section className="sermon-rec-input-card">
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

            <textarea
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
                <span className="sermon-rec-count-label">추천 곡 수</span>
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
                <span>{loading ? '말씀 분석 중...' : '어울리는 찬양 추천받기'}</span>
              </button>
            </div>

            {error && <p className="sermon-rec-error">{error}</p>}
          </section>

          {/* Results Section */}
          {result && (
            <section className="sermon-rec-results">
              <div className="sermon-rec-summary-box">
                <div className="sermon-rec-summary-head">
                  <strong>핵심 메시지</strong>
                  <button
                    type="button"
                    className="sermon-rec-copy-btn"
                    onClick={handleCopyAll}
                  >
                    {copiedAll ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedAll ? '복사됨!' : '목록 복사'}</span>
                  </button>
                </div>
                <p>{result.summary}</p>
                {Array.isArray(result.keywords) && result.keywords.length > 0 && (
                  <div className="sermon-rec-keywords">
                    {result.keywords.map((kw) => (
                      <span key={kw} className="sermon-rec-keyword-chip">
                        #{kw}
                      </span>
                    ))}
                  </div>
                )}
                {result.notice && <div className="sermon-rec-notice">{result.notice}</div>}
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
                  const catSlug =
                    rec.category === '찬송가'
                      ? 'hymn'
                      : rec.category === '복음성가'
                        ? 'gospel'
                        : 'ccm'
                  return (
                    <article key={`${rec.category}-${rec.title}-${idx}`} className="sermon-rec-card">
                      <div className="sermon-rec-card-top">
                        <span className={`sermon-rec-cat-badge is-${catSlug}`}>{rec.category}</span>
                        <span className="sermon-rec-meta-pill">Key {rec.key || 'G'}</span>
                        {rec.tempo && <span className="sermon-rec-meta-pill">{rec.tempo}</span>}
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
                        {canAddToActiveConti && activeConti && onAddSongsToTargetConti && (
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
        </div>
      </div>
    </div>
  )
}

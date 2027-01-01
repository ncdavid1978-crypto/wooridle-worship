import React, { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import {
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  MessageSquareText,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { buildKakaoContiText, downloadContiJson, publishSharedConti } from '../utils/storage'

function generateRandomPin() {
  return String(Math.floor(1000 + Math.random() * 9000))
}

export default function ShareModal({
  isOpen,
  onClose,
  conti,
  user,
  teams,
  activeTeamId,
  onOpenTeamModal,
  onOpenViewerPreview,
  onImportConti,
  onChangeContiTeam,
}) {
  const activeTeam =
    teams.find((t) => t.id === conti?.teamId) ||
    teams.find((t) => t.id === activeTeamId) ||
    null

  const [accessMode, setAccessMode] = useState(activeTeam ? 'hybrid' : 'pin') // 'hybrid' | 'pin' | 'team'
  const [pin, setPin] = useState('1225')
  const [selectedTeamId, setSelectedTeamId] = useState(conti?.teamId || activeTeam?.id || '')
  const [expiresInDays, setExpiresInDays] = useState(7)
  const [includePersonal, setIncludePersonal] = useState(false)

  const [shareUrl, setShareUrl] = useState('')
  const [shareId, setShareId] = useState('')
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState('')
  const [copiedType, setCopiedType] = useState('')

  useEffect(() => {
    if (!isOpen) return
    const preferredTeamId = conti?.teamId || activeTeam?.id || ''
    setSelectedTeamId(preferredTeamId)
    if (!preferredTeamId && accessMode === 'team') {
      setAccessMode('pin')
    }
  }, [isOpen, conti?.id, conti?.teamId, activeTeam?.id])

  const handlePublish = async () => {
    if (!conti) return
    setPublishing(true)
    setError('')
    try {
      const effectiveMode =
        (accessMode === 'team' || accessMode === 'hybrid') && !selectedTeamId ? 'pin' : accessMode

      const result = await publishSharedConti(conti, {
        includePersonal,
        accessMode: effectiveMode,
        pin: effectiveMode === 'team' ? '' : pin,
        teamId: effectiveMode === 'pin' ? null : selectedTeamId,
        expiresInDays,
      })

      setShareUrl(result.url)
      setShareId(result.id)
      const qr = await QRCode.toDataURL(result.url, {
        width: 220,
        margin: 1,
        color: { dark: '#1C1917', light: '#FFFFFF' },
      })
      setQrDataUrl(qr)
    } catch (err) {
      setError(err.message || '공유 링크 생성에 실패했습니다.')
    } finally {
      setPublishing(false)
    }
  }

  useEffect(() => {
    if (isOpen && conti) {
      handlePublish()
    }
  }, [isOpen])

  if (!isOpen || !conti) return null

  const selectedTeam = teams.find((t) => t.id === selectedTeamId)
  const kakaoText = buildKakaoContiText(conti, shareUrl, {
    accessMode,
    pin,
    teamName: selectedTeam?.name || '',
    expiresInDays,
  })

  const copyText = async (text, type) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedType(type)
      setTimeout(() => setCopiedType(''), 2000)
    } catch {
      setError('복사에 실패했습니다. 텍스트를 직접 선택해 복사해 주세요.')
    }
  }

  const handleImportFile = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'))
        if (parsed && Array.isArray(parsed.songs)) {
          onImportConti(parsed)
          onClose()
        } else {
          setError('올바른 워십북(Worship-Book) .conti.json 파일이 아닙니다.')
        }
      } catch {
        setError('JSON 파일을 읽는 데 실패했습니다.')
      }
    }
    reader.readAsText(file)
  }

  return (
    <div
      className="modal-backdrop no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="modal-panel modal-lg" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <h2 id="share-modal-title">하이브리드 전용 뷰어 공유 설정</h2>
            <p className="modal-subtitle">
              공유한 사람만 볼 수 있도록 팀 권한·비밀번호(PIN)·유효기간을 걸어 전용 뷰어 링크로 발급합니다.
            </p>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        <div className="modal-body share-modal-body">
          {/* 3 Hybrid Access Control Cards */}
          <div className="access-mode-grid" role="radiogroup" aria-label="공유 접근 권한 방식">
            <button
              type="button"
              id="share-mode-hybrid"
              className={`access-mode-card ${accessMode === 'hybrid' ? 'active' : ''}`}
              onClick={() => setAccessMode('hybrid')}
            >
              <div className="access-mode-head">
                <ShieldCheck size={17} />
                <strong>하이브리드 (추천)</strong>
              </div>
              <p>승인된 팀원은 바로 열람, 객원 세션은 비밀번호(PIN)로 가입 없이 열람</p>
            </button>

            <button
              type="button"
              id="share-mode-pin"
              className={`access-mode-card ${accessMode === 'pin' ? 'active' : ''}`}
              onClick={() => setAccessMode('pin')}
            >
              <div className="access-mode-head">
                <KeyRound size={17} />
                <strong>비밀번호(PIN) 전용</strong>
              </div>
              <p>회원가입 없이 PIN 번호를 아는 팀원만 전용 뷰어 열람</p>
            </button>

            <button
              type="button"
              id="share-mode-team"
              className={`access-mode-card ${accessMode === 'team' ? 'active' : ''}`}
              onClick={() => setAccessMode('team')}
            >
              <div className="access-mode-head">
                <Users size={17} />
                <strong>승인된 팀원 전용</strong>
              </div>
              <p>인도자가 승인한 멤버 계정만 열람 (제외 시 즉시 차단)</p>
            </button>
          </div>

          {/* Access Parameters Row */}
          <div className="share-policy-panel">
            {(accessMode === 'hybrid' || accessMode === 'team') && (
              <div className="policy-field">
                <label>대상 찬양팀</label>
                {teams.length > 0 ? (
                  <select
                    value={selectedTeamId}
                    onChange={(e) => {
                      const nextTeamId = e.target.value
                      setSelectedTeamId(nextTeamId)
                      if (conti?.id) {
                        onChangeContiTeam?.(conti.id, nextTeamId || null)
                      }
                    }}
                  >
                    <option value="">찬양팀 선택 안 함 (PIN 공유)</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} (승인 멤버 {t.members.filter((m) => m.status === 'approved').length}명)
                      </option>
                    ))}
                  </select>
                ) : (
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => {
                      onClose()
                      onOpenTeamModal?.()
                    }}
                  >
                    <Users size={14} />
                    <span>인도자 로그인 · 찬양팀 만들기</span>
                  </button>
                )}
              </div>
            )}

            {(accessMode === 'hybrid' || accessMode === 'pin') && (
              <div className="policy-field">
                <label htmlFor="share-pin-input">
                  <Lock size={12} /> 열람 비밀번호 (PIN 4~6자리)
                </label>
                <div className="pin-input-row">
                  <input
                    id="share-pin-input"
                    type="text"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/[^0-9a-zA-Z]/g, ''))}
                    placeholder="예: 1225"
                  />
                  <button
                    type="button"
                    className="icon-btn-subtle"
                    title="랜덤 PIN 생성"
                    onClick={() => setPin(generateRandomPin())}
                  >
                    <RefreshCw size={15} />
                  </button>
                </div>
              </div>
            )}

            <div className="policy-field">
              <label htmlFor="share-expiry-select">
                <Clock size={12} /> 링크 유효기간
              </label>
              <select
                id="share-expiry-select"
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(Number(e.target.value))}
              >
                <option value={3}>3일 후 자동 만료</option>
                <option value={7}>7일 후 자동 만료 (주일 예배 추천)</option>
                <option value={30}>30일 후 만료</option>
                <option value={0}>만료 없음</option>
              </select>
            </div>

            <div className="policy-apply-wrap">
              <button
                id="btn-generate-share"
                type="button"
                className="btn-primary-sm"
                disabled={publishing}
                onClick={handlePublish}
              >
                {publishing ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
                <span>설정 적용 · 링크 발급</span>
              </button>
            </div>
          </div>

          {error && <p className="error-text">{error}</p>}

          {/* Issued Viewer Link + QR Code */}
          <div className="share-card-grid">
            <div className="share-qr-box">
              {publishing ? (
                <div className="qr-loading">
                  <Loader2 size={24} className="spin" />
                  <span>QR 생성 중...</span>
                </div>
              ) : qrDataUrl ? (
                <img src={qrDataUrl} alt="콘티 공유 QR 코드" className="qr-img" />
              ) : (
                <QrCode size={48} />
              )}
              <span className="qr-caption">전용 뷰어 바로 스캔</span>
            </div>

            <div className="share-link-col">
              <div className="share-field-label">
                <Link2 size={14} />
                <span>팀원 전용 뷰어 링크 (읽기 보호 · 패드/핸드폰 최적화)</span>
              </div>
              <div className="share-url-row">
                <input id="share-url-input" type="text" readOnly value={shareUrl || '설정 적용 후 발급됩니다...'} />
                <button
                  type="button"
                  className="btn-primary-sm"
                  disabled={!shareUrl}
                  onClick={() => copyText(shareUrl, 'url')}
                >
                  {copiedType === 'url' ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedType === 'url' ? '복사됨' : '복사'}</span>
                </button>
              </div>
              <div className="share-quick-bar">
                <label className="inline-check">
                  <input
                    type="checkbox"
                    checked={includePersonal}
                    onChange={(e) => setIncludePersonal(e.target.checked)}
                  />
                  <span>내 개인 필기까지 포함</span>
                </label>
                {shareId && (
                  <button
                    id="btn-test-open-viewer"
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => {
                      onClose()
                      onOpenViewerPreview?.(shareId)
                    }}
                  >
                    <ExternalLink size={14} />
                    <span>공유된 뷰어 화면 테스트</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* KakaoTalk Formatted Message */}
          <div className="kakao-share-box">
            <div className="kakao-head">
              <span>
                <MessageSquareText size={15} />
                카카오톡 찬양팀 단톡방 공유용 메시지 (PIN · 링크 자동 포함)
              </span>
              <button
                type="button"
                className="btn-secondary-sm"
                disabled={!shareUrl}
                onClick={() => copyText(kakaoText, 'kakao')}
              >
                {copiedType === 'kakao' ? <Check size={14} /> : <Share2 size={14} />}
                <span>{copiedType === 'kakao' ? '카톡 텍스트 복사됨' : '전체 복사'}</span>
              </button>
            </div>
            <pre className="kakao-preview">{kakaoText}</pre>
          </div>

          {/* JSON Backup / Import */}
          <div className="backup-row">
            <button type="button" className="btn-secondary-sm" onClick={() => downloadContiJson(conti)}>
              <Download size={14} />
              <span>콘티 파일 백업 (.json)</span>
            </button>
            <label className="btn-secondary-sm file-upload-label">
              <Upload size={14} />
              <span>백업 파일 불러오기</span>
              <input type="file" accept=".json" onChange={handleImportFile} hidden />
            </label>
          </div>
        </div>
      </div>
    </div>
  )
}

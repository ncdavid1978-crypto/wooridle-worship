import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  CalendarCheck,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Globe,
  KeyRound,
  Mail,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import {
  ANNUAL_PRICING,
  TEAM_PASS_PRICING,
  buildCheckoutUrl,
  fetchOwnedTeamCodes,
  openPaddleCheckout,
  PADDLE_CLIENT_TOKEN,
  redeemLicenseCode,
} from '../utils/entitlement'

const SUPPORT_EMAIL = 'ncdavid1978@gmail.com'

function formatKoreanDate(iso) {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return new Intl.DateTimeFormat('ko-KR', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).format(d)
  } catch {
    return ''
  }
}

async function copyTextSafe(text) {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

function extractPaddleEventDetail(evt) {
  const code = evt?.code || evt?.data?.code || evt?.error?.code || ''
  const detail = evt?.detail || evt?.data?.detail || evt?.error?.detail || evt?.message || ''
  return [code, detail].filter(Boolean).join(': ')
}

export default function UpgradeModal({
  isOpen,
  onClose,
  user,
  entitlement,
  onOpenAuth,
  onOpenLegal,
  onUnlocked,
}) {
  const [product, setProduct] = useState('annual') // 'annual' | 'team'
  const [region, setRegion] = useState('kr') // 'kr' | 'global'
  const [code, setCode] = useState('')
  const [redeeming, setRedeeming] = useState(false)
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  const [codeStatus, setCodeStatus] = useState({ type: '', message: '' })
  const [teamCodes, setTeamCodes] = useState([])
  const [loadingTeamCodes, setLoadingTeamCodes] = useState(false)
  const [teamCheckoutDone, setTeamCheckoutDone] = useState(false)
  const [copiedCode, setCopiedCode] = useState('')
  const pollTimersRef = useRef([])

  const loadTeamCodes = useCallback(async () => {
    if (!user?.id) {
      setTeamCodes([])
      return
    }
    setLoadingTeamCodes(true)
    const res = await fetchOwnedTeamCodes(user.id)
    setLoadingTeamCodes(false)
    if (res.ok) {
      setTeamCodes(res.codes)
    }
  }, [user?.id])

  useEffect(() => {
    if (!isOpen) return
    if (user?.id) {
      loadTeamCodes()
    } else {
      setTeamCodes([])
    }
    return () => {
      pollTimersRef.current.forEach((id) => clearTimeout(id))
      pollTimersRef.current = []
    }
  }, [isOpen, user?.id, loadTeamCodes])

  if (!isOpen) return null

  const checkoutUrl = product === 'annual' ? buildCheckoutUrl(region, user) : ''
  const hasNativePaddle = Boolean(PADDLE_CLIENT_TOKEN)
  const canCheckoutDirect = hasNativePaddle || Boolean(checkoutUrl)
  const isLifetime = Boolean(entitlement?.isLifetime)
  const isAnnual = Boolean(entitlement?.isAnnual)
  const isExpired = Boolean(entitlement?.isExpired)

  const handleCheckout = async () => {
    if (!user?.id) {
      onClose?.()
      onOpenAuth?.()
      return
    }
    setCodeStatus({ type: '', message: '' })
    if (hasNativePaddle) {
      setCheckoutBusy(true)
      const selectedProduct = product
      const res = await openPaddleCheckout({
        region,
        user,
        product: selectedProduct,
        onEvent: (evt) => {
          if (evt?.name === 'checkout.error' || evt?.name === 'checkout.warning') {
            const detail = extractPaddleEventDetail(evt)
            setCodeStatus({
              type: 'error',
              message: `결제창을 열지 못했습니다.${detail ? ` (${detail})` : ''} 잠시 후 다시 시도하거나 ${SUPPORT_EMAIL}으로 문의해 주세요.`,
            })
          }
        },
        onCompleted: () => {
          if (selectedProduct === 'team') {
            setTeamCheckoutDone(true)
            setCodeStatus({
              type: 'success',
              message: "결제가 완료되었습니다! 잠시 후 아래 '내 팀 코드'에 팀 이용 코드가 표시됩니다.",
            })
            pollTimersRef.current.forEach((id) => clearTimeout(id))
            pollTimersRef.current = [
              setTimeout(() => loadTeamCodes(), 4000),
              setTimeout(() => loadTeamCodes(), 12000),
            ]
            return
          }
          setCodeStatus({
            type: 'success',
            message: '결제가 완료되었습니다! 잠시 후 1년 이용권이 자동 활성화됩니다.',
          })
          const paidAt = new Date().toISOString()
          const paidEndsAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
          onUnlocked?.({ planType: 'annual', paidAt, paidEndsAt, provider: 'paddle' })
        },
      })
      setCheckoutBusy(false)
      if (res.ok) return
      const errDetail = [res.reason, res.error].filter(Boolean).join(': ')
      setCodeStatus({
        type: 'error',
        message: `결제창을 열지 못했습니다.${errDetail ? ` (${errDetail})` : ''} 잠시 후 다시 시도하거나 ${SUPPORT_EMAIL}으로 문의해 주세요.`,
      })
      return
    }
    if (checkoutUrl) {
      window.open(checkoutUrl, '_blank', 'noopener,noreferrer')
      return
    }
    setCodeStatus({
      type: 'error',
      message: `결제창을 열지 못했습니다. (결제 토큰 미설정) 잠시 후 다시 시도하거나 ${SUPPORT_EMAIL}으로 문의해 주세요.`,
    })
  }

  const handleRedeem = async (e) => {
    e.preventDefault()
    if (!user?.id) {
      setCodeStatus({ type: 'error', message: '이용 코드를 등록하려면 먼저 로그인해 주세요.' })
      return
    }
    setRedeeming(true)
    setCodeStatus({ type: '', message: '' })
    const res = await redeemLicenseCode(code, user)
    setRedeeming(false)
    if (res.ok) {
      setCode('')
      const isAnnualGrant = res.record?.planType === 'annual'
      setCodeStatus({
        type: 'success',
        message: isAnnualGrant
          ? '1년 이용권이 정상 활성화되었습니다! 이제 모든 기능을 자유롭게 사용하세요.'
          : '이용권이 정상 활성화되었습니다! 이제 모든 기능을 자유롭게 사용하세요.',
      })
      onUnlocked?.(res.record)
    } else {
      setCodeStatus({ type: 'error', message: res.error || '이용 코드를 확인할 수 없습니다.' })
    }
  }

  const handleCopyTeamCode = async (teamCode) => {
    const ok = await copyTextSafe(teamCode)
    if (ok) {
      setCopiedCode(teamCode)
      setTimeout(() => setCopiedCode(''), 2000)
    }
  }

  const checkoutButtonLabel = () => {
    if (product === 'team') {
      return region === 'global'
        ? `Buy Team Pass (${TEAM_PASS_PRICING.usdLabel})`
        : `팀 이용권 결제하기 (${TEAM_PASS_PRICING.krwLabel})`
    }
    return region === 'global'
      ? `${isAnnual ? 'Extend 1 Year' : 'Buy 1-Year Pass'} (${ANNUAL_PRICING.usdLabel})`
      : `${isAnnual ? '1년 이용권 연장하기' : '1년 이용권 결제하기'} (${ANNUAL_PRICING.krwLabel})`
  }

  return (
    <div
      className="modal-backdrop upgrade-modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
      onClick={onClose}
    >
      <div className="upgrade-modal-card" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="upgrade-modal-close"
          onClick={onClose}
          aria-label="창 닫기"
        >
          <X size={18} />
        </button>

        <div className="upgrade-modal-hero">
          <span
            className={`upgrade-status-pill ${
              isLifetime || isAnnual ? 'is-lifetime' : isExpired ? 'is-expired' : 'is-trial'
            }`}
          >
            {isLifetime ? (
              <>
                <CheckCircle2 size={13} /> 평생 무료 활성화됨
              </>
            ) : isAnnual ? (
              <>
                <CalendarCheck size={13} /> {entitlement?.badgeLabel || '연간 이용권 사용 중'}
              </>
            ) : isExpired ? (
              <>
                <Crown size={13} /> 이용 기간 만료
              </>
            ) : (
              <>
                <Sparkles size={13} /> {entitlement?.badgeLabel || '7일(1주일) 무료 체험 중'}
              </>
            )}
          </span>
          <h2 id="upgrade-modal-title">
            {isLifetime
              ? '워십북 평생 무료 계정을 이용 중입니다'
              : isAnnual
                ? '워십북 1년 이용권을 이용 중입니다'
                : '부담 없는 1년 이용권으로 워십북을 쓰세요'}
          </h2>
          <p>
            자동결제 걱정 없이 <strong>연 1회 결제</strong>(개인 월 약 1,250원 · 팀 10명 인당 연 5,000원)로 모든 예배 준비 기능을 1년간 온전히 사용할 수 있습니다.
          </p>
        </div>

        {/* Personal 1-Year Pass + Team Pass (10 Seats) Selectors */}
        {!isLifetime && (
          <div className="upgrade-plan-groups">
            <div className="upgrade-plan-group">
              <div className="upgrade-plan-group-label">개인 1년 이용권 (1명)</div>
              <div className="upgrade-region-grid" role="radiogroup" aria-label="개인 이용권 통화 선택">
                <button
                  id="btn-upgrade-region-kr"
                  type="button"
                  className={`upgrade-price-card ${product === 'annual' && region === 'kr' ? 'active' : ''}`}
                  onClick={() => {
                    setProduct('annual')
                    setRegion('kr')
                  }}
                >
                  <span className="upgrade-price-region">🇰🇷 국내 결제</span>
                  <strong>{ANNUAL_PRICING.krwLabel}</strong>
                  <em>{ANNUAL_PRICING.periodKo}</em>
                </button>
                <button
                  id="btn-upgrade-region-global"
                  type="button"
                  className={`upgrade-price-card ${product === 'annual' && region === 'global' ? 'active' : ''}`}
                  onClick={() => {
                    setProduct('annual')
                    setRegion('global')
                  }}
                >
                  <span className="upgrade-price-region">
                    <Globe size={13} /> Global / 해외
                  </span>
                  <strong>{ANNUAL_PRICING.usdLabel}</strong>
                  <em>{ANNUAL_PRICING.periodEn}</em>
                </button>
              </div>
            </div>

            <div className="upgrade-plan-group">
              <div className="upgrade-plan-group-label">
                <Users size={12} /> 팀 이용권 (최대 {TEAM_PASS_PRICING.seats}명 · 10명용 코드 1개 발급)
              </div>
              <div className="upgrade-region-grid" role="radiogroup" aria-label="팀 이용권 통화 선택">
                <button
                  id="btn-upgrade-team-kr"
                  type="button"
                  className={`upgrade-price-card is-team ${product === 'team' && region === 'kr' ? 'active' : ''}`}
                  onClick={() => {
                    setProduct('team')
                    setRegion('kr')
                  }}
                >
                  <span className="upgrade-price-region">🇰🇷 팀 국내 결제 · 최대 10명</span>
                  <strong>{TEAM_PASS_PRICING.krwLabel}</strong>
                  <em>{TEAM_PASS_PRICING.periodKo}</em>
                </button>
                <button
                  id="btn-upgrade-team-global"
                  type="button"
                  className={`upgrade-price-card is-team ${product === 'team' && region === 'global' ? 'active' : ''}`}
                  onClick={() => {
                    setProduct('team')
                    setRegion('global')
                  }}
                >
                  <span className="upgrade-price-region">
                    <Globe size={13} /> Team Global · 10 Seats
                  </span>
                  <strong>{TEAM_PASS_PRICING.usdLabel}</strong>
                  <em>{TEAM_PASS_PRICING.periodEn}</em>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Included benefits + shared link free guarantee */}
        <ul className="upgrade-benefits-list">
          <li>
            <Check size={15} />
            <span>예배 콘티 제작·복제·편집 및 애플 펜슬 필기 무제한</span>
          </li>
          <li>
            <Check size={15} />
            <span>나만의 악보집 · 내 악보 보관함 · 가사/PPT 자동 제작</span>
          </li>
          <li>
            <Check size={15} />
            <span>보컬 가사 전체화면 · 방송실 듀얼모니터/OBS 자막 송출</span>
          </li>
          <li className="is-highlight">
            <Users size={15} />
            <span>
              <strong>팀원 공유 링크 무료!</strong> 공유받은 팀원은 결제 없이 해당 콘티를 무료로 열람할 수 있습니다.
            </span>
          </li>
        </ul>

        {!isLifetime && (
          <div className="upgrade-cta-block">
            <button
              id="btn-upgrade-checkout"
              type="button"
              className="btn-primary upgrade-checkout-btn"
              disabled={checkoutBusy}
              onClick={handleCheckout}
            >
              {checkoutBusy ? (
                <>
                  <Crown size={16} />
                  <span>{region === 'global' ? 'Opening checkout...' : '결제창 여는 중...'}</span>
                </>
              ) : canCheckoutDirect ? (
                <>
                  <Crown size={16} />
                  <span>{checkoutButtonLabel()}</span>
                </>
              ) : !user?.id ? (
                <>
                  <Sparkles size={16} />
                  <span>로그인하고 7일(1주일) 무료 체험 시작하기</span>
                </>
              ) : (
                <>
                  <Mail size={16} />
                  <span>{checkoutButtonLabel()}</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Owned Team Pass Codes */}
        {user?.id && (teamCodes.length > 0 || teamCheckoutDone) && (
          <div className="upgrade-team-codes-box">
            <div className="upgrade-team-codes-head">
              <strong>
                <Users size={13} /> 내 팀 코드
              </strong>
              <button
                type="button"
                className="upgrade-team-refresh-btn"
                onClick={loadTeamCodes}
                disabled={loadingTeamCodes}
              >
                {loadingTeamCodes ? '조회 중...' : '새로고침'}
              </button>
            </div>
            {teamCodes.length > 0 ? (
              <ul className="upgrade-team-codes-list">
                {teamCodes.map((tc) => (
                  <li key={tc.code} className="upgrade-team-code-item">
                    <div className="upgrade-team-code-info">
                      <code className="upgrade-team-code-value">{tc.code}</code>
                      <span className="upgrade-team-code-meta">
                        사용 {tc.used_count ?? 0} / {tc.max_uses ?? 10}명
                        {tc.expires_at ? ` · 만료 ${formatKoreanDate(tc.expires_at)}` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary-sm upgrade-team-copy-btn"
                      onClick={() => handleCopyTeamCode(tc.code)}
                    >
                      {copiedCode === tc.code ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedCode === tc.code ? '복사됨 ✓' : '복사'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="upgrade-team-codes-empty">
                {loadingTeamCodes
                  ? '발급된 팀 코드를 불러오는 중입니다...'
                  : '아직 발급된 팀 코드가 없습니다. 잠시 후 새로고침을 눌러 주세요.'}
              </p>
            )}
            <p className="upgrade-team-codes-hint">
              팀원들이 각자 로그인 → 요금제 → 이용 코드 등록에 입력하면 1년 이용권이 열립니다.
            </p>
          </div>
        )}

        {/* License code activation */}
        <form className="upgrade-code-box" onSubmit={handleRedeem}>
          <label htmlFor="input-license-code">
            <KeyRound size={13} /> 이용 코드(라이선스 키 · 팀 코드)가 있으신가요?
          </label>
          <div className="upgrade-code-row">
            <input
              id="input-license-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="예: WBT-ABCD-1234"
              autoComplete="off"
              spellCheck={false}
            />
            <button
              id="btn-redeem-license"
              type="submit"
              className="btn-secondary-sm"
              disabled={redeeming || !code.trim()}
            >
              {redeeming ? '확인 중...' : '코드 등록'}
            </button>
          </div>
          {codeStatus.message && (
            <p className={`upgrade-code-msg is-${codeStatus.type}`} role="status">
              {codeStatus.message}
            </p>
          )}
        </form>

        <p className="upgrade-footer-trust">
          <ShieldCheck size={13} />
          <span>
            만료 후에도 기존 데이터는 안전하게 보관됩니다.{' '}
            {onOpenLegal && (
              <button
                type="button"
                className="home-legal-link"
                onClick={() => {
                  onClose?.()
                  onOpenLegal('refund')
                }}
              >
                14일 환불 정책
              </button>
            )}
          </span>
        </p>

        <p className="upgrade-feedback-note">
          개선하고 싶은 점이 있으면{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>으로 메일 주시면 추후 반영할 수 있도록 하겠습니다.
        </p>
      </div>
    </div>
  )
}

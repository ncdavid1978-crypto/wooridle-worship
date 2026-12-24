import React, { useState } from 'react'
import {
  Check,
  CheckCircle2,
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
  buildCheckoutUrl,
  LIFETIME_PRICING,
  redeemLicenseCode,
} from '../utils/entitlement'

const SUPPORT_EMAIL = 'ncdavid1978@gmail.com'

export default function UpgradeModal({
  isOpen,
  onClose,
  user,
  entitlement,
  onOpenAuth,
  onUnlocked,
}) {
  const [region, setRegion] = useState('kr') // 'kr' | 'global'
  const [code, setCode] = useState('')
  const [redeeming, setRedeeming] = useState(false)
  const [codeStatus, setCodeStatus] = useState({ type: '', message: '' })

  if (!isOpen) return null

  const checkoutUrl = buildCheckoutUrl(region, user)
  const isLifetime = Boolean(entitlement?.isLifetime)
  const isExpired = Boolean(entitlement?.isExpired)

  const handleCheckout = () => {
    if (!user?.id) {
      onClose?.()
      onOpenAuth?.()
      return
    }
    if (checkoutUrl) {
      window.open(checkoutUrl, '_blank', 'noopener,noreferrer')
      return
    }
    const subject = encodeURIComponent(
      `[워십북] 평생 소장 라이선스 구매 문의 (${region === 'global' ? '$9 Global' : '₩10,000 국내'})`
    )
    const body = encodeURIComponent(
      `안녕하세요. 워십북 평생 소장(${region === 'global' ? '$9' : '₩10,000'}) 구매를 희망합니다.\n\n가입 이메일: ${user.email || ''}\n이름/팀명: ${user.name || ''}`
    )
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`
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
      setCodeStatus({
        type: 'success',
        message: '평생 소장 라이선스가 활성화되었습니다! 이제 모든 기능을 평생 자유롭게 사용하세요.',
      })
      onUnlocked?.(res.record)
    } else {
      setCodeStatus({ type: 'error', message: res.error || '이용 코드를 확인할 수 없습니다.' })
    }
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
          <span className={`upgrade-status-pill ${isLifetime ? 'is-lifetime' : isExpired ? 'is-expired' : 'is-trial'}`}>
            {isLifetime ? (
              <>
                <CheckCircle2 size={13} /> 평생 소장 활성화됨
              </>
            ) : isExpired ? (
              <>
                <Crown size={13} /> 3일 무료 체험 종료
              </>
            ) : (
              <>
                <Sparkles size={13} /> {entitlement?.badgeLabel || '3일 무료 체험 중'}
              </>
            )}
          </span>
          <h2 id="upgrade-modal-title">
            {isLifetime
              ? '워십북 평생 소장을 이용 중입니다'
              : '한 번 결제로 워십북을 평생 소장하세요'}
          </h2>
          <p>
            매달 나가는 구독료 없이 <strong>단 한 번 결제</strong>로 모든 예배 준비 기능을 평생 사용할 수 있습니다.
          </p>
        </div>

        {/* Price Selector: Korea ₩10,000 / Global $9 */}
        {!isLifetime && (
          <div className="upgrade-region-grid" role="radiogroup" aria-label="결제 통화 선택">
            <button
              id="btn-upgrade-region-kr"
              type="button"
              className={`upgrade-price-card ${region === 'kr' ? 'active' : ''}`}
              onClick={() => setRegion('kr')}
            >
              <span className="upgrade-price-region">🇰🇷 국내 결제</span>
              <strong>{LIFETIME_PRICING.krwLabel}</strong>
              <em>1회 결제 · 평생 사용</em>
            </button>
            <button
              id="btn-upgrade-region-global"
              type="button"
              className={`upgrade-price-card ${region === 'global' ? 'active' : ''}`}
              onClick={() => setRegion('global')}
            >
              <span className="upgrade-price-region">
                <Globe size={13} /> Global / 해외
              </span>
              <strong>{LIFETIME_PRICING.usdLabel}</strong>
              <em>One-time · Lifetime</em>
            </button>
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
              onClick={handleCheckout}
            >
              {checkoutUrl ? (
                <>
                  <Crown size={16} />
                  <span>
                    {region === 'global'
                      ? `Buy Lifetime (${LIFETIME_PRICING.usdLabel})`
                      : `평생 소장 결제하기 (${LIFETIME_PRICING.krwLabel})`}
                  </span>
                </>
              ) : !user?.id ? (
                <>
                  <Sparkles size={16} />
                  <span>로그인하고 3일 무료 체험 시작하기</span>
                </>
              ) : (
                <>
                  <Mail size={16} />
                  <span>
                    {region === 'global'
                      ? `구매 신청하기 (${LIFETIME_PRICING.usdLabel})`
                      : `평생 소장 구매 신청 (${LIFETIME_PRICING.krwLabel})`}
                  </span>
                </>
              )}
            </button>
            {!checkoutUrl && user?.id && (
              <p className="upgrade-checkout-note">
                자동 결제창(Paddle / 토스페이먼츠) 연동 준비 중입니다. 위 버튼으로 이메일 신청 시 이용 코드를 발급해 드립니다.
              </p>
            )}
          </div>
        )}

        {/* License code activation (works for Naver/church bulk/email-issued codes) */}
        <form className="upgrade-code-box" onSubmit={handleRedeem}>
          <label htmlFor="input-license-code">
            <KeyRound size={13} /> 이용 코드(라이선스 키)가 있으신가요?
          </label>
          <div className="upgrade-code-row">
            <input
              id="input-license-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="예: WB-ABCD-1234"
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
          <span>만료되더라도 기존 콘티와 악보 데이터는 삭제되지 않고 안전하게 보관됩니다.</span>
        </p>
      </div>
    </div>
  )
}

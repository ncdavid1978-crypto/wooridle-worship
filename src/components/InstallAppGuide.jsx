import React, { useCallback, useEffect, useState } from 'react'
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  PlusSquare,
  Share,
  Smartphone,
  Sparkles,
  Tablet,
  X,
} from 'lucide-react'

const DISMISS_KEY = 'wooridle_install_banner_dismissed_at'
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

function detectInstallEnv() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isStandalone: false,
      isIOS: false,
      isIPad: false,
      isAndroid: false,
      isInAppBrowser: false,
      inAppName: '',
      defaultTab: 'ios',
    }
  }
  const ua = navigator.userAgent || ''
  const isStandalone =
    window.navigator.standalone === true ||
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
    false

  const isIPad =
    /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1)
  const isIPhone = /iPhone|iPod/i.test(ua)
  const isIOS = isIPad || isIPhone
  const isAndroid = /Android/i.test(ua)
  const isKakao = /KAKAOTALK/i.test(ua)
  const isNaver = /NAVER/i.test(ua)
  const isOtherInApp = /Instagram|FBAN|FBAV|Line\//i.test(ua)
  const isInAppBrowser = isKakao || isNaver || isOtherInApp
  const inAppName = isKakao ? '카카오톡' : isNaver ? '네이버' : isOtherInApp ? '인앱 브라우저' : ''
  const defaultTab = isIOS ? 'ios' : isAndroid ? 'android' : 'desktop'

  return {
    isStandalone,
    isIOS,
    isIPad,
    isAndroid,
    isInAppBrowser,
    inAppName,
    defaultTab,
  }
}

function readBannerDismissed() {
  try {
    const raw = Number(localStorage.getItem(DISMISS_KEY) || 0)
    if (!raw) return false
    return Date.now() - raw < DISMISS_TTL_MS
  } catch {
    return false
  }
}

export function usePwaInstall() {
  const [env, setEnv] = useState(() => detectInstallEnv())
  const [deferredPrompt, setDeferredPrompt] = useState(() =>
    typeof window !== 'undefined' ? window.__wooridleDeferredInstallPrompt || null : null
  )
  const [dismissed, setDismissed] = useState(() => readBannerDismissed())
  const [installedJustNow, setInstalledJustNow] = useState(false)

  useEffect(() => {
    const onReady = () => {
      setDeferredPrompt(window.__wooridleDeferredInstallPrompt || null)
    }
    const onBeforeInstall = (e) => {
      e.preventDefault()
      window.__wooridleDeferredInstallPrompt = e
      setDeferredPrompt(e)
    }
    const onInstalled = () => {
      window.__wooridleDeferredInstallPrompt = null
      setDeferredPrompt(null)
      setInstalledJustNow(true)
      setEnv((prev) => ({ ...prev, isStandalone: true }))
    }

    window.addEventListener('wooridle-install-ready', onReady)
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('wooridle-install-ready', onReady)
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const triggerNativeInstall = useCallback(async () => {
    const promptEvt = deferredPrompt || (typeof window !== 'undefined' ? window.__wooridleDeferredInstallPrompt : null)
    if (!promptEvt) return { supported: false, outcome: 'unavailable' }
    try {
      await promptEvt.prompt()
      const choice = await promptEvt.userChoice
      if (choice?.outcome === 'accepted') {
        window.__wooridleDeferredInstallPrompt = null
        setDeferredPrompt(null)
        setInstalledJustNow(true)
      }
      return { supported: true, outcome: choice?.outcome || 'dismissed' }
    } catch {
      return { supported: false, outcome: 'error' }
    }
  }, [deferredPrompt])

  const dismissBanner = useCallback(() => {
    setDismissed(true)
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()))
    } catch {
      // ignore
    }
  }, [])

  return {
    ...env,
    canPromptInstall: Boolean(deferredPrompt),
    dismissed,
    installedJustNow,
    triggerNativeInstall,
    dismissBanner,
  }
}

function getAppShareUrl() {
  if (typeof window === 'undefined') return 'https://wooridle-worship-ukjf.vercel.app'
  const host = window.location.hostname || ''
  if (host === 'localhost' || host === '127.0.0.1') {
    return 'https://wooridle-worship-ukjf.vercel.app'
  }
  return `${window.location.origin}${window.location.pathname}`
}

function buildTeamInstallKakaoMessage(appUrl) {
  return [
    '🎵 [Wooridle Worship] 찬양팀 앱 무료 설치 안내',
    '',
    '스토어 결제 없이 10초 만에 홈 화면 앱으로 설치해 전체화면으로 악보를 볼 수 있습니다!',
    '',
    `👉 앱 주소: ${appUrl}`,
    '',
    '📱 아이패드 / 아이폰 (Safari)',
    '1. 카톡에서 열렸다면 오른쪽 아래 [⋯] → [Safari로 열기]',
    '2. 사파리 [공유 버튼(□↑)] 터치',
    '3. [홈 화면에 추가] → [추가] 누르면 끝!',
    '',
    '🤖 갤럭시 / 안드로이드 (Chrome)',
    '1. 카톡에서 열렸다면 [다른 브라우저로 열기(Chrome)]',
    '2. 화면의 [지금 앱 설치] 버튼 또는 메뉴 [홈 화면에 추가] 터치!',
  ].join('\n')
}

export function InstallAppBanner({ pwa, onOpenGuide }) {
  if (!pwa || pwa.isStandalone || pwa.dismissed || pwa.installedJustNow) {
    return null
  }

  const handlePrimaryClick = async () => {
    if (pwa.canPromptInstall) {
      const res = await pwa.triggerNativeInstall()
      if (res.outcome === 'accepted') return
    }
    onOpenGuide()
  }

  return (
    <div
      id="pwa-install-banner"
      className={`pwa-install-banner no-print ${pwa.isInAppBrowser ? 'is-inapp' : ''}`}
      role="region"
      aria-label="홈 화면 앱 무료 설치 안내"
    >
      <div className="pwa-banner-left">
        <img src="./icon-192.png" alt="Wooridle Worship 아이콘" className="pwa-banner-icon" />
        <div className="pwa-banner-copy">
          {pwa.isInAppBrowser ? (
            <>
              <strong>
                {pwa.inAppName}에서는 앱 설치가 제한됩니다 — 외부 브라우저로 열어주세요
              </strong>
              <span>
                오른쪽 아래 <b>⋯</b> 메뉴에서 <b>Safari / Chrome으로 열기</b> 후 홈 화면에 추가할 수 있습니다.
              </span>
            </>
          ) : pwa.canPromptInstall ? (
            <>
              <strong>홈 화면에 무료 앱으로 설치해 보세요</strong>
              <span>스토어 없이 1초 만에 설치 · 주소창 없는 전체화면 악보 &amp; 자동 로그인 지원</span>
            </>
          ) : pwa.isIOS ? (
            <>
              <strong>{pwa.isIPad ? '아이패드' : '아이폰'} 홈 화면에 무료 앱으로 추가하세요</strong>
              <span>
                사파리 <b>공유(□↑)</b> → <b>홈 화면에 추가</b>를 누르면 주소창 없는 전체화면 앱으로 실행됩니다.
              </span>
            </>
          ) : (
            <>
              <strong>찬양팀 기기에 무료 앱으로 설치할 수 있습니다</strong>
              <span>아이패드·아이폰·갤럭시 홈 화면에 바로가기 앱 추가 (스토어 비용 0원)</span>
            </>
          )}
        </div>
      </div>

      <div className="pwa-banner-actions">
        <button
          id="btn-banner-install-action"
          type="button"
          className="pwa-banner-cta"
          onClick={handlePrimaryClick}
        >
          <Download size={14} />
          <span>{pwa.canPromptInstall ? '지금 앱 설치' : '설치 방법 보기'}</span>
        </button>
        {pwa.canPromptInstall && (
          <button type="button" className="pwa-banner-sub" onClick={onOpenGuide}>
            팀원 안내
          </button>
        )}
        <button
          type="button"
          className="pwa-banner-close"
          onClick={pwa.dismissBanner}
          aria-label="설치 안내 배너 닫기"
          title="일주일 동안 보지 않기"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  )
}

export function InstallAppModal({ isOpen, onClose, pwa }) {
  const [deviceTab, setDeviceTab] = useState(() => pwa?.defaultTab || 'ios')
  const [copiedType, setCopiedType] = useState('') // 'guide' | 'url' | ''
  const [installNotice, setInstallNotice] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setDeviceTab(pwa?.defaultTab || 'ios')
    setInstallNotice('')
    setCopiedType('')
  }, [isOpen, pwa?.defaultTab])

  if (!isOpen) return null

  const appUrl = getAppShareUrl()

  const handleNativeInstall = async () => {
    const res = await pwa.triggerNativeInstall()
    if (res.outcome === 'accepted') {
      setInstallNotice('홈 화면에 앱 설치가 완료되었습니다! 이제 홈 화면 아이콘으로 바로 실행해 보세요.')
    } else if (res.outcome === 'dismissed') {
      setInstallNotice('설치가 취소되었습니다. 아래 수동 안내대로 언제든 다시 설치하실 수 있습니다.')
    }
  }

  const handleCopyKakaoGuide = async () => {
    try {
      await navigator.clipboard.writeText(buildTeamInstallKakaoMessage(appUrl))
      setCopiedType('guide')
      setInstallNotice('찬양팀 카톡방용 설치 안내 메시지를 복사했습니다! 바로 붙여넣어 공유하세요.')
      setTimeout(() => setCopiedType(''), 2500)
    } catch {
      setInstallNotice('복사에 실패했습니다. 아래 주소를 직접 복사해 공유해 주세요.')
    }
  }

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl)
      setCopiedType('url')
      setInstallNotice('앱 주소를 복사했습니다!')
      setTimeout(() => setCopiedType(''), 2200)
    } catch {
      setInstallNotice('주소 복사에 실패했습니다.')
    }
  }

  return (
    <div className="modal-backdrop no-print" onClick={onClose}>
      <div
        className="modal-panel install-guide-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-guide-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-title-group">
            <img src="./icon-192.png" alt="Wooridle Worship" className="install-modal-app-icon" />
            <div>
              <h2 id="install-guide-title">홈 화면 무료 앱 설치 안내</h2>
              <p>앱스토어·구글플레이 없이 10초 만에 전체화면 앱처럼 설치할 수 있습니다.</p>
            </div>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </div>

        <div className="install-modal-body">
          {pwa?.isStandalone && (
            <div className="install-notice-box is-success">
              <Check size={16} />
              <span>이미 홈 화면 앱 모드로 실행 중입니다! 아래 버튼으로 팀원들에게도 설치 방법을 공유해 보세요.</span>
            </div>
          )}

          {pwa?.isInAppBrowser && (
            <div className="install-notice-box is-warning">
              <ExternalLink size={16} />
              <div>
                <strong>지금 {pwa.inAppName} 안에서 열려 있습니다.</strong>
                <p>
                  오른쪽 아래 <b>⋯</b> → <b>Safari로 열기</b> (아이폰·패드) 또는 <b>다른 브라우저(Chrome)로 열기</b>
                  (갤럭시)를 먼저 눌러야 홈 화면에 추가할 수 있습니다.
                </p>
              </div>
            </div>
          )}

          {pwa?.canPromptInstall && (
            <div className="install-one-tap-card">
              <div>
                <strong>원탭 바로 설치 가능!</strong>
                <p>이 기기에서는 버튼 한 번으로 바로 홈 화면 앱이 설치됩니다.</p>
              </div>
              <button
                id="btn-modal-native-install"
                type="button"
                className="btn-primary"
                onClick={handleNativeInstall}
              >
                <Download size={16} />
                <span>지금 바로 설치</span>
              </button>
            </div>
          )}

          {installNotice && (
            <div className="install-notice-box is-info" role="status">
              <Sparkles size={15} />
              <span>{installNotice}</span>
            </div>
          )}

          {/* Device Tabs */}
          <div className="install-device-tabs" role="tablist">
            <button
              id="tab-install-ios"
              type="button"
              role="tab"
              aria-selected={deviceTab === 'ios'}
              className={deviceTab === 'ios' ? 'active' : ''}
              onClick={() => setDeviceTab('ios')}
            >
              <Tablet size={15} />
              <span>아이패드 · 아이폰</span>
            </button>
            <button
              id="tab-install-android"
              type="button"
              role="tab"
              aria-selected={deviceTab === 'android'}
              className={deviceTab === 'android' ? 'active' : ''}
              onClick={() => setDeviceTab('android')}
            >
              <Smartphone size={15} />
              <span>갤럭시 · 안드로이드</span>
            </button>
            <button
              id="tab-install-desktop"
              type="button"
              role="tab"
              aria-selected={deviceTab === 'desktop'}
              className={deviceTab === 'desktop' ? 'active' : ''}
              onClick={() => setDeviceTab('desktop')}
            >
              <Laptop size={15} />
              <span>PC · 맥북</span>
            </button>
          </div>

          {deviceTab === 'ios' && (
            <ol className="install-steps-list">
              <li>
                <span className="step-num">1</span>
                <div className="step-content">
                  <strong>Safari(사파리) 브라우저에서 앱 주소를 엽니다</strong>
                  <p>카카오톡에서 링크를 눌렀다면 오른쪽 아래 <b>⋯</b> → <b>Safari로 열기</b>를 먼저 눌러주세요.</p>
                </div>
              </li>
              <li>
                <span className="step-num">2</span>
                <div className="step-content">
                  <strong>
                    <Share size={14} className="inline-ico" /> 공유 버튼(□↑)을 터치합니다
                  </strong>
                  <p>아이패드는 화면 <b>오른쪽 위</b>, 아이폰은 화면 <b>가운데 아래</b>에 있습니다.</p>
                </div>
              </li>
              <li>
                <span className="step-num">3</span>
                <div className="step-content">
                  <strong>
                    <PlusSquare size={14} className="inline-ico" /> &ldquo;홈 화면에 추가&rdquo; → 오른쪽 위 &ldquo;추가&rdquo;
                  </strong>
                  <p>
                    바탕화면에 <b>Wooridle</b> 앱 아이콘이 생기며, 다음부터 누르면 사파리 주소창 없이 전체화면으로
                    열립니다.
                  </p>
                </div>
              </li>
            </ol>
          )}

          {deviceTab === 'android' && (
            <ol className="install-steps-list">
              <li>
                <span className="step-num">1</span>
                <div className="step-content">
                  <strong>Chrome(크롬) 또는 삼성 인터넷에서 앱을 엽니다</strong>
                  <p>카카오톡에서 링크를 눌렀다면 오른쪽 아래 <b>⋯</b> → <b>다른 브라우저로 열기</b>를 선택하세요.</p>
                </div>
              </li>
              <li>
                <span className="step-num">2</span>
                <div className="step-content">
                  <strong>상단의 &ldquo;지금 앱 설치&rdquo; 또는 오른쪽 위 ⋮ 메뉴를 누릅니다</strong>
                  <p>크롬 메뉴에서 <b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 선택합니다.</p>
                </div>
              </li>
              <li>
                <span className="step-num">3</span>
                <div className="step-content">
                  <strong>&ldquo;설치&rdquo;를 누르면 바탕화면에 앱 아이콘이 생성됩니다</strong>
                  <p>일반 플레이스토어 앱처럼 전체화면으로 실행되며, 새 업데이트도 자동 반영됩니다.</p>
                </div>
              </li>
            </ol>
          )}

          {deviceTab === 'desktop' && (
            <ol className="install-steps-list">
              <li>
                <span className="step-num">1</span>
                <div className="step-content">
                  <strong>Chrome 또는 Edge 브라우저에서 앱 주소를 엽니다</strong>
                  <p>주소창 오른쪽 끝에 있는 <b>설치 아이콘(모니터+화살표)</b>을 클릭합니다.</p>
                </div>
              </li>
              <li>
                <span className="step-num">2</span>
                <div className="step-content">
                  <strong>&ldquo;설치&rdquo; 버튼을 클릭합니다</strong>
                  <p>바탕화면·작업표시줄·Dock에 독립된 전용 앱 창으로 고정되어 바로 실행할 수 있습니다.</p>
                </div>
              </li>
            </ol>
          )}

          {/* Team Share Section */}
          <div className="install-team-share-card">
            <div className="install-team-share-head">
              <strong>찬양팀 카톡방에 설치 방법 한 번에 공유하기</strong>
              <span>팀원들이 10초 만에 따라 설치할 수 있는 안내 문구를 자동으로 복사합니다.</span>
            </div>
            <div className="install-url-row">
              <code>{appUrl}</code>
              <button type="button" className="btn-secondary-sm" onClick={handleCopyUrl}>
                {copiedType === 'url' ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedType === 'url' ? '복사됨' : '주소 복사'}</span>
              </button>
            </div>
            <button
              id="btn-copy-team-install-guide"
              type="button"
              className="btn-primary install-kakao-copy-btn"
              onClick={handleCopyKakaoGuide}
            >
              {copiedType === 'guide' ? <Check size={16} /> : <Copy size={16} />}
              <span>
                {copiedType === 'guide' ? '카톡 안내문 복사 완료!' : '찬양팀 설치 안내문 복사 (카톡 붙여넣기용)'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

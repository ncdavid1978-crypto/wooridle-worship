import { isSupabaseConfigured, supabase } from './supabaseClient'

// Single source of truth for the canonical site origin.
// Replace this URL (plus index.html, public/robots.txt, public/sitemap.xml) when connecting a custom domain.
export const SITE_ORIGIN = 'https://worshipbook.app'

export const TRIAL_DAYS = 7
export const ANNUAL_DAYS = 365
const TRIAL_DURATION_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000
const ANNUAL_DURATION_MS = ANNUAL_DAYS * 24 * 60 * 60 * 1000

export const ANNUAL_PRICING = {
  krw: 15000,
  krwLabel: '₩15,000',
  usd: 12,
  usdLabel: '$12',
  periodKo: '1년 이용권 (자동결제 없음)',
  periodEn: '1-Year Pass (No auto-renewal)',
}

export const TEAM_PASS_PRICING = {
  krw: 50000,
  krwLabel: '₩50,000',
  usd: 39,
  usdLabel: '$39',
  seats: 10,
  periodKo: '팀 이용권 (10명 · 1년 · 자동결제 없음)',
  periodEn: 'Team Pass (10 seats · 1 year)',
}

// Keep alias export for any external imports
export const LIFETIME_PRICING = ANNUAL_PRICING

// Paddle Billing catalog IDs (public identifiers)
export const PADDLE_PRICE_ID_KR =
  (import.meta.env?.VITE_PADDLE_PRICE_ID_KR || '').trim() || 'pri_01mat9ekfddy1rv1ynvdgc6a4a'
export const PADDLE_PRICE_ID_GLOBAL =
  (import.meta.env?.VITE_PADDLE_PRICE_ID_GLOBAL || '').trim() || 'pri_01mat9fnmrk781cxwkygxpnq3w'
export const PADDLE_TEAM_PRICE_ID_KR =
  (import.meta.env?.VITE_PADDLE_TEAM_PRICE_ID_KR || '').trim() || 'pri_01mb8dvc3ag0v21663q91mf49p'
export const PADDLE_TEAM_PRICE_ID_GLOBAL =
  (import.meta.env?.VITE_PADDLE_TEAM_PRICE_ID_GLOBAL || '').trim() || 'pri_01mb8drvwct51hnnts5axhv74g'
// Set VITE_PADDLE_CLIENT_TOKEN (live_... from Paddle Developer tools → Authentication) in Vercel
export const PADDLE_CLIENT_TOKEN = (import.meta.env?.VITE_PADDLE_CLIENT_TOKEN || '').trim()

// Optional external checkout URLs (fallback if not using Paddle.js overlay)
export const CHECKOUT_URL_KR = (import.meta.env?.VITE_CHECKOUT_URL_KR || '').trim()
export const CHECKOUT_URL_GLOBAL = (import.meta.env?.VITE_CHECKOUT_URL_GLOBAL || '').trim()

let paddleInitPromise = null
let paddleInitialized = false
const paddleCompletedHandlers = new Set()
const paddleEventHandlers = new Set()
let lastRegisteredCompletedHandler = null
let lastRegisteredEventHandler = null

function ensurePaddleInitialized() {
  if (paddleInitialized || typeof window === 'undefined' || !window.Paddle?.Checkout) return
  window.Paddle.Initialize({
    token: PADDLE_CLIENT_TOKEN,
    eventCallback(evt) {
      if (evt?.name === 'checkout.error') {
        console.error(
          '[Paddle checkout.error]',
          evt?.code || evt?.data?.code || '',
          evt?.detail || evt?.data?.detail || evt?.message || '',
          evt
        )
      } else if (evt?.name === 'checkout.warning') {
        console.warn(
          '[Paddle checkout.warning]',
          evt?.code || evt?.data?.code || '',
          evt?.detail || evt?.data?.detail || evt?.message || '',
          evt
        )
      }
      paddleEventHandlers.forEach((fn) => {
        try {
          fn(evt)
        } catch {
          // ignore listener errors
        }
      })
      if (evt?.name === 'checkout.completed') {
        paddleCompletedHandlers.forEach((fn) => {
          try {
            fn(evt)
          } catch {
            // ignore listener errors
          }
        })
      }
    },
  })
  paddleInitialized = true
}

// Paddle Billing Default payment link(`https://worshipbook.app?_ptxn=txn_...`)로 들어온 경우
// 앱 로드 시 Paddle.js를 1회 초기화해야 Paddle이 URL의 `_ptxn`을 감지해 결제창을 자동으로 연다.
// `_ptxn`이 없으면 Paddle.js 스크립트를 전혀 불러오지 않는다.
export async function initPaddleForTransactionLink() {
  if (typeof window === 'undefined' || !PADDLE_CLIENT_TOKEN) return false
  let txn = ''
  try {
    txn = new URLSearchParams(window.location.search).get('_ptxn') || ''
  } catch {
    return false
  }
  if (!txn) return false
  const Paddle = await loadPaddleSdk()
  if (!Paddle?.Checkout) return false
  try {
    ensurePaddleInitialized()
    return true
  } catch {
    return false
  }
}

function loadPaddleSdk() {
  if (typeof window === 'undefined') return Promise.resolve(null)
  if (window.Paddle?.Checkout) return Promise.resolve(window.Paddle)
  if (paddleInitPromise) return paddleInitPromise
  paddleInitPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[data-paddle-sdk="v2"]')
    const onLoad = () => resolve(window.Paddle || null)
    const onError = () => {
      paddleInitPromise = null
      resolve(null)
    }
    if (existing) {
      existing.addEventListener('load', onLoad, { once: true })
      existing.addEventListener('error', onError, { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js'
    script.async = true
    script.dataset.paddleSdk = 'v2'
    script.addEventListener('load', onLoad, { once: true })
    script.addEventListener('error', onError, { once: true })
    document.head.appendChild(script)
  })
  return paddleInitPromise
}

export async function openPaddleCheckout({
  region = 'kr',
  user,
  onCompleted,
  product = 'annual',
  onEvent,
}) {
  if (!PADDLE_CLIENT_TOKEN) return { ok: false, reason: 'missing_token' }
  const Paddle = await loadPaddleSdk()
  if (!Paddle?.Checkout) return { ok: false, reason: 'sdk_failed' }

  const isTeam = product === 'team'
  const priceId = isTeam
    ? region === 'global'
      ? PADDLE_TEAM_PRICE_ID_GLOBAL
      : PADDLE_TEAM_PRICE_ID_KR
    : region === 'global'
      ? PADDLE_PRICE_ID_GLOBAL
      : PADDLE_PRICE_ID_KR

  if (lastRegisteredCompletedHandler) {
    paddleCompletedHandlers.delete(lastRegisteredCompletedHandler)
    lastRegisteredCompletedHandler = null
  }
  if (typeof onCompleted === 'function') {
    paddleCompletedHandlers.add(onCompleted)
    lastRegisteredCompletedHandler = onCompleted
  }

  if (lastRegisteredEventHandler) {
    paddleEventHandlers.delete(lastRegisteredEventHandler)
    lastRegisteredEventHandler = null
  }
  if (typeof onEvent === 'function') {
    paddleEventHandlers.add(onEvent)
    lastRegisteredEventHandler = onEvent
  }

  try {
    ensurePaddleInitialized()
    Paddle.Checkout.open({
      items: [{ priceId, quantity: 1 }],
      customer: user?.email ? { email: user.email } : undefined,
      customData: {
        user_id: user?.id || '',
        email: user?.email || '',
        region,
        plan: product,
      },
      settings: {
        displayMode: 'overlay',
        locale: region === 'global' ? 'en' : 'ko',
      },
    })
    return { ok: true }
  } catch (err) {
    return { ok: false, reason: 'open_failed', error: err?.message }
  }
}

export async function fetchOwnedTeamCodes(userId) {
  if (!userId || !isSupabaseConfigured || !supabase) {
    return { ok: false, codes: [], error: '' }
  }
  try {
    const { data, error } = await supabase
      .from('license_codes')
      .select(
        'code, note, max_uses, used_count, is_active, plan_grant, grant_days, expires_at, created_at, order_id'
      )
      .eq('owner_id', userId)
      .eq('is_active', true)
      .order('created_at', { ascending: false })

    if (error) {
      return { ok: false, codes: [], error: error.message || '팀 코드를 불러오지 못했습니다.' }
    }
    return { ok: true, codes: Array.isArray(data) ? data : [], error: '' }
  } catch (err) {
    return { ok: false, codes: [], error: err?.message || '팀 코드를 불러오지 못했습니다.' }
  }
}

// Admin/owner accounts always retain full lifetime access and can access the Admin panel
const LIFETIME_OWNER_EMAILS = new Set(['ncdavid1978@gmail.com'])

export function isOwnerUser(user) {
  const email = String(user?.email || '').trim().toLowerCase()
  return Boolean(email && LIFETIME_OWNER_EMAILS.has(email))
}

const ENTITLEMENT_STORAGE_PREFIX = 'worshipbook_entitlement_v1_'

function readLocalEntitlement(userId) {
  if (!userId || typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(`${ENTITLEMENT_STORAGE_PREFIX}${userId}`)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeLocalEntitlement(userId, record) {
  if (!userId || typeof window === 'undefined') return
  try {
    window.localStorage.setItem(`${ENTITLEMENT_STORAGE_PREFIX}${userId}`, JSON.stringify(record))
  } catch {
    // ignore storage errors
  }
}

export function buildCheckoutUrl(region = 'kr', user = null) {
  const base = region === 'global' ? CHECKOUT_URL_GLOBAL : CHECKOUT_URL_KR
  if (!base) return ''
  try {
    const u = new URL(base)
    if (user?.email) u.searchParams.set('email', user.email)
    if (user?.id) u.searchParams.set('user_id', user.id)
    return u.toString()
  } catch {
    return base
  }
}

/**
 * Fetch the authoritative entitlement record for a signed-in user.
 * Uses Supabase `user_entitlements` table when available and gracefully falls back
 * to the server-issued `user.createdAt` + local cache when the table isn't created yet.
 */
export async function fetchUserEntitlement(user) {
  if (!user?.id) return null
  const email = String(user.email || '').trim().toLowerCase()
  const local = readLocalEntitlement(user.id)

  if (LIFETIME_OWNER_EMAILS.has(email)) {
    const ownerRecord = {
      planType: 'lifetime',
      trialStartedAt: user.createdAt || local?.trialStartedAt || new Date().toISOString(),
      paidAt: local?.paidAt || new Date().toISOString(),
      provider: 'owner',
    }
    writeLocalEntitlement(user.id, ownerRecord)
    return ownerRecord
  }

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('user_entitlements')
        .select('plan_type, trial_started_at, trial_ends_at, paid_at, paid_ends_at, provider')
        .eq('user_id', user.id)
        .maybeSingle()

      if (!error && data) {
        const record = {
          planType: data.plan_type || 'trial',
          trialStartedAt: data.trial_started_at || user.createdAt || new Date().toISOString(),
          trialEndsAt: data.trial_ends_at || null,
          paidAt: data.paid_at || null,
          paidEndsAt: data.paid_ends_at || null,
          provider: data.provider || null,
        }
        writeLocalEntitlement(user.id, record)
        return record
      }
    } catch {
      // Table may not exist yet — fall back to account createdAt + local cache
    }
  }

  if (local?.planType === 'lifetime') return local

  const startedAt =
    user.createdAt ||
    user.created_at ||
    local?.trialStartedAt ||
    new Date().toISOString()

  const fallbackRecord = {
    planType: local?.planType || 'trial',
    trialStartedAt: startedAt,
    trialEndsAt: new Date(new Date(startedAt).getTime() + TRIAL_DURATION_MS).toISOString(),
    paidAt: local?.paidAt || null,
    provider: local?.provider || null,
  }
  writeLocalEntitlement(user.id, fallbackRecord)
  return fallbackRecord
}

/**
 * Redeem a one-time license code (e.g. church bulk purchase or external store code).
 * Calls Supabase RPC `redeem_license_code` when deployed.
 */
export async function redeemLicenseCode(rawCode, user) {
  const code = String(rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')

  if (!code || code.length < 6) {
    return { ok: false, error: '올바른 이용 코드를 입력해 주세요. (예: WB-XXXX-XXXX)' }
  }
  if (!user?.id) {
    return { ok: false, error: '이용 코드를 등록하려면 먼저 로그인해 주세요.' }
  }

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.rpc('redeem_license_code', {
        input_code: code,
      })
      if (error) {
        const msg = String(error.message || '')
        if (/function.*redeem_license_code/i.test(msg)) {
          return {
            ok: false,
            error: '라이선스 서버(Supabase SQL)가 아직 연결되지 않았습니다. 관리자에게 문의해 주세요.',
          }
        }
        return { ok: false, error: msg || '코드 확인 중 오류가 발생했습니다.' }
      }
      if (data?.ok) {
        const nowIso = new Date().toISOString()
        const unlocked =
          data.plan === 'annual'
            ? {
                planType: 'annual',
                trialStartedAt: user.createdAt || nowIso,
                paidAt: nowIso,
                paidEndsAt: data.paid_ends_at || new Date(Date.now() + ANNUAL_DURATION_MS).toISOString(),
                provider: 'license_code',
              }
            : {
                planType: 'lifetime',
                trialStartedAt: user.createdAt || nowIso,
                paidAt: nowIso,
                provider: 'license_code',
              }
        writeLocalEntitlement(user.id, unlocked)
        return { ok: true, record: unlocked }
      }
      return { ok: false, error: data?.error || '유효하지 않거나 이미 사용된 이용 코드입니다.' }
    } catch {
      return { ok: false, error: '네트워크 오류로 코드를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.' }
    }
  }

  return {
    ok: false,
    error: '온라인 서버가 연결되지 않아 코드를 검증할 수 없습니다.',
  }
}

/**
 * Compute live entitlement state for UI badges, banners, and feature gating.
 */
export function computeEntitlementState({ user, record, isSharedView = false, nowMs = Date.now() }) {
  // Rule: anyone opening a shared conti link (?view=<shareId>) views THAT conti for free
  if (isSharedView) {
    return {
      plan: 'shared',
      isActive: true,
      isLifetime: false,
      isTrial: false,
      isExpired: false,
      daysLeft: 0,
      hoursLeft: 0,
      trialEndsAt: null,
      badgeLabel: '공유 열람 무료',
    }
  }

  if (!user?.id) {
    return {
      plan: 'guest',
      isActive: true,
      isLifetime: false,
      isTrial: false,
      isExpired: false,
      daysLeft: TRIAL_DAYS,
      hoursLeft: TRIAL_DAYS * 24,
      trialEndsAt: null,
      badgeLabel: '7일(1주일) 무료 체험',
    }
  }

  const email = String(user.email || '').trim().toLowerCase()
  if (LIFETIME_OWNER_EMAILS.has(email) || record?.planType === 'lifetime') {
    return {
      plan: 'lifetime',
      isActive: true,
      isLifetime: true,
      isAnnual: false,
      isTrial: false,
      isExpired: false,
      daysLeft: 0,
      hoursLeft: 0,
      trialEndsAt: null,
      paidEndsAt: null,
      badgeLabel: LIFETIME_OWNER_EMAILS.has(email) ? '관리자 · 평생 무료' : '평생 무료 ✓',
    }
  }

  if (record?.planType === 'annual') {
    const paidStartIso = record?.paidAt || new Date(nowMs).toISOString()
    const paidEndMs = record?.paidEndsAt
      ? new Date(record.paidEndsAt).getTime()
      : new Date(paidStartIso).getTime() + ANNUAL_DURATION_MS
    const remainingMs = paidEndMs - nowMs
    const isExpired = remainingMs <= 0
    const daysLeft = Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)))
    const hoursLeft = Math.max(0, Math.ceil(remainingMs / (60 * 60 * 1000)))
    return {
      plan: isExpired ? 'expired' : 'annual',
      isActive: !isExpired,
      isLifetime: false,
      isAnnual: !isExpired,
      isTrial: false,
      isExpired,
      daysLeft,
      hoursLeft,
      trialEndsAt: null,
      paidEndsAt: new Date(paidEndMs).toISOString(),
      badgeLabel: isExpired ? '이용 만료 · 연장' : `연간 이용권 D-${daysLeft}`,
    }
  }

  const startedIso = record?.trialStartedAt || user.createdAt || user.created_at
  const startedMs = startedIso ? new Date(startedIso).getTime() : nowMs
  const endsMs = record?.trialEndsAt
    ? new Date(record.trialEndsAt).getTime()
    : startedMs + TRIAL_DURATION_MS

  const remainingMs = endsMs - nowMs
  const isExpired = remainingMs <= 0
  const hoursLeft = Math.max(0, Math.ceil(remainingMs / (60 * 60 * 1000)))
  const daysLeft = Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)))

  return {
    plan: isExpired ? 'expired' : 'trial',
    isActive: !isExpired,
    isLifetime: false,
    isAnnual: false,
    isTrial: !isExpired,
    isExpired,
    daysLeft,
    hoursLeft,
    trialEndsAt: new Date(endsMs).toISOString(),
    paidEndsAt: null,
    badgeLabel: isExpired ? '체험 만료 · 구매' : `무료 체험 D-${daysLeft}`,
  }
}

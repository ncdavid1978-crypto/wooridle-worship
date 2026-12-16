import { buildApiUrl, isSupabaseConfigured, supabase } from './supabaseClient'

const AUTH_TOKEN_KEY = 'selah_auth_token_v1'
const AUTH_CACHE_KEY = 'wooridle_auth_cache_v1'
const SAVED_CRED_KEY = 'wooridle_saved_login_v1'
const CRED_IDB_NAME = 'wooridle_auth_vault_v1'
const CRED_IDB_STORE = 'kv'
const CRED_XOR_SALT = 'WooridleWorship#2026!AutoLogin'
const PIN_CACHE_KEY = 'selah_share_pins_v1'
const VIEWER_NOTES_KEY = 'selah_viewer_personal_notes_v1'
const LOCAL_DB_KEY = 'selah_hybrid_local_db_v1'

export { isSupabaseConfigured }

function encodeVaultString(plain) {
  try {
    const bytes = new TextEncoder().encode(String(plain || ''))
    const keyBytes = new TextEncoder().encode(CRED_XOR_SALT)
    const out = new Uint8Array(bytes.length)
    for (let i = 0; i < bytes.length; i++) {
      out[i] = bytes[i] ^ keyBytes[i % keyBytes.length]
    }
    let bin = ''
    for (let i = 0; i < out.length; i++) bin += String.fromCharCode(out[i])
    return btoa(bin)
  } catch {
    return ''
  }
}

function decodeVaultString(encoded) {
  try {
    if (!encoded) return ''
    const bin = atob(String(encoded))
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    const keyBytes = new TextEncoder().encode(CRED_XOR_SALT)
    const out = new Uint8Array(bytes.length)
    for (let i = 0; i < bytes.length; i++) {
      out[i] = bytes[i] ^ keyBytes[i % keyBytes.length]
    }
    return new TextDecoder().decode(out)
  } catch {
    return ''
  }
}

function openVaultDb() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null)
      return
    }
    try {
      const req = indexedDB.open(CRED_IDB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(CRED_IDB_STORE)) {
          db.createObjectStore(CRED_IDB_STORE)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

async function writeVaultIdb(value) {
  const db = await openVaultDb()
  if (!db) return
  await new Promise((resolve) => {
    try {
      const tx = db.transaction(CRED_IDB_STORE, 'readwrite')
      const store = tx.objectStore(CRED_IDB_STORE)
      if (value) store.put(value, SAVED_CRED_KEY)
      else store.delete(SAVED_CRED_KEY)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        db.close()
        resolve()
      }
    } catch {
      try {
        db.close()
      } catch {
        // ignore
      }
      resolve()
    }
  })
}

async function readVaultIdb() {
  const db = await openVaultDb()
  if (!db) return null
  return await new Promise((resolve) => {
    try {
      const tx = db.transaction(CRED_IDB_STORE, 'readonly')
      const req = tx.objectStore(CRED_IDB_STORE).get(SAVED_CRED_KEY)
      req.onsuccess = () => {
        db.close()
        resolve(req.result || null)
      }
      req.onerror = () => {
        db.close()
        resolve(null)
      }
    } catch {
      try {
        db.close()
      } catch {
        // ignore
      }
      resolve(null)
    }
  })
}

function parseVaultPayload(raw) {
  if (!raw) return null
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    const email = String(parsed?.email || '').trim().toLowerCase()
    const password = decodeVaultString(parsed?.p || '')
    if (!email) return null
    return {
      email,
      password,
      autoLogin: parsed?.autoLogin !== false,
      pausedByLogout: Boolean(parsed?.pausedByLogout),
      savedAt: parsed?.savedAt || 0,
    }
  } catch {
    return null
  }
}

export function readSavedCredentials() {
  try {
    return parseVaultPayload(localStorage.getItem(SAVED_CRED_KEY))
  } catch {
    return null
  }
}

export async function readSavedCredentialsAsync() {
  const fromLocal = readSavedCredentials()
  if (fromLocal?.email) return fromLocal
  const fromIdb = parseVaultPayload(await readVaultIdb())
  if (fromIdb?.email) {
    try {
      localStorage.setItem(
        SAVED_CRED_KEY,
        JSON.stringify({
          email: fromIdb.email,
          p: encodeVaultString(fromIdb.password),
          autoLogin: fromIdb.autoLogin,
          pausedByLogout: fromIdb.pausedByLogout,
          savedAt: fromIdb.savedAt || Date.now(),
        })
      )
    } catch {
      // ignore
    }
    return fromIdb
  }
  return null
}

export function saveLoginCredentials({ email, password, autoLogin = true, pausedByLogout = false, name = '' }) {
  const cleanEmail = String(email || '').trim().toLowerCase()
  const cleanPassword = String(password || '')
  if (!cleanEmail || !cleanPassword) return

  const payload = {
    email: cleanEmail,
    p: encodeVaultString(cleanPassword),
    autoLogin: Boolean(autoLogin),
    pausedByLogout: Boolean(pausedByLogout),
    savedAt: Date.now(),
  }
  const serialized = JSON.stringify(payload)
  try {
    localStorage.setItem(SAVED_CRED_KEY, serialized)
  } catch {
    // ignore
  }
  writeVaultIdb(serialized).catch(() => {})

  // Also notify native browser Password Manager / Credential Management API when available
  try {
    if (
      typeof window !== 'undefined' &&
      'PasswordCredential' in window &&
      navigator.credentials &&
      typeof navigator.credentials.store === 'function'
    ) {
      const cred = new window.PasswordCredential({
        id: cleanEmail,
        password: cleanPassword,
        name: String(name || cleanEmail),
      })
      navigator.credentials.store(cred).catch(() => {})
    }
  } catch {
    // ignore unsupported browsers (e.g., iOS Safari relies on native form autocomplete)
  }
}

export function clearSavedCredentials() {
  try {
    localStorage.removeItem(SAVED_CRED_KEY)
  } catch {
    // ignore
  }
  writeVaultIdb(null).catch(() => {})
}

export function pauseAutoLoginAfterLogout() {
  const existing = readSavedCredentials()
  if (!existing?.email || !existing?.password) return
  saveLoginCredentials({
    email: existing.email,
    password: existing.password,
    autoLogin: existing.autoLogin,
    pausedByLogout: true,
  })
}

export function readCachedAuth() {
  try {
    const raw = localStorage.getItem(AUTH_CACHE_KEY)
    if (!raw) return { user: null, teams: [] }
    const parsed = JSON.parse(raw)
    if (!parsed?.user?.id) return { user: null, teams: [] }
    return {
      user: parsed.user,
      teams: Array.isArray(parsed.teams) ? parsed.teams : [],
    }
  } catch {
    return { user: null, teams: [] }
  }
}

export function writeCachedAuth(user, teams = []) {
  try {
    if (!user?.id) {
      localStorage.removeItem(AUTH_CACHE_KEY)
      return
    }
    localStorage.setItem(
      AUTH_CACHE_KEY,
      JSON.stringify({
        user: { id: user.id, name: user.name || '', email: user.email || '' },
        teams: Array.isArray(teams) ? teams : [],
        savedAt: Date.now(),
      })
    )
  } catch {
    // ignore
  }
}

export function clearCachedAuth() {
  try {
    localStorage.removeItem(AUTH_CACHE_KEY)
  } catch {
    // ignore
  }
}

export function getSavedToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setSavedToken(token) {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token)
    else localStorage.removeItem(AUTH_TOKEN_KEY)
  } catch {
    // ignore
  }
}

function authHeaders(extra = {}) {
  const token = getSavedToken()
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  }
}

async function tryApiJson(path, options = {}) {
  try {
    const res = await fetch(buildApiUrl(path), options)
    const ct = (res.headers.get('content-type') || '').toLowerCase()
    if (!ct.includes('application/json')) {
      return { fallback: true }
    }
    const data = await res.json()
    return { fallback: false, ok: res.ok, status: res.status, data }
  } catch {
    return { fallback: true }
  }
}

// ==================== SUPABASE HELPERS ====================
function mapSupabaseUser(sbUser, profileName = '') {
  if (!sbUser) return null
  const name =
    profileName ||
    sbUser.user_metadata?.name ||
    sbUser.email?.split('@')[0] ||
    '사용자'
  return {
    id: sbUser.id,
    name,
    email: sbUser.email || '',
  }
}

function mapSupabaseError(err, fallbackMsg) {
  const msg = String(err?.message || '')
  if (msg.includes('Invalid login credentials')) {
    return '이메일 또는 비밀번호가 올바르지 않습니다.'
  }
  if (msg.includes('Email not confirmed')) {
    return '이메일 인증이 완료되지 않았습니다. 받은 편지함에서 인증 링크를 클릭해 주세요.'
  }
  if (msg.includes('User already registered')) {
    return '이미 가입된 이메일입니다. 로그인해 주세요.'
  }
  if (msg.includes('Password should be at least')) {
    return '비밀번호는 6자 이상으로 입력해 주세요.'
  }
  if (msg.includes('New password should be different')) {
    return '기존과 다른 새 비밀번호를 입력해 주세요.'
  }
  if (/rate limit|only request this after/i.test(msg)) {
    return '보안을 위해 잠시 후(약 1분 뒤) 다시 요청해 주세요.'
  }
  return msg || fallbackMsg
}

async function fetchSupabaseTeams(userId) {
  if (!supabase || !userId) return []

  const { data: teamRows, error: teamErr } = await supabase
    .from('teams')
    .select('id, name, church, owner_id, invite_code, created_at')
    .order('created_at', { ascending: false })

  if (teamErr || !teamRows || teamRows.length === 0) return []

  const teamIds = teamRows.map((t) => t.id)
  const { data: memberRows } = await supabase
    .from('team_members')
    .select('team_id, user_id, name, email, role, instrument, status, joined_at')
    .in('team_id', teamIds)
    .order('joined_at', { ascending: true })

  const membersByTeam = {}
  for (const m of memberRows || []) {
    if (!membersByTeam[m.team_id]) membersByTeam[m.team_id] = []
    membersByTeam[m.team_id].push({
      userId: m.user_id,
      name: m.name,
      email: m.email,
      role: m.role,
      instrument: m.instrument,
      status: m.status,
      joinedAt: m.joined_at,
    })
  }

  return teamRows.map((t) => ({
    id: t.id,
    name: t.name,
    church: t.church || '',
    ownerId: t.owner_id,
    inviteCode: t.invite_code,
    members: membersByTeam[t.id] || [],
  }))
}

async function hydrateSupabaseUser(sbUser) {
  if (!sbUser) return { user: null, teams: [] }
  const cached = readCachedAuth()
  const cachedName = cached.user?.id === sbUser.id ? cached.user.name : ''
  const cachedTeams = cached.user?.id === sbUser.id ? cached.teams : []

  let profileName = cachedName
  try {
    const { data: profile } = await supabase
      .from('profiles')
      .select('name')
      .eq('id', sbUser.id)
      .maybeSingle()
    if (profile?.name) profileName = profile.name
  } catch {
    // Keep cached or metadata name on transient network hiccup
  }

  let teams = cachedTeams
  try {
    teams = await fetchSupabaseTeams(sbUser.id)
  } catch {
    // Keep cached teams on transient network hiccup
  }

  const mapped = mapSupabaseUser(sbUser, profileName)
  writeCachedAuth(mapped, teams)
  return { user: mapped, teams }
}

export function subscribeAuthState(callback, onPasswordRecovery = null) {
  if (!isSupabaseConfigured || !supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      if (typeof onPasswordRecovery === 'function') {
        onPasswordRecovery(session)
      }
      return
    }
    if (event === 'SIGNED_OUT') {
      clearCachedAuth()
      callback(null, [])
      return
    }
    if (!session?.user) {
      if (event === 'INITIAL_SESSION') {
        const saved = readSavedCredentials()
        if (saved?.autoLogin && !saved.pausedByLogout && saved.email && saved.password) {
          return
        }
        clearCachedAuth()
        callback(null, [])
      }
      return
    }

    // Immediately keep user signed in from persisted session (zero deadlock, zero flash)
    const cached = readCachedAuth()
    const quickName = cached.user?.id === session.user.id ? cached.user.name : ''
    const quickTeams = cached.user?.id === session.user.id ? cached.teams : []
    const quickUser = mapSupabaseUser(session.user, quickName)
    writeCachedAuth(quickUser, quickTeams)
    callback(quickUser, quickTeams)

    // Defer profile & teams hydration out of onAuthStateChange callback per Supabase v2 best practice
    const sbUser = session.user
    setTimeout(() => {
      hydrateSupabaseUser(sbUser)
        .then((res) => {
          if (res.user) callback(res.user, res.teams)
        })
        .catch(() => {})
    }, 0)
  })
  return () => data?.subscription?.unsubscribe?.()
}

// ==================== LOCAL FALLBACK DB (when Supabase / Server not connected) ====================
function getDefaultLocalDb() {
  return {
    users: {},
    sessions: {},
    teams: {},
    shares: {},
  }
}

export function readLocalHybridDb() {
  try {
    const raw = localStorage.getItem(LOCAL_DB_KEY)
    if (!raw) {
      const def = getDefaultLocalDb()
      localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(def))
      return def
    }
    const parsed = JSON.parse(raw)
    if (!parsed.users || !parsed.teams) return getDefaultLocalDb()
    parsed.shares = parsed.shares || {}
    parsed.sessions = parsed.sessions || {}
    return parsed
  } catch {
    return getDefaultLocalDb()
  }
}

export function writeLocalHybridDb(db) {
  try {
    localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(db))
  } catch {
    // ignore
  }
}

function getLocalSessionUser(db) {
  const token = getSavedToken()
  if (!token) return null
  const userId = db.sessions[token]
  return userId ? db.users[userId] || null : null
}

function getLocalUserTeams(db, userId) {
  if (!userId) return []
  return Object.values(db.teams).filter((t) => t.members?.some((m) => m.userId === userId))
}

function cleanUser(u) {
  return u ? { id: u.id, name: u.name, email: u.email } : null
}

// ==================== HYBRID AUTH & TEAM ACTIONS ====================
let autoLoginInFlight = null

async function trySilentAutoLogin() {
  if (autoLoginInFlight) return autoLoginInFlight
  autoLoginInFlight = (async () => {
    const saved = await readSavedCredentialsAsync()
    if (!saved?.autoLogin || saved.pausedByLogout || !saved.email || !saved.password) {
      return null
    }
    try {
      const res = await loginEmail({
        email: saved.email,
        password: saved.password,
        remember: true,
      })
      return res?.user ? res : null
    } catch {
      pauseAutoLoginAfterLogout()
      return null
    } finally {
      autoLoginInFlight = null
    }
  })()
  return autoLoginInFlight
}

export async function fetchCurrentAuth() {
  if (isSupabaseConfigured && supabase) {
    // Read persisted localStorage session first (auto-refreshes token cleanly without forcing network-only logout)
    const { data: sessionData } = await supabase.auth.getSession()
    const sessionUser = sessionData?.session?.user || null
    if (sessionUser) {
      return await hydrateSupabaseUser(sessionUser)
    }

    // Fallback check in case session is still finalizing
    try {
      const { data: userData } = await supabase.auth.getUser()
      if (userData?.user) {
        return await hydrateSupabaseUser(userData.user)
      }
    } catch {
      const cached = readCachedAuth()
      if (cached.user) return cached
    }

    // Automatic silent re-login if user saved ID & password for auto-login
    const autoSignedIn = await trySilentAutoLogin()
    if (autoSignedIn?.user) return autoSignedIn

    clearCachedAuth()
    return { user: null, teams: [] }
  }

  const token = getSavedToken()
  if (token.startsWith('loc-tok-')) {
    const db = readLocalHybridDb()
    const user = getLocalSessionUser(db)
    const cleaned = cleanUser(user)
    const teams = user ? getLocalUserTeams(db, user.id) : []
    if (cleaned) {
      writeCachedAuth(cleaned, teams)
      return { user: cleaned, teams }
    }
    const cached = readCachedAuth()
    if (cached.user) return cached
  }

  if (token) {
    const r = await tryApiJson('/api/auth/me', { headers: authHeaders() })
    if (!r.fallback && r.ok && r.data?.user) {
      writeCachedAuth(r.data.user, r.data.teams || [])
      return r.data
    }
    // Preserve signed-in session across ephemeral serverless cold-starts until explicit logout
    const cached = readCachedAuth()
    if (cached.user) return cached
  }

  const db = readLocalHybridDb()
  const user = getLocalSessionUser(db)
  const cleaned = cleanUser(user)
  const teams = user ? getLocalUserTeams(db, user.id) : []
  if (cleaned) {
    writeCachedAuth(cleaned, teams)
    return { user: cleaned, teams }
  }

  // Automatic silent re-login if user saved ID & password for auto-login
  const autoSignedIn = await trySilentAutoLogin()
  if (autoSignedIn?.user) return autoSignedIn

  return { user: null, teams: [] }
}

export async function loginEmail({ email, password, remember = true }) {
  const cleanEmail = String(email || '').trim().toLowerCase()
  const persistCreds = (userObj) => {
    if (remember) {
      saveLoginCredentials({
        email: cleanEmail,
        password,
        autoLogin: true,
        pausedByLogout: false,
        name: userObj?.name || '',
      })
    } else {
      clearSavedCredentials()
    }
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    })
    if (error) throw new Error(mapSupabaseError(error, '로그인에 실패했습니다.'))
    const hydrated = await hydrateSupabaseUser(data.user)
    persistCreds(hydrated.user)
    return hydrated
  }

  const r = await tryApiJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: cleanEmail, password }),
  })
  if (!r.fallback) {
    if (!r.ok) throw new Error(r.data?.error || '로그인에 실패했습니다.')
    setSavedToken(r.data.token)
    writeCachedAuth(r.data.user, r.data.teams || [])
    persistCreds(r.data.user)
    return r.data
  }

  const db = readLocalHybridDb()
  const user = Object.values(db.users).find((u) => u.email === cleanEmail && u.password === password)
  if (!user) throw new Error('이메일 또는 비밀번호가 올바르지 않습니다.')
  const token = `loc-tok-${Date.now().toString(36)}`
  db.sessions[token] = user.id
  writeLocalHybridDb(db)
  setSavedToken(token)
  const cleaned = cleanUser(user)
  const teams = getLocalUserTeams(db, user.id)
  writeCachedAuth(cleaned, teams)
  persistCreds(cleaned)
  return { token, user: cleaned, teams }
}

export async function registerEmail({ name, email, password, remember = true }) {
  const cleanName = String(name || '').trim()
  const cleanEmail = String(email || '').trim().toLowerCase()

  if (!cleanName || !cleanEmail || String(password || '').length < 6) {
    throw new Error('이름, 이메일, 비밀번호(6자 이상)를 정확히 입력해 주세요.')
  }

  const persistCreds = () => {
    if (remember) {
      saveLoginCredentials({
        email: cleanEmail,
        password,
        autoLogin: true,
        pausedByLogout: false,
        name: cleanName,
      })
    } else {
      clearSavedCredentials()
    }
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: { name: cleanName },
      },
    })
    if (error) throw new Error(mapSupabaseError(error, '회원가입에 실패했습니다.'))

    // If email confirmation is required, session will be null until confirmed
    if (!data.session) {
      if (remember) {
        saveLoginCredentials({
          email: cleanEmail,
          password,
          autoLogin: true,
          pausedByLogout: true,
          name: cleanName,
        })
      }
      return {
        user: null,
        teams: [],
        needsEmailConfirmation: true,
      }
    }

    const user = mapSupabaseUser(data.user, cleanName)
    writeCachedAuth(user, [])
    persistCreds()
    return { user, teams: [] }
  }

  const r = await tryApiJson('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: cleanName, email: cleanEmail, password }),
  })
  if (!r.fallback) {
    if (!r.ok) throw new Error(r.data?.error || '회원가입에 실패했습니다.')
    setSavedToken(r.data.token)
    writeCachedAuth(r.data.user, r.data.teams || [])
    persistCreds()
    return r.data
  }

  const db = readLocalHybridDb()
  if (Object.values(db.users).some((u) => u.email === cleanEmail)) {
    throw new Error('이미 가입된 이메일입니다. 로그인해 주세요.')
  }
  const uid = `usr-${Date.now().toString(36)}`
  const user = { id: uid, name: cleanName, email: cleanEmail, password, createdAt: new Date().toISOString() }
  db.users[uid] = user
  const token = `loc-tok-${Date.now().toString(36)}`
  db.sessions[token] = uid
  writeLocalHybridDb(db)
  setSavedToken(token)
  const cleaned = cleanUser(user)
  writeCachedAuth(cleaned, [])
  persistCreds()
  return { token, user: cleaned, teams: [] }
}

export function maskEmailAddress(rawEmail) {
  const str = String(rawEmail || '').trim()
  const at = str.indexOf('@')
  if (at <= 0) return '***'
  const local = str.slice(0, at)
  const domain = str.slice(at + 1)
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2)
  const stars = '*'.repeat(Math.max(3, local.length - visible.length))
  return `${visible}${stars}@${domain}`
}

export async function findAccountEmailByName({ name }) {
  const cleanName = String(name || '').trim()
  if (cleanName.length < 2) {
    throw new Error('가입 시 등록한 이름을 2자 이상 입력해 주세요.')
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('find_masked_email_by_name', {
      p_name: cleanName,
    })
    if (error) {
      const msg = String(error.message || '')
      if (error.code === 'PGRST202' || /find_masked_email_by_name|schema cache|not found/i.test(msg)) {
        throw new Error(
          'Supabase에 아이디 찾기 함수가 아직 등록되지 않았습니다. Supabase SQL Editor에서 최신 schema.sql을 실행해 주세요.'
        )
      }
      throw new Error(mapSupabaseError(error, '아이디(이메일) 조회에 실패했습니다.'))
    }
    const accounts = Array.isArray(data) ? data : []
    return { accounts }
  }

  const r = await tryApiJson('/api/auth/find-id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: cleanName }),
  })
  if (!r.fallback) {
    if (!r.ok) throw new Error(r.data?.error || '아이디(이메일) 조회에 실패했습니다.')
    return { accounts: Array.isArray(r.data?.accounts) ? r.data.accounts : [] }
  }

  const db = readLocalHybridDb()
  const target = cleanName.toLowerCase()
  const accounts = Object.values(db.users || {})
    .filter((u) => String(u.name || '').trim().toLowerCase() === target)
    .slice(0, 5)
    .map((u) => ({
      maskedEmail: maskEmailAddress(u.email),
      createdAt: u.createdAt || null,
    }))
  return { accounts }
}

export async function requestPasswordReset({ email, name = '', newPassword = '' }) {
  const cleanEmail = String(email || '').trim().toLowerCase()
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('가입한 이메일 주소를 정확히 입력해 주세요.')
  }

  if (isSupabaseConfigured && supabase) {
    const redirectTo = `${window.location.origin}${window.location.pathname}`
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo })
    if (error) {
      throw new Error(mapSupabaseError(error, '비밀번호 재설정 메일 발송에 실패했습니다.'))
    }
    return { mode: 'email-sent', email: cleanEmail }
  }

  const cleanName = String(name || '').trim()
  if (!cleanName || String(newPassword || '').length < 6) {
    throw new Error('가입한 이름, 이메일, 새 비밀번호(6자 이상)를 모두 입력해 주세요.')
  }

  const r = await tryApiJson('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: cleanName, email: cleanEmail, newPassword }),
  })
  if (!r.fallback) {
    if (!r.ok) throw new Error(r.data?.error || '비밀번호 재설정에 실패했습니다.')
    const saved = readSavedCredentials()
    if (saved?.email === cleanEmail) {
      saveLoginCredentials({
        email: cleanEmail,
        password: newPassword,
        autoLogin: saved.autoLogin,
        pausedByLogout: true,
      })
    }
    return { mode: 'direct-reset', email: cleanEmail }
  }

  const db = readLocalHybridDb()
  const user = Object.values(db.users || {}).find(
    (u) =>
      String(u.email || '').trim().toLowerCase() === cleanEmail &&
      String(u.name || '').trim().toLowerCase() === cleanName.toLowerCase()
  )
  if (!user) {
    throw new Error('입력하신 이름과 이메일이 일치하는 계정을 찾을 수 없습니다.')
  }
  user.password = String(newPassword)
  writeLocalHybridDb(db)
  const saved = readSavedCredentials()
  if (saved?.email === cleanEmail) {
    saveLoginCredentials({
      email: cleanEmail,
      password: newPassword,
      autoLogin: saved.autoLogin,
      pausedByLogout: true,
    })
  }
  return { mode: 'direct-reset', email: cleanEmail }
}

export async function updateAccountPassword({ newPassword }) {
  const pw = String(newPassword || '')
  if (pw.length < 6) {
    throw new Error('새 비밀번호는 6자 이상으로 입력해 주세요.')
  }

  const syncSavedPassword = (targetEmail) => {
    const saved = readSavedCredentials()
    if (saved?.autoLogin && targetEmail && saved.email === String(targetEmail).trim().toLowerCase()) {
      saveLoginCredentials({
        email: saved.email,
        password: pw,
        autoLogin: true,
        pausedByLogout: false,
      })
    }
  }

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.auth.updateUser({ password: pw })
    if (error) {
      throw new Error(mapSupabaseError(error, '비밀번호 변경에 실패했습니다.'))
    }
    if (window.location.hash && window.location.hash.includes('type=recovery')) {
      window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`)
    }
    const authRes = await fetchCurrentAuth()
    syncSavedPassword(authRes?.user?.email)
    return authRes
  }

  const db = readLocalHybridDb()
  const user = getLocalSessionUser(db)
  if (!user) {
    throw new Error('로그인 상태를 확인할 수 없습니다. 다시 로그인해 주세요.')
  }
  user.password = pw
  writeLocalHybridDb(db)
  syncSavedPassword(user.email)
  return { user: cleanUser(user), teams: getLocalUserTeams(db, user.id) }
}

export async function logoutAccount({ forgetSaved = false } = {}) {
  clearCachedAuth()
  if (forgetSaved) {
    clearSavedCredentials()
  } else {
    pauseAutoLoginAfterLogout()
  }

  if (isSupabaseConfigured && supabase) {
    await supabase.auth.signOut()
    return
  }

  const token = getSavedToken()
  if (token && !token.startsWith('loc-tok-')) {
    await tryApiJson('/api/auth/logout', { method: 'POST', headers: authHeaders() })
  } else if (token) {
    const db = readLocalHybridDb()
    delete db.sessions[token]
    writeLocalHybridDb(db)
  }
  setSavedToken('')
}

export async function createTeam({ name, church }) {
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser()
    const sbUser = userData?.user
    if (!sbUser) throw new Error('팀을 만들려면 먼저 로그인해 주세요.')

    const { data: profile } = await supabase
      .from('profiles')
      .select('name, email')
      .eq('id', sbUser.id)
      .maybeSingle()

    const inviteCode = `WOORIDLE-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
    const { data: created, error: teamErr } = await supabase
      .from('teams')
      .insert({
        name: String(name).trim(),
        church: String(church || '').trim(),
        owner_id: sbUser.id,
        invite_code: inviteCode,
      })
      .select('id, name, church, owner_id, invite_code')
      .single()

    if (teamErr) throw new Error(mapSupabaseError(teamErr, '팀 생성에 실패했습니다.'))

    const { error: memErr } = await supabase.from('team_members').insert({
      team_id: created.id,
      user_id: sbUser.id,
      name: profile?.name || sbUser.user_metadata?.name || '찬양인도자',
      email: profile?.email || sbUser.email || '',
      role: 'leader',
      instrument: '찬양인도',
      status: 'approved',
    })
    if (memErr) throw new Error(mapSupabaseError(memErr, '팀 리더 등록에 실패했습니다.'))

    const teams = await fetchSupabaseTeams(sbUser.id)
    const cached = readCachedAuth()
    if (cached.user) writeCachedAuth(cached.user, teams)
    const team = teams.find((t) => t.id === created.id) || teams[0]
    return { team, teams }
  }

  const r = await tryApiJson('/api/teams', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ name, church }),
  })
  if (!r.fallback) {
    if (!r.ok) throw new Error(r.data?.error || '팀 생성에 실패했습니다.')
    const cached = readCachedAuth()
    if (cached.user) writeCachedAuth(cached.user, r.data.teams || [])
    return r.data
  }

  const db = readLocalHybridDb()
  const user = getLocalSessionUser(db)
  if (!user) throw new Error('팀을 만들려면 먼저 로그인해 주세요.')
  const teamId = `team-${Date.now().toString(36)}`
  const team = {
    id: teamId,
    name: String(name).trim(),
    church: String(church || '').trim(),
    ownerId: user.id,
    inviteCode: `WOORIDLE-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    members: [
      { userId: user.id, name: user.name, email: user.email, role: 'leader', instrument: '찬양인도', status: 'approved' },
    ],
  }
  db.teams[teamId] = team
  writeLocalHybridDb(db)
  const nextTeams = getLocalUserTeams(db, user.id)
  writeCachedAuth(cleanUser(user), nextTeams)
  return { team, teams: nextTeams }
}

export async function joinTeamByCode({ inviteCode, instrument }) {
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser()
    const sbUser = userData?.user
    if (!sbUser) throw new Error('팀에 가입 신청하려면 먼저 로그인해 주세요.')

    const { data, error } = await supabase.rpc('join_team_by_code', {
      p_invite_code: String(inviteCode || '').trim(),
      p_instrument: String(instrument || '팀원').trim(),
    })
    if (error) throw new Error(mapSupabaseError(error, '팀 가입 신청에 실패했습니다.'))

    const teams = await fetchSupabaseTeams(sbUser.id)
    const cached = readCachedAuth()
    if (cached.user) writeCachedAuth(cached.user, teams)
    const team = teams.find((t) => t.id === data?.teamId) || {
      id: data?.teamId,
      name: data?.teamName || '찬양팀',
    }
    return { team, status: data?.status || 'pending', teams }
  }

  const r = await tryApiJson('/api/teams/join', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ inviteCode, instrument }),
  })
  if (!r.fallback) {
    if (!r.ok) throw new Error(r.data?.error || '팀 가입 신청에 실패했습니다.')
    const cached = readCachedAuth()
    if (cached.user) writeCachedAuth(cached.user, r.data.teams || [])
    return r.data
  }

  const db = readLocalHybridDb()
  const user = getLocalSessionUser(db)
  if (!user) throw new Error('팀에 가입 신청하려면 먼저 로그인해 주세요.')
  const code = String(inviteCode || '').trim().toUpperCase()
  const team = Object.values(db.teams).find((t) => t.inviteCode.toUpperCase() === code)
  if (!team) throw new Error('초대 코드에 해당하는 찬양팀을 찾을 수 없습니다.')
  const existing = team.members.find((m) => m.userId === user.id)
  if (!existing) {
    team.members.push({
      userId: user.id,
      name: user.name,
      email: user.email,
      role: 'member',
      instrument: String(instrument || '팀원').trim(),
      status: 'pending',
    })
    writeLocalHybridDb(db)
  }
  const nextTeams = getLocalUserTeams(db, user.id)
  writeCachedAuth(cleanUser(user), nextTeams)
  return { team, status: existing?.status || 'pending', teams: nextTeams }
}

export async function manageTeamMember(teamId, memberUserId, action) {
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser()
    const sbUser = userData?.user
    if (!sbUser) throw new Error('로그인이 필요합니다.')

    if (action === 'approve') {
      const { error } = await supabase
        .from('team_members')
        .update({ status: 'approved' })
        .eq('team_id', teamId)
        .eq('user_id', memberUserId)
      if (error) throw new Error(mapSupabaseError(error, '멤버 승인에 실패했습니다.'))
    } else if (action === 'remove') {
      const { error } = await supabase
        .from('team_members')
        .delete()
        .eq('team_id', teamId)
        .eq('user_id', memberUserId)
      if (error) throw new Error(mapSupabaseError(error, '멤버 제외에 실패했습니다.'))
    }

    const teams = await fetchSupabaseTeams(sbUser.id)
    const cached = readCachedAuth()
    if (cached.user) writeCachedAuth(cached.user, teams)
    const team = teams.find((t) => t.id === teamId) || null
    return { team, teams }
  }

  const r = await tryApiJson(
    `/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(memberUserId)}`,
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ action }),
    }
  )
  if (!r.fallback) {
    if (!r.ok) throw new Error(r.data?.error || '멤버 상태 변경에 실패했습니다.')
    const cached = readCachedAuth()
    if (cached.user) writeCachedAuth(cached.user, r.data.teams || [])
    return r.data
  }

  const db = readLocalHybridDb()
  const user = getLocalSessionUser(db)
  const team = db.teams[teamId]
  if (!user || !team || team.ownerId !== user.id) {
    throw new Error('팀 인도자만 멤버를 관리할 수 있습니다.')
  }
  if (action === 'approve') {
    const member = team.members.find((m) => m.userId === memberUserId)
    if (member) member.status = 'approved'
  } else if (action === 'remove' && memberUserId !== team.ownerId) {
    team.members = team.members.filter((m) => m.userId !== memberUserId)
  }
  writeLocalHybridDb(db)
  const nextTeams = getLocalUserTeams(db, user.id)
  writeCachedAuth(cleanUser(user), nextTeams)
  return { team, teams: nextTeams }
}

export async function refreshUserTeams(userId = '') {
  if (isSupabaseConfigured && supabase) {
    let uid = userId
    if (!uid) {
      const { data: sessData } = await supabase.auth.getSession()
      uid = sessData?.session?.user?.id || ''
    }
    if (!uid) return null
    const teams = await fetchSupabaseTeams(uid)
    const cached = readCachedAuth()
    if (cached.user && cached.user.id === uid) {
      writeCachedAuth(cached.user, teams)
    }
    return teams
  }

  const token = getSavedToken()
  if (token && !token.startsWith('loc-tok-')) {
    const r = await tryApiJson('/api/auth/me', { headers: authHeaders() })
    if (!r.fallback && r.ok && r.data?.user) {
      const teams = r.data.teams || []
      writeCachedAuth(r.data.user, teams)
      return teams
    }
  }

  const db = readLocalHybridDb()
  const user = getLocalSessionUser(db)
  if (!user) return null
  const teams = getLocalUserTeams(db, user.id)
  writeCachedAuth(cleanUser(user), teams)
  return teams
}

export function subscribeTeamUpdates(userId, onTeamsUpdated) {
  if (!userId || typeof onTeamsUpdated !== 'function') return () => {}
  let disposed = false
  let inFlight = false

  const triggerRefresh = () => {
    if (disposed || inFlight) return
    inFlight = true
    refreshUserTeams(userId)
      .then((teams) => {
        if (!disposed && Array.isArray(teams)) {
          onTeamsUpdated(teams)
        }
      })
      .catch(() => {})
      .finally(() => {
        inFlight = false
      })
  }

  // Immediate refresh when returning to the app/tab on iPad or Desktop
  const onFocusOrVisible = () => {
    if (document.visibilityState === 'visible') {
      triggerRefresh()
    }
  }
  window.addEventListener('focus', onFocusOrVisible)
  document.addEventListener('visibilitychange', onFocusOrVisible)

  // Foreground poll every 10 seconds so join requests appear automatically without manual page reload
  const pollTimer = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      triggerRefresh()
    }
  }, 10000)

  // Supabase Realtime listener (instant <1s push when Replication is enabled on team_members)
  let channel = null
  if (isSupabaseConfigured && supabase && typeof supabase.channel === 'function') {
    try {
      channel = supabase
        .channel(`team-members-live-${userId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'team_members' },
          () => {
            triggerRefresh()
          }
        )
        .subscribe()
    } catch {
      channel = null
    }
  }

  return () => {
    disposed = true
    window.removeEventListener('focus', onFocusOrVisible)
    document.removeEventListener('visibilitychange', onFocusOrVisible)
    window.clearInterval(pollTimer)
    if (channel && supabase && typeof supabase.removeChannel === 'function') {
      try {
        supabase.removeChannel(channel)
      } catch {
        // ignore
      }
    }
  }
}

export function getRememberedSharePin(shareId) {
  try {
    const map = JSON.parse(localStorage.getItem(PIN_CACHE_KEY) || '{}')
    return map[shareId] || ''
  } catch {
    return ''
  }
}

export function rememberSharePin(shareId, pin) {
  try {
    const map = JSON.parse(localStorage.getItem(PIN_CACHE_KEY) || '{}')
    map[shareId] = pin
    localStorage.setItem(PIN_CACHE_KEY, JSON.stringify(map))
  } catch {
    // ignore
  }
}

function evaluateLocalShareAccess(record, pin) {
  const db = readLocalHybridDb()
  const user = getLocalSessionUser(db)
  const expired = Boolean(record.expiresAt && new Date(record.expiresAt).getTime() < Date.now())
  const meta = {
    id: record.id,
    title: record.conti?.title || '찬양 콘티',
    date: record.conti?.date || '',
    leader: record.conti?.leader || '',
    songCount: record.conti?.songs?.length || 0,
    accessMode: record.accessMode || 'pin',
    teamId: record.teamId || null,
    teamName: record.teamName || '',
    expiresAt: record.expiresAt || null,
    expired,
  }

  if (expired) return { authorized: false, locked: true, reason: 'expired', meta }

  let authorized = false
  let unlockedBy = ''
  const mode = record.accessMode || 'public'

  if (mode === 'public') {
    authorized = true
    unlockedBy = 'public'
  } else {
    if (user) {
      if (record.ownerId && record.ownerId === user.id) {
        authorized = true
        unlockedBy = 'leader'
      } else if (record.teamId && db.teams[record.teamId]) {
        const member = db.teams[record.teamId].members.find(
          (m) => m.userId === user.id && m.status === 'approved'
        )
        if (member) {
          authorized = true
          unlockedBy = 'team'
        }
      }
    }
    if (!authorized && (mode === 'pin' || mode === 'hybrid') && record.pin) {
      if (pin && String(pin).trim() === String(record.pin).trim()) {
        authorized = true
        unlockedBy = 'pin'
      }
    }
  }

  if (!authorized) {
    const pendingTeam =
      user &&
      record.teamId &&
      db.teams[record.teamId]?.members?.some((m) => m.userId === user.id && m.status === 'pending')
    return {
      authorized: false,
      locked: true,
      wrongPin: Boolean(pin),
      pendingTeam: Boolean(pendingTeam),
      meta,
    }
  }

  return { authorized: true, locked: false, unlockedBy, meta, conti: record.conti }
}

export async function fetchViewerShare(shareId, pin = '') {
  if (isSupabaseConfigured && supabase && !shareId.startsWith('loc-')) {
    const { data, error } = await supabase.rpc('get_shared_conti', {
      p_share_id: shareId,
      p_pin: String(pin || ''),
    })
    if (error) throw new Error(mapSupabaseError(error, '공유된 콘티를 불러올 수 없습니다.'))
    return data
  }

  if (shareId.startsWith('loc-')) {
    const db = readLocalHybridDb()
    const record = db.shares[shareId]
    if (!record) throw new Error('공유된 콘티를 찾을 수 없거나 삭제되었습니다.')
    return evaluateLocalShareAccess(record, pin)
  }

  const headers = authHeaders(pin ? { 'X-Share-Pin': pin } : {})
  const r = await tryApiJson(`/api/shares/${encodeURIComponent(shareId)}`, { headers })
  if (!r.fallback) {
    if (!r.ok) throw new Error(r.data?.error || '공유된 콘티를 불러올 수 없습니다.')
    return r.data
  }

  const db = readLocalHybridDb()
  const record = db.shares[shareId]
  if (!record) throw new Error('공유된 콘티를 찾을 수 없습니다.')
  return evaluateLocalShareAccess(record, pin)
}

export function loadViewerPersonalNotes(scopeKey) {
  try {
    const all = JSON.parse(localStorage.getItem(VIEWER_NOTES_KEY) || '{}')
    return all[scopeKey] || {}
  } catch {
    return {}
  }
}

export function saveViewerPersonalNotes(scopeKey, songNotesMap) {
  try {
    const all = JSON.parse(localStorage.getItem(VIEWER_NOTES_KEY) || '{}')
    all[scopeKey] = songNotesMap
    localStorage.setItem(VIEWER_NOTES_KEY, JSON.stringify(all))
  } catch {
    // ignore
  }
}

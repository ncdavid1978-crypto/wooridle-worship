const AUTH_TOKEN_KEY = 'selah_auth_token_v1'
const PIN_CACHE_KEY = 'selah_share_pins_v1'
const VIEWER_NOTES_KEY = 'selah_viewer_personal_notes_v1'
const LOCAL_DB_KEY = 'selah_hybrid_local_db_v1'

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

// Safely call backend API; returns { fallback: true } if server/proxy rejects non-JSON response
async function tryApiJson(url, options = {}) {
  try {
    const res = await fetch(url, options)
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

// ==================== LOCAL FALLBACK DB (Exact mirror of server schema) ====================
function getDefaultLocalDb() {
  return {
    users: {
      'usr-demo-leader': { id: 'usr-demo-leader', name: '김은혜 인도자', email: 'leader@wooridle.church', password: 'wooridle1234' },
      'usr-demo-keys': { id: 'usr-demo-keys', name: '이서연 (건반)', email: 'keys@wooridle.church', password: 'wooridle1234' },
      'usr-demo-guitar': { id: 'usr-demo-guitar', name: '박민준 (일렉기타)', email: 'guitar@wooridle.church', password: 'wooridle1234' },
      'usr-demo-pending': { id: 'usr-demo-pending', name: '최하은 (싱어)', email: 'singer@wooridle.church', password: 'wooridle1234' },
    },
    sessions: {},
    teams: {
      'team-sunday-2': {
        id: 'team-sunday-2',
        name: '주일 2부 찬양팀',
        church: '우리들교회',
        ownerId: 'usr-demo-leader',
        inviteCode: 'WOORIDLE-2026',
        members: [
          { userId: 'usr-demo-leader', name: '김은혜 인도자', email: 'leader@wooridle.church', role: 'leader', instrument: '찬양인도', status: 'approved' },
          { userId: 'usr-demo-keys', name: '이서연', email: 'keys@wooridle.church', role: 'member', instrument: '건반', status: 'approved' },
          { userId: 'usr-demo-guitar', name: '박민준', email: 'guitar@wooridle.church', role: 'member', instrument: '일렉기타', status: 'approved' },
          { userId: 'usr-demo-pending', name: '최하은', email: 'singer@wooridle.church', role: 'member', instrument: '싱어', status: 'pending' },
        ],
      },
    },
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
export async function fetchCurrentAuth() {
  const token = getSavedToken()
  if (token.startsWith('loc-tok-')) {
    const db = readLocalHybridDb()
    const user = getLocalSessionUser(db)
    return { user: cleanUser(user), teams: user ? getLocalUserTeams(db, user.id) : [] }
  }

  const r = await tryApiJson('/api/auth/me', { headers: authHeaders() })
  if (!r.fallback && r.ok) return r.data

  const db = readLocalHybridDb()
  const user = getLocalSessionUser(db)
  return { user: cleanUser(user), teams: user ? getLocalUserTeams(db, user.id) : [] }
}

export async function loginDemo(role = 'leader') {
  const r = await tryApiJson('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role }),
  })
  if (!r.fallback) {
    if (!r.ok) throw new Error(r.data?.error || '데모 로그인에 실패했습니다.')
    setSavedToken(r.data.token)
    return r.data
  }

  const db = readLocalHybridDb()
  const uid = role === 'member' ? 'usr-demo-keys' : 'usr-demo-leader'
  const user = db.users[uid]
  const token = `loc-tok-${Date.now().toString(36)}`
  db.sessions[token] = user.id
  writeLocalHybridDb(db)
  setSavedToken(token)
  return { token, user: cleanUser(user), teams: getLocalUserTeams(db, user.id) }
}

export async function loginEmail({ email, password }) {
  const r = await tryApiJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!r.fallback) {
    if (!r.ok) throw new Error(r.data?.error || '로그인에 실패했습니다.')
    setSavedToken(r.data.token)
    return r.data
  }

  const db = readLocalHybridDb()
  const cleanEmail = String(email || '').trim().toLowerCase()
  const user = Object.values(db.users).find((u) => u.email === cleanEmail && u.password === password)
  if (!user) throw new Error('이메일 또는 비밀번호가 올바르지 않습니다.')
  const token = `loc-tok-${Date.now().toString(36)}`
  db.sessions[token] = user.id
  writeLocalHybridDb(db)
  setSavedToken(token)
  return { token, user: cleanUser(user), teams: getLocalUserTeams(db, user.id) }
}

export async function registerEmail({ name, email, password }) {
  const r = await tryApiJson('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  })
  if (!r.fallback) {
    if (!r.ok) throw new Error(r.data?.error || '회원가입에 실패했습니다.')
    setSavedToken(r.data.token)
    return r.data
  }

  const db = readLocalHybridDb()
  const cleanEmail = String(email || '').trim().toLowerCase()
  if (Object.values(db.users).some((u) => u.email === cleanEmail)) {
    throw new Error('이미 가입된 이메일입니다. 로그인해 주세요.')
  }
  const uid = `usr-${Date.now().toString(36)}`
  const user = { id: uid, name: String(name).trim(), email: cleanEmail, password }
  db.users[uid] = user
  const token = `loc-tok-${Date.now().toString(36)}`
  db.sessions[token] = uid
  writeLocalHybridDb(db)
  setSavedToken(token)
  return { token, user: cleanUser(user), teams: [] }
}

export async function logoutAccount() {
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
  const r = await tryApiJson('/api/teams', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ name, church }),
  })
  if (!r.fallback) {
    if (!r.ok) throw new Error(r.data?.error || '팀 생성에 실패했습니다.')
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
  return { team, teams: getLocalUserTeams(db, user.id) }
}

export async function joinTeamByCode({ inviteCode, instrument }) {
  const r = await tryApiJson('/api/teams/join', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ inviteCode, instrument }),
  })
  if (!r.fallback) {
    if (!r.ok) throw new Error(r.data?.error || '팀 가입 신청에 실패했습니다.')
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
  return { team, status: existing?.status || 'pending', teams: getLocalUserTeams(db, user.id) }
}

export async function manageTeamMember(teamId, memberUserId, action) {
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
  return { team, teams: getLocalUserTeams(db, user.id) }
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

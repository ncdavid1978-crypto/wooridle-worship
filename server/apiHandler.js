import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'

const IS_VERCEL = Boolean(process.env.VERCEL)
const DATA_DIR = IS_VERCEL ? path.join(os.tmpdir(), 'selah-conti-data') : path.resolve(process.cwd(), 'data')
const DB_FILE = path.join(DATA_DIR, 'db.json')
const LEGACY_SHARES_FILE = path.join(DATA_DIR, 'shares.json')

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

const SEARCH_CACHE = new Map()
const IMAGE_CACHE = new Map()
const MAX_IMAGE_CACHE = 80

function setImageCache(key, entry) {
  if (IMAGE_CACHE.size >= MAX_IMAGE_CACHE) {
    const oldestKey = IMAGE_CACHE.keys().next().value
    IMAGE_CACHE.delete(oldestKey)
  }
  IMAGE_CACHE.set(key, entry)
}

function hashSecret(plain, salt = crypto.randomBytes(12).toString('hex')) {
  const derived = crypto.scryptSync(String(plain), salt, 32).toString('hex')
  return `${salt}:${derived}`
}

function verifySecret(plain, stored) {
  if (!plain || !stored || !stored.includes(':')) return false
  const [salt, expected] = stored.split(':')
  const derived = crypto.scryptSync(String(plain), salt, 32).toString('hex')
  try {
    return crypto.timingSafeEqual(Buffer.from(derived, 'hex'), Buffer.from(expected, 'hex'))
  } catch {
    return false
  }
}

function createInitialDb() {
  const demoLeaderId = 'usr-demo-leader'
  const demoTeamId = 'team-sunday-2'
  let legacyShares = {}
  if (fs.existsSync(LEGACY_SHARES_FILE)) {
    try {
      legacyShares = JSON.parse(fs.readFileSync(LEGACY_SHARES_FILE, 'utf-8'))
    } catch {
      legacyShares = {}
    }
  }

  return {
    users: {
      [demoLeaderId]: {
        id: demoLeaderId,
        name: '김은혜 인도자',
        email: 'leader@wooridle.church',
        passwordHash: hashSecret('wooridle1234'),
        createdAt: new Date().toISOString(),
      },
      'usr-demo-keys': {
        id: 'usr-demo-keys',
        name: '이서연 (건반)',
        email: 'keys@wooridle.church',
        passwordHash: hashSecret('wooridle1234'),
        createdAt: new Date().toISOString(),
      },
      'usr-demo-guitar': {
        id: 'usr-demo-guitar',
        name: '박민준 (일렉기타)',
        email: 'guitar@wooridle.church',
        passwordHash: hashSecret('wooridle1234'),
        createdAt: new Date().toISOString(),
      },
      'usr-demo-pending': {
        id: 'usr-demo-pending',
        name: '최하은 (싱어)',
        email: 'singer@wooridle.church',
        passwordHash: hashSecret('wooridle1234'),
        createdAt: new Date().toISOString(),
      },
    },
    sessions: {},
    teams: {
      [demoTeamId]: {
        id: demoTeamId,
        name: '주일 2부 찬양팀',
        church: '우리들교회',
        ownerId: demoLeaderId,
        inviteCode: 'WOORIDLE-2026',
        createdAt: new Date().toISOString(),
        members: [
          {
            userId: demoLeaderId,
            name: '김은혜 인도자',
            email: 'leader@wooridle.church',
            role: 'leader',
            instrument: '찬양인도',
            status: 'approved',
            joinedAt: new Date().toISOString(),
          },
          {
            userId: 'usr-demo-keys',
            name: '이서연',
            email: 'keys@wooridle.church',
            role: 'member',
            instrument: '건반',
            status: 'approved',
            joinedAt: new Date().toISOString(),
          },
          {
            userId: 'usr-demo-guitar',
            name: '박민준',
            email: 'guitar@wooridle.church',
            role: 'member',
            instrument: '일렉기타',
            status: 'approved',
            joinedAt: new Date().toISOString(),
          },
          {
            userId: 'usr-demo-pending',
            name: '최하은',
            email: 'singer@wooridle.church',
            role: 'member',
            instrument: '싱어',
            status: 'pending',
            joinedAt: new Date().toISOString(),
          },
        ],
      },
    },
    shares: legacyShares,
  }
}

function readDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDb()
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8')
    return initial
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'))
    parsed.users = parsed.users || {}
    parsed.sessions = parsed.sessions || {}
    parsed.teams = parsed.teams || {}
    parsed.shares = parsed.shares || {}
    return parsed
  } catch {
    const initial = createInitialDb()
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8')
    return initial
  }
}

function writeDb(db) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8')
}

function sanitizeUser(user) {
  return user ? { id: user.id, name: user.name, email: user.email } : null
}

function getSessionUser(req, db) {
  const auth = req.headers.authorization || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  if (!token) return null
  const session = db.sessions[token]
  if (!session) return null
  return db.users[session.userId] || null
}

function getUserTeams(db, userId) {
  if (!userId) return []
  return Object.values(db.teams).filter((team) => team.members?.some((m) => m.userId === userId))
}

async function readJsonBody(req, maxBytes = 15 * 1024 * 1024) {
  if (req.body && typeof req.body === 'object') return req.body
  if (typeof req.body === 'string' && req.body.length > 0) return JSON.parse(req.body)

  const raw = await new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > maxBytes) {
        reject(new Error('Payload too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')))
    req.on('error', reject)
  })
  return raw ? JSON.parse(raw) : {}
}

function isSafePublicHttpUrl(rawUrl) {
  try {
    const u = new URL(rawUrl)
    if (!['http:', 'https:'].includes(u.protocol)) return false
    const host = u.hostname.toLowerCase()
    if (
      host === 'localhost' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false
    }
    return true
  } catch {
    return false
  }
}

function isValidImageBuffer(buf) {
  if (!buf || buf.length < 512 || buf.length > 12 * 1024 * 1024) return false
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return true
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return true
  }
  return false
}

async function queryDaumImages(fullQuery, limit = 24) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4500)

  try {
    const res = await fetch(
      `https://search.daum.net/search?w=img&nil_search=btn&DA=NTB&enc=utf8&q=${encodeURIComponent(fullQuery)}`,
      {
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_UA,
          'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8',
        },
      }
    )

    if (!res.ok) throw new Error(`Daum 검색 응답 오류 (${res.status})`)

    const html = await res.text()
    const matches = [...html.matchAll(/thumbnail:\s*\{data:(\[[^\]]+\])\}/g)]
    const seen = new Set()
    const images = []

    for (let i = 0; i < matches.length; i++) {
      const m = matches[i]
      let variants
      try {
        variants = JSON.parse(m[1])
      } catch {
        continue
      }
      if (!Array.isArray(variants) || variants.length === 0) continue

      const hiRes =
        variants.find((v) => v.type === '656x0_80_wr') ||
        variants.find((v) => v.type === '600x0_65_wr') ||
        variants[0]
      const thumb =
        variants.find((v) => v.type === '600x0_65_wr') ||
        variants.find((v) => v.type === '656x0_80_wr') ||
        variants[0]

      if (!hiRes?.url || !isSafePublicHttpUrl(hiRes.url)) continue
      if (seen.has(hiRes.url)) continue
      seen.add(hiRes.url)

      const afterSlice = html.slice(m.index + m[0].length, m.index + m[0].length + 600)
      const titleMatch = afterSlice.match(/info:\s*\{[^}]*?title:\s*"([^"]*)"/)
      const owMatch = afterSlice.match(/ow:\s*"(\d+)"/)
      const ohMatch = afterSlice.match(/oh:\s*"(\d+)"/)

      const width = Number(owMatch?.[1] || hiRes.width || 0)
      const height = Number(ohMatch?.[1] || hiRes.height || 0)
      if ((width > 0 && width < 220) || (height > 0 && height < 220)) continue

      const rawTitle = (titleMatch?.[1] || fullQuery)
        .replace(/\\"/g, '"')
        .replace(/\\\//g, '/')
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .trim()

      const hiProxyParams = new URLSearchParams({ url: hiRes.url })
      if (thumb?.url && thumb.url !== hiRes.url) hiProxyParams.set('fallback', thumb.url)

      const thumbProxyParams = new URLSearchParams({ url: thumb?.url || hiRes.url })
      if (hiRes.url) thumbProxyParams.set('fallback', hiRes.url)

      images.push({
        id: `daum-${i}-${crypto.createHash('md5').update(hiRes.url).digest('hex').slice(0, 8)}`,
        title: rawTitle || fullQuery,
        source: 'Daum 이미지',
        imageUrl: `/api/image-proxy?${hiProxyParams.toString()}`,
        thumbnailUrl: `/api/image-proxy?${thumbProxyParams.toString()}`,
        originalUrl: hiRes.url,
        width,
        height,
        isPortrait: height >= width * 0.92,
      })

      if (images.length >= limit) break
    }

    images.sort((a, b) => Number(b.isPortrait) - Number(a.isPortrait))
    return images
  } finally {
    clearTimeout(timeout)
  }
}

async function queryDuckDuckGoImages(fullQuery, limit = 24) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 7000)

  try {
    const tokenRes = await fetch(
      `https://duckduckgo.com/?q=${encodeURIComponent(fullQuery)}&iax=images&ia=images`,
      {
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_UA,
          'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8',
        },
      }
    )
    if (!tokenRes.ok) throw new Error(`DDG 토큰 오류 (${tokenRes.status})`)

    const html = await tokenRes.text()
    const vqd = html.match(/vqd=["']?([0-9-]+)["']?/)?.[1] || html.match(/vqd=([0-9-]+)/)?.[1]
    if (!vqd) throw new Error('DDG 검색 토큰 없음')

    const imgRes = await fetch(
      `https://duckduckgo.com/i.js?l=kr-kr&o=json&q=${encodeURIComponent(fullQuery)}&vqd=${encodeURIComponent(vqd)}&f=,,,&p=1`,
      {
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_UA,
          'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8',
          Referer: 'https://duckduckgo.com/',
        },
      }
    )
    if (!imgRes.ok) throw new Error(`DDG 이미지 오류 (${imgRes.status})`)

    const data = await imgRes.json()
    const rawList = Array.isArray(data?.results) ? data.results : []
    const images = []
    const seen = new Set()

    for (let i = 0; i < rawList.length; i++) {
      const item = rawList[i]
      if (!item?.image || !isSafePublicHttpUrl(item.image) || seen.has(item.image)) continue
      seen.add(item.image)
      const width = Number(item.width) || 0
      const height = Number(item.height) || 0
      if ((width > 0 && width < 220) || (height > 0 && height < 220)) continue

      const thumbUrl = item.thumbnail && isSafePublicHttpUrl(item.thumbnail) ? item.thumbnail : item.image
      const proxyParams = new URLSearchParams({ url: item.image, fallback: thumbUrl })
      const thumbParams = new URLSearchParams({ url: thumbUrl, fallback: item.image })

      images.push({
        id: `ddg-${i}-${crypto.createHash('md5').update(item.image).digest('hex').slice(0, 8)}`,
        title: (item.title || fullQuery).trim(),
        source: '웹 이미지',
        imageUrl: `/api/image-proxy?${proxyParams.toString()}`,
        thumbnailUrl: `/api/image-proxy?${thumbParams.toString()}`,
        originalUrl: item.image,
        width,
        height,
        isPortrait: height >= width * 0.92,
      })
      if (images.length >= limit) break
    }

    images.sort((a, b) => Number(b.isPortrait) - Number(a.isPortrait))
    return images
  } finally {
    clearTimeout(timeout)
  }
}

async function queryNaverImages(fullQuery, limit = 24) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4500)

  try {
    const res = await fetch(
      `https://s.search.naver.com/p/c/image/search.naver?where=image&mode=column&start=1&display=${Math.min(30, limit + 6)}&query=${encodeURIComponent(fullQuery)}`,
      {
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_UA,
          'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8',
          Referer: 'https://search.naver.com/',
        },
      }
    )
    if (!res.ok) throw new Error(`Naver 이미지 오류 (${res.status})`)

    const text = await res.text()
    const jsonStart = text.indexOf('{')
    const jsonEnd = text.lastIndexOf('}')
    if (jsonStart < 0 || jsonEnd <= jsonStart) return []

    const parsed = JSON.parse(text.slice(jsonStart, jsonEnd + 1))
    const items = Array.isArray(parsed?.items) ? parsed.items : []
    const seen = new Set()
    const images = []

    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      const orig = item?.originalUrl || item?.thumb
      const thumb = item?.thumb || orig
      if (!orig || !isSafePublicHttpUrl(orig) || seen.has(orig)) continue
      seen.add(orig)

      const width = Number(item?.orgWidth || item?.width || 0)
      const height = Number(item?.orgHeight || item?.height || 0)
      if ((width > 0 && width < 220) || (height > 0 && height < 220)) continue

      const proxyParams = new URLSearchParams({ url: orig })
      if (thumb && isSafePublicHttpUrl(thumb) && thumb !== orig) proxyParams.set('fallback', thumb)
      if (item?.link && isSafePublicHttpUrl(item.link)) proxyParams.set('ref', item.link)

      const thumbParams = new URLSearchParams({
        url: thumb && isSafePublicHttpUrl(thumb) ? thumb : orig,
        fallback: orig,
      })

      images.push({
        id: `naver-${i}-${crypto.createHash('md5').update(orig).digest('hex').slice(0, 8)}`,
        title: String(item?.title || fullQuery).replace(/<[^>]+>/g, '').trim(),
        source: 'Naver 이미지',
        imageUrl: `/api/image-proxy?${proxyParams.toString()}`,
        thumbnailUrl: `/api/image-proxy?${thumbParams.toString()}`,
        originalUrl: orig,
        width,
        height,
        isPortrait: height >= width * 0.92,
      })
      if (images.length >= limit) break
    }

    images.sort((a, b) => Number(b.isPortrait) - Number(a.isPortrait))
    return images
  } finally {
    clearTimeout(timeout)
  }
}

async function queryBingImages(fullQuery, limit = 24) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4500)

  try {
    const res = await fetch(
      `https://www.bing.com/images/async?q=${encodeURIComponent(fullQuery)}&first=0&count=${Math.min(35, limit + 8)}&mmasync=1`,
      {
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_UA,
          'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8',
        },
      }
    )
    if (!res.ok) throw new Error(`Bing 이미지 오류 (${res.status})`)

    const html = await res.text()
    const matches = [...html.matchAll(/m="([^"]+)"/g)]
    const seen = new Set()
    const images = []

    for (let i = 0; i < matches.length; i++) {
      let meta
      try {
        const decoded = matches[i][1]
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, '&')
          .replace(/&#39;/g, "'")
        meta = JSON.parse(decoded)
      } catch {
        continue
      }
      const murl = meta?.murl
      const turl = meta?.turl || murl
      if (!murl || !isSafePublicHttpUrl(murl) || seen.has(murl)) continue
      seen.add(murl)

      const proxyParams = new URLSearchParams({ url: murl })
      if (turl && isSafePublicHttpUrl(turl) && turl !== murl) proxyParams.set('fallback', turl)
      const thumbParams = new URLSearchParams({ url: isSafePublicHttpUrl(turl) ? turl : murl, fallback: murl })

      images.push({
        id: `bing-${i}-${crypto.createHash('md5').update(murl).digest('hex').slice(0, 8)}`,
        title: String(meta?.t || fullQuery).trim(),
        source: 'Bing 이미지',
        imageUrl: `/api/image-proxy?${proxyParams.toString()}`,
        thumbnailUrl: `/api/image-proxy?${thumbParams.toString()}`,
        originalUrl: murl,
        width: 0,
        height: 0,
        isPortrait: true,
      })
      if (images.length >= limit) break
    }
    return images
  } finally {
    clearTimeout(timeout)
  }
}

async function searchEngineSheetImages(fullQuery, limit = 24) {
  const cacheKey = `${fullQuery}::${limit}`
  const cached = SEARCH_CACHE.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload
  }

  // Run Daum, Naver, and Bing in parallel so total wait stays fast (<4.5s) and resilient across regions
  const settled = await Promise.allSettled([
    queryDaumImages(fullQuery, limit),
    queryNaverImages(fullQuery, limit),
    queryBingImages(fullQuery, limit),
  ])

  const merged = []
  const seenUrls = new Set()
  for (const res of settled) {
    if (res.status !== 'fulfilled' || !Array.isArray(res.value)) continue
    for (const img of res.value) {
      if (!img.originalUrl || seenUrls.has(img.originalUrl)) continue
      seenUrls.add(img.originalUrl)
      merged.push(img)
      if (merged.length >= limit) break
    }
    if (merged.length >= limit) break
  }

  if (merged.length > 0) {
    merged.sort((a, b) => Number(b.isPortrait) - Number(a.isPortrait))
    const payload = { images: merged, engine: '실시간 악보 이미지 검색엔진', connected: true }
    SEARCH_CACHE.set(cacheKey, { expiresAt: Date.now() + 5 * 60 * 1000, payload })
    return payload
  }

  try {
    const ddgImages = await queryDuckDuckGoImages(fullQuery, limit)
    const payload = { images: ddgImages, engine: '실시간 웹 이미지 검색엔진', connected: true }
    if (ddgImages.length > 0) {
      SEARCH_CACHE.set(cacheKey, { expiresAt: Date.now() + 5 * 60 * 1000, payload })
    }
    return payload
  } catch (err) {
    return {
      images: [],
      engine: '실시간 이미지 검색엔진',
      connected: false,
      error: err.message || '이미지 검색 결과를 불러오지 못했습니다.',
    }
  }
}

async function fetchImageBuffer(url, referer = '', timeoutMs = 4500) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const headers = {
      'User-Agent': BROWSER_UA,
      Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
    }
    if (referer && isSafePublicHttpUrl(referer)) {
      headers.Referer = referer
    }
    const res = await fetch(url, { signal: controller.signal, headers, redirect: 'follow' })
    if (!res.ok) return { ok: false, status: res.status }
    const contentType = (res.headers.get('content-type') || '').toLowerCase()
    const buffer = Buffer.from(await res.arrayBuffer())
    if (!isValidImageBuffer(buffer)) return { ok: false, status: 422 }
    const resolvedType = contentType.startsWith('image/') ? contentType.split(';')[0] : 'image/jpeg'
    return { ok: true, buffer, contentType: resolvedType }
  } catch {
    return { ok: false, status: 0 }
  } finally {
    clearTimeout(timeout)
  }
}

function sendJson(res, status, data) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}

export async function handleApiRequest(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Share-Pin')
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return true
  }

  const parsed = new URL(req.url, 'http://localhost')

  try {
    // Auth endpoints
    if (req.method === 'POST' && parsed.pathname === '/api/auth/demo') {
      const db = readDb()
      const body = await readJsonBody(req).catch(() => ({}))
      const targetUserId = body.role === 'member' ? 'usr-demo-keys' : 'usr-demo-leader'
      const user = db.users[targetUserId]
      const token = crypto.randomBytes(24).toString('hex')
      db.sessions[token] = { userId: user.id, createdAt: new Date().toISOString() }
      writeDb(db)
      sendJson(res, 200, { token, user: sanitizeUser(user), teams: getUserTeams(db, user.id) })
      return true
    }

    if (req.method === 'POST' && parsed.pathname === '/api/auth/register') {
      const db = readDb()
      const { name, email, password } = await readJsonBody(req)
      const cleanEmail = String(email || '').trim().toLowerCase()
      const cleanName = String(name || '').trim()
      if (!cleanEmail || !cleanName || !password || String(password).length < 4) {
        sendJson(res, 400, { error: '이름, 이메일, 비밀번호(4자 이상)를 모두 입력해 주세요.' })
        return true
      }
      if (Object.values(db.users).some((u) => u.email === cleanEmail)) {
        sendJson(res, 409, { error: '이미 가입된 이메일입니다. 로그인해 주세요.' })
        return true
      }
      const userId = `usr-${crypto.randomBytes(5).toString('hex')}`
      const user = {
        id: userId,
        name: cleanName,
        email: cleanEmail,
        passwordHash: hashSecret(password),
        createdAt: new Date().toISOString(),
      }
      db.users[userId] = user
      const token = crypto.randomBytes(24).toString('hex')
      db.sessions[token] = { userId, createdAt: new Date().toISOString() }
      writeDb(db)
      sendJson(res, 200, { token, user: sanitizeUser(user), teams: [] })
      return true
    }

    if (req.method === 'POST' && parsed.pathname === '/api/auth/login') {
      const db = readDb()
      const { email, password } = await readJsonBody(req)
      const cleanEmail = String(email || '').trim().toLowerCase()
      const user = Object.values(db.users).find((u) => u.email === cleanEmail)
      if (!user || !verifySecret(password, user.passwordHash)) {
        sendJson(res, 401, { error: '이메일 또는 비밀번호가 올바르지 않습니다.' })
        return true
      }
      const token = crypto.randomBytes(24).toString('hex')
      db.sessions[token] = { userId: user.id, createdAt: new Date().toISOString() }
      writeDb(db)
      sendJson(res, 200, { token, user: sanitizeUser(user), teams: getUserTeams(db, user.id) })
      return true
    }

    if (req.method === 'GET' && parsed.pathname === '/api/auth/me') {
      const db = readDb()
      const user = getSessionUser(req, db)
      if (!user) {
        sendJson(res, 200, { user: null, teams: [] })
        return true
      }
      sendJson(res, 200, { user: sanitizeUser(user), teams: getUserTeams(db, user.id) })
      return true
    }

    if (req.method === 'POST' && parsed.pathname === '/api/auth/logout') {
      const db = readDb()
      const auth = req.headers.authorization || ''
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
      if (token && db.sessions[token]) {
        delete db.sessions[token]
        writeDb(db)
      }
      sendJson(res, 200, { ok: true })
      return true
    }

    // Teams endpoints
    if (req.method === 'POST' && parsed.pathname === '/api/teams') {
      const db = readDb()
      const user = getSessionUser(req, db)
      if (!user) {
        sendJson(res, 401, { error: '팀을 만들려면 먼저 로그인해 주세요.' })
        return true
      }
      const { name, church } = await readJsonBody(req)
      if (!String(name || '').trim()) {
        sendJson(res, 400, { error: '찬양팀 이름을 입력해 주세요.' })
        return true
      }
      const teamId = `team-${crypto.randomBytes(4).toString('hex')}`
      const inviteCode = `WOORIDLE-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
      const team = {
        id: teamId,
        name: String(name).trim(),
        church: String(church || '').trim(),
        ownerId: user.id,
        inviteCode,
        createdAt: new Date().toISOString(),
        members: [
          {
            userId: user.id,
            name: user.name,
            email: user.email,
            role: 'leader',
            instrument: '찬양인도',
            status: 'approved',
            joinedAt: new Date().toISOString(),
          },
        ],
      }
      db.teams[teamId] = team
      writeDb(db)
      sendJson(res, 200, { team, teams: getUserTeams(db, user.id) })
      return true
    }

    if (req.method === 'POST' && parsed.pathname === '/api/teams/join') {
      const db = readDb()
      const user = getSessionUser(req, db)
      if (!user) {
        sendJson(res, 401, { error: '팀에 가입 신청하려면 먼저 로그인해 주세요.' })
        return true
      }
      const { inviteCode, instrument } = await readJsonBody(req)
      const code = String(inviteCode || '').trim().toUpperCase()
      const team = Object.values(db.teams).find((t) => t.inviteCode.toUpperCase() === code)
      if (!team) {
        sendJson(res, 404, { error: '초대 코드에 해당하는 찬양팀을 찾을 수 없습니다.' })
        return true
      }
      const existing = team.members.find((m) => m.userId === user.id)
      if (!existing) {
        team.members.push({
          userId: user.id,
          name: user.name,
          email: user.email,
          role: 'member',
          instrument: String(instrument || '팀원').trim(),
          status: 'pending',
          joinedAt: new Date().toISOString(),
        })
        writeDb(db)
      }
      sendJson(res, 200, { team, status: existing?.status || 'pending', teams: getUserTeams(db, user.id) })
      return true
    }

    const memberMatch = parsed.pathname.match(/^\/api\/teams\/([^/]+)\/members\/([^/]+)$/)
    if (req.method === 'POST' && memberMatch) {
      const db = readDb()
      const user = getSessionUser(req, db)
      const [, teamId, targetUserId] = memberMatch
      const team = db.teams[teamId]
      if (!user || !team || team.ownerId !== user.id) {
        sendJson(res, 403, { error: '팀 인도자만 멤버를 관리할 수 있습니다.' })
        return true
      }
      const { action } = await readJsonBody(req)
      if (action === 'approve') {
        const member = team.members.find((m) => m.userId === targetUserId)
        if (member) member.status = 'approved'
      } else if (action === 'remove' && targetUserId !== team.ownerId) {
        team.members = team.members.filter((m) => m.userId !== targetUserId)
      }
      writeDb(db)
      sendJson(res, 200, { team, teams: getUserTeams(db, user.id) })
      return true
    }

    // Hybrid Shares endpoints
    if (req.method === 'POST' && parsed.pathname === '/api/shares') {
      const db = readDb()
      const user = getSessionUser(req, db)
      const payload = await readJsonBody(req)
      const accessMode = ['pin', 'team', 'hybrid', 'public'].includes(payload.accessMode)
        ? payload.accessMode
        : 'pin'
      const pinPlain = String(payload.pin || '').trim()
      const teamId = payload.teamId || null
      const expiresInDays = Number(payload.expiresInDays || 0)
      const expiresAt =
        expiresInDays > 0 ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString() : null

      if ((accessMode === 'pin' || accessMode === 'hybrid') && pinPlain.length < 4) {
        sendJson(res, 400, { error: '공유 비밀번호(PIN)는 4자리 이상으로 설정해 주세요.' })
        return true
      }
      if ((accessMode === 'team' || accessMode === 'hybrid') && (!teamId || !db.teams[teamId])) {
        sendJson(res, 400, { error: '팀 전용 공유를 위해 먼저 찬양팀을 선택해 주세요.' })
        return true
      }

      const id = crypto.randomBytes(4).toString('hex')
      const team = teamId ? db.teams[teamId] : null
      db.shares[id] = {
        id,
        createdAt: new Date().toISOString(),
        ownerId: user?.id || null,
        accessMode,
        pinHash: pinPlain ? hashSecret(pinPlain) : null,
        teamId,
        teamName: team?.name || '',
        expiresAt,
        conti: payload.conti,
      }
      writeDb(db)
      sendJson(res, 200, {
        id,
        accessMode,
        teamName: team?.name || '',
        expiresAt,
        createdAt: db.shares[id].createdAt,
      })
      return true
    }

    if (req.method === 'GET' && parsed.pathname.startsWith('/api/shares/')) {
      const db = readDb()
      const id = parsed.pathname.slice('/api/shares/'.length).replace(/[^a-zA-Z0-9_-]/g, '')
      const record = db.shares[id]
      if (!record) {
        sendJson(res, 404, { error: '공유된 콘티를 찾을 수 없거나 삭제되었습니다.' })
        return true
      }

      const expired = Boolean(record.expiresAt && new Date(record.expiresAt).getTime() < Date.now())
      const meta = {
        id: record.id,
        title: record.conti?.title || '찬양 콘티',
        date: record.conti?.date || '',
        leader: record.conti?.leader || '',
        songCount: record.conti?.songs?.length || 0,
        accessMode: record.accessMode || 'public',
        teamId: record.teamId || null,
        teamName: record.teamName || '',
        expiresAt: record.expiresAt || null,
        expired,
      }

      if (expired) {
        sendJson(res, 200, { authorized: false, locked: true, reason: 'expired', meta })
        return true
      }

      const accessMode = record.accessMode || 'public'
      const user = getSessionUser(req, db)
      const suppliedPin = String(req.headers['x-share-pin'] || parsed.searchParams.get('pin') || '').trim()

      let authorized = false
      let unlockedBy = ''

      if (accessMode === 'public') {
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
        if (!authorized && (accessMode === 'pin' || accessMode === 'hybrid') && record.pinHash) {
          if (suppliedPin && verifySecret(suppliedPin, record.pinHash)) {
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
        sendJson(res, 200, {
          authorized: false,
          locked: true,
          wrongPin: Boolean(suppliedPin),
          pendingTeam: Boolean(pendingTeam),
          meta,
        })
        return true
      }

      sendJson(res, 200, { authorized: true, locked: false, unlockedBy, meta, conti: record.conti })
      return true
    }

    // Live Image Search
    if (req.method === 'GET' && parsed.pathname === '/api/search-sheets') {
      const q = (parsed.searchParams.get('q') || '').trim()
      const key = (parsed.searchParams.get('key') || '').trim()
      const style = (parsed.searchParams.get('style') || '악보').trim()

      if (!q) {
        sendJson(res, 200, { query: '', connected: true, engine: '실시간 한국어 이미지 검색엔진', images: [] })
        return true
      }

      const hasSheetWord = /악보|코드|sheet|chords/i.test(q)
      const fullQuery = [q, key ? `${key}키` : '', hasSheetWord ? '' : style].filter(Boolean).join(' ')
      const result = await searchEngineSheetImages(fullQuery, 24)
      sendJson(res, 200, { query: fullQuery, ...result })
      return true
    }

    // Image Proxy
    if (req.method === 'GET' && parsed.pathname === '/api/image-proxy') {
      const target = parsed.searchParams.get('url') || ''
      const fallback = parsed.searchParams.get('fallback') || ''
      const ref = parsed.searchParams.get('ref') || ''

      if (!isSafePublicHttpUrl(target)) {
        sendJson(res, 400, { error: '유효하지 않은 이미지 주소입니다.' })
        return true
      }

      const cacheKey = `${target}|${fallback}`
      const hit = IMAGE_CACHE.get(cacheKey)
      if (hit) {
        res.setHeader('Content-Type', hit.contentType)
        res.setHeader('Cache-Control', 'public, max-age=86400')
        res.statusCode = 200
        res.end(hit.buffer)
        return true
      }

      let result = await fetchImageBuffer(target, ref, 4500)
      if (!result.ok && ref && (result.status === 401 || result.status === 403)) {
        result = await fetchImageBuffer(target, '', 3000)
      }
      if (!result.ok && fallback && isSafePublicHttpUrl(fallback)) {
        result = await fetchImageBuffer(fallback, '', 4500)
      }

      if (!result.ok) {
        sendJson(res, 502, { error: '이미지를 불러올 수 없습니다.' })
        return true
      }

      setImageCache(cacheKey, { buffer: result.buffer, contentType: result.contentType })
      res.setHeader('Content-Type', result.contentType)
      res.setHeader('Cache-Control', 'public, max-age=86400')
      res.statusCode = 200
      res.end(result.buffer)
      return true
    }

    // AI Digital Sheet Music Conversion (Image -> Transposable 5-line Vector Sheet)
    if (req.method === 'POST' && parsed.pathname === '/api/convert-sheet') {
      const apiKey = (process.env.GEMINI_API_KEY || '').trim()
      if (!apiKey) {
        sendJson(res, 503, {
          needsApiKey: true,
          error: 'Vercel 환경 변수에 GEMINI_API_KEY를 추가하면 AI 디지털 악보 변환이 바로 작동합니다.',
        })
        return true
      }

      const body = await readJsonBody(req, 15 * 1024 * 1024)
      const imgPayload = await resolveImagePayloadForAi(body)
      if (!imgPayload) {
        sendJson(res, 400, { error: '변환할 악보 이미지를 불러오지 못했습니다.' })
        return true
      }

      const song = await convertSheetWithGemini(apiKey, imgPayload, {
        titleHint: String(body.titleHint || '').trim(),
        keyHint: String(body.keyHint || '').trim(),
      })

      sendJson(res, 200, { song })
      return true
    }

    return false
  } catch (err) {
    sendJson(res, 500, { error: err.message || '서버 오류가 발생했습니다.' })
    return true
  }
}

const VALID_CANONICAL_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const KEY_ENHARMONIC_MAP = {
  'C#': 'Db',
  'D#': 'Eb',
  Gb: 'F#',
  'G#': 'Ab',
  'A#': 'Bb',
}

function normalizeMusicalKey(rawKey, fallback = 'G') {
  const cleaned = String(rawKey || '')
    .trim()
    .replace(/\s*major$/i, '')
    .replace(/\s*key$/i, '')
    .replace(/m$/i, '')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
  const mapped = KEY_ENHARMONIC_MAP[cleaned] || cleaned
  if (VALID_CANONICAL_KEYS.includes(mapped)) return mapped
  return VALID_CANONICAL_KEYS.includes(fallback) ? fallback : 'G'
}

function unwrapProxyUrl(rawUrl) {
  const s = String(rawUrl || '').trim()
  if (!s) return { url: '', fallback: '', ref: '' }
  try {
    const parsed = new URL(s, 'http://localhost')
    if (parsed.pathname.endsWith('/api/image-proxy')) {
      return {
        url: parsed.searchParams.get('url') || '',
        fallback: parsed.searchParams.get('fallback') || '',
        ref: parsed.searchParams.get('ref') || '',
      }
    }
  } catch {
    // ignore
  }
  return { url: s, fallback: '', ref: '' }
}

async function resolveImagePayloadForAi({ imageDataUrl = '', imageUrl = '', fallbackImageUrl = '' }) {
  const directData = String(imageDataUrl || (String(imageUrl).startsWith('data:') ? imageUrl : '')).trim()
  const dataMatch = directData.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/)
  if (dataMatch) {
    return { mimeType: dataMatch[1], base64: dataMatch[2] }
  }

  const candidates = []
  const unwrappedPrimary = unwrapProxyUrl(imageUrl)
  if (unwrappedPrimary.url) candidates.push(unwrappedPrimary)
  if (unwrappedPrimary.fallback) candidates.push({ url: unwrappedPrimary.fallback, ref: '' })

  const unwrappedFallback = unwrapProxyUrl(fallbackImageUrl)
  if (unwrappedFallback.url) candidates.push(unwrappedFallback)

  for (const c of candidates) {
    if (!isSafePublicHttpUrl(c.url)) continue
    const fetched = await fetchImageBuffer(c.url, c.ref || '', 5500)
    if (fetched.ok && fetched.buffer) {
      return {
        mimeType: fetched.contentType || 'image/jpeg',
        base64: fetched.buffer.toString('base64'),
      }
    }
  }
  return null
}

const DISCOVERED_MODELS_CACHE = { models: null, expiresAt: 0 }

async function discoverGeminiVisionModels(apiKey) {
  if (DISCOVERED_MODELS_CACHE.models && DISCOVERED_MODELS_CACHE.expiresAt > Date.now()) {
    return DISCOVERED_MODELS_CACHE.models
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5000)
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`,
      { signal: controller.signal }
    )
    if (!res.ok) return []
    const data = await res.json().catch(() => ({}))
    const list = Array.isArray(data?.models) ? data.models : []

    const candidates = list
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((name) => {
        if (!name.startsWith('gemini-')) return false
        if (/embedding|aqa|imagen|veo|tts|audio|robotics|computer-use|deep-research|nano|gemma|1\.0|1\.5|2\.0/i.test(name)) {
          return false
        }
        return /flash|pro/i.test(name)
      })

    const scoreModel = (name) => {
      let score = 0
      const verMatch = name.match(/^gemini-(\d+(?:\.\d+)?)/)
      if (verMatch) score += parseFloat(verMatch[1]) * 100
      if (name.includes('flash') && !name.includes('lite')) score += 40
      else if (name.includes('pro')) score += 25
      else if (name.includes('lite')) score += 10
      if (name.endsWith('-latest')) score += 15
      if (/preview|exp/i.test(name)) score -= 8
      return score
    }

    candidates.sort((a, b) => scoreModel(b) - scoreModel(a))
    const top = candidates.slice(0, 4)
    if (top.length > 0) {
      DISCOVERED_MODELS_CACHE.models = top
      DISCOVERED_MODELS_CACHE.expiresAt = Date.now() + 30 * 60 * 1000
    }
    return top
  } catch {
    return []
  } finally {
    clearTimeout(timeout)
  }
}

async function convertSheetWithGemini(apiKey, { mimeType, base64 }, { titleHint = '', keyHint = '' } = {}) {
  const prompt = `당신은 한국 교회 찬양팀 악보 전문 사보가입니다.
첨부된 찬양 악보 이미지를 정확하게 읽어서 디지털 5선지 코드 악보 JSON으로 변환해 주세요.

규칙:
1. 악보에 적힌 제목(title), 부제/찬송가 번호(subtitle), 아티스트/작곡가(artist), 원곡 키(originalKey: C, Db, D, Eb, E, F, F#, G, Ab, A, Bb, B 중 하나), 템포(bpm 정수), 박자(timeSignature: 예 "4/4", "3/4", "6/8")를 정확히 읽으세요.
2. 악보의 각 단(시스템)을 sections 배열로 변환하세요 (최대 8단).
   - 각 section은 label (예: "Verse 1", "Verse 1 (cont.)", "Chorus", "Bridge")과 measures 배열(보통 1단당 4마디)을 가집니다.
   - 각 measure는:
     - chord: 해당 마디의 코드 기호 (한 마디에 코드가 2개면 "Em7 → A7" 형태로 표기, 분수 코드 예: "D/F#", "G/B" 정확히 보존)
     - notes: 해당 마디 멜로디 윤곽을 나타내는 3~6개의 정수 배열 (0=C4/D4 낮은음, 2=E4 첫째줄, 4=G4 둘째줄, 6=B4 셋째줄, 8=D5 넷째줄, 9=E5 높은음)
     - lyrics: 해당 마디 아래의 한국어 가사 (읽기 좋게 그대로 전사)
3. arrangement에는 곡의 구성을 한 줄로 요약하세요 (예: "Verse 1 → Chorus → Bridge → Chorus").
4. 힌트 정보 — 제목 힌트: "${titleHint || '없음'}", 키 힌트: "${keyHint || '없음'}". 악보 이미지에 적힌 내용이 우선입니다.
5. 반드시 유효한 JSON 객체만 출력하세요.

출력 JSON 스키마:
{
  "title": "곡 제목",
  "subtitle": "부제 또는 영문 제목",
  "artist": "작곡가/찬양팀",
  "originalKey": "G",
  "bpm": 76,
  "timeSignature": "4/4",
  "arrangement": "Verse 1 → Chorus",
  "sections": [
    {
      "label": "Verse 1",
      "measures": [
        { "chord": "G", "notes": [2, 4, 5, 4], "lyrics": "가사 내용" }
      ]
    }
  ]
}`

  const primaryModels = ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-flash-latest']
  let models = [...primaryModels]
  let discoveredTried = false
  let lastError = 'AI 악보 분석에 실패했습니다.'

  const callGeminiOnce = async (model, includeThinkingOff) => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 18000)
    try {
      const generationConfig = {
        temperature: 0.1,
        maxOutputTokens: 2200,
        responseMimeType: 'application/json',
      }
      if (includeThinkingOff) {
        generationConfig.thinkingConfig = { thinkingBudget: 0 }
      }
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType, data: base64 } },
              ],
            },
          ],
          generationConfig,
        }),
      })
      const data = await res.json().catch(() => ({}))
      return { res, data }
    } finally {
      clearTimeout(timeout)
    }
  }

  for (let i = 0; i < models.length; i++) {
    const model = models[i]
    try {
      let { res, data } = await callGeminiOnce(model, true)
      if (!res.ok && res.status === 400 && /thinking/i.test(String(data?.error?.message || ''))) {
        ;({ res, data } = await callGeminiOnce(model, false))
      }

      if (!res.ok) {
        lastError = data?.error?.message || `Gemini API 오류 (${res.status})`
        if (!discoveredTried && (res.status === 404 || /no longer available|not found/i.test(lastError))) {
          discoveredTried = true
          const live = await discoverGeminiVisionModels(apiKey)
          for (const m of live) {
            if (!models.includes(m)) models.push(m)
          }
        }
        continue
      }

      const rawText = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
      const jsonStart = rawText.indexOf('{')
      const jsonEnd = rawText.lastIndexOf('}')
      if (jsonStart < 0 || jsonEnd <= jsonStart) {
        lastError = 'AI 응답에서 악보 데이터를 파싱하지 못했습니다.'
        continue
      }

      const parsed = JSON.parse(rawText.slice(jsonStart, jsonEnd + 1))
      const originalKey = normalizeMusicalKey(parsed.originalKey, normalizeMusicalKey(keyHint, 'G'))
      const rawSections = Array.isArray(parsed.sections) ? parsed.sections : []
      const sections = rawSections
        .slice(0, 8)
        .map((sec, sIdx) => {
          const rawMeasures = Array.isArray(sec?.measures) ? sec.measures : []
          const measures = rawMeasures.slice(0, 6).map((m) => {
            const rawNotes = Array.isArray(m?.notes) ? m.notes : [2, 4, 5, 4]
            const notes = rawNotes
              .slice(0, 8)
              .map((n) => Math.max(-1, Math.min(9, Math.round(Number(n) || 4))))
            return {
              chord: String(m?.chord || originalKey).trim(),
              notes: notes.length > 0 ? notes : [2, 4, 5, 4],
              lyrics: String(m?.lyrics || '').trim(),
            }
          })
          return {
            label: String(sec?.label || `Section ${sIdx + 1}`).trim(),
            measures: measures.length > 0 ? measures : [{ chord: originalKey, notes: [2, 4, 5, 4], lyrics: '' }],
          }
        })
        .filter((s) => s.measures.length > 0)

      if (sections.length === 0) {
        lastError = '악보 이미지에서 마디와 코드를 충분히 인식하지 못했습니다. 더 선명한 악보 이미지로 시도해 주세요.'
        continue
      }

      return {
        title: String(parsed.title || titleHint || '디지털 변환 악보').trim(),
        subtitle: String(parsed.subtitle || 'AI 디지털 변환 악보').trim(),
        artist: String(parsed.artist || '찬양팀 악보').trim(),
        originalKey,
        key: originalKey,
        bpm: Math.max(40, Math.min(200, Math.round(Number(parsed.bpm) || 76))),
        timeSignature: String(parsed.timeSignature || '4/4').trim(),
        arrangement: String(parsed.arrangement || 'Verse → Chorus').trim(),
        sheetType: 'vector',
        sections,
      }
    } catch (err) {
      lastError = err?.name === 'AbortError' ? '악보 분석 시간이 초과되었습니다. 다시 시도해 주세요.' : err.message || lastError
    }
  }

  throw new Error(lastError)
}

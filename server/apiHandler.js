import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import { isValidLiveWorshipSong } from '../src/utils/worshipVideoFilter.js'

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

    if (req.method === 'POST' && parsed.pathname === '/api/auth/find-id') {
      const db = readDb()
      const { name } = await readJsonBody(req)
      const cleanName = String(name || '').trim().toLowerCase()
      if (cleanName.length < 2) {
        sendJson(res, 400, { error: '가입 시 등록한 이름을 2자 이상 입력해 주세요.' })
        return true
      }
      const maskEmail = (raw) => {
        const str = String(raw || '')
        const at = str.indexOf('@')
        if (at <= 0) return '***'
        const local = str.slice(0, at)
        const domain = str.slice(at + 1)
        const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2)
        const stars = '*'.repeat(Math.max(3, local.length - visible.length))
        return `${visible}${stars}@${domain}`
      }
      const accounts = Object.values(db.users)
        .filter((u) => String(u.name || '').trim().toLowerCase() === cleanName)
        .slice(0, 5)
        .map((u) => ({
          maskedEmail: maskEmail(u.email),
          createdAt: u.createdAt || null,
        }))
      sendJson(res, 200, { accounts })
      return true
    }

    if (req.method === 'POST' && parsed.pathname === '/api/auth/reset-password') {
      const db = readDb()
      const { name, email, newPassword } = await readJsonBody(req)
      const cleanName = String(name || '').trim().toLowerCase()
      const cleanEmail = String(email || '').trim().toLowerCase()
      if (!cleanName || !cleanEmail || String(newPassword || '').length < 6) {
        sendJson(res, 400, { error: '이름, 이메일, 새 비밀번호(6자 이상)를 정확히 입력해 주세요.' })
        return true
      }
      const user = Object.values(db.users).find(
        (u) =>
          String(u.email || '').trim().toLowerCase() === cleanEmail &&
          String(u.name || '').trim().toLowerCase() === cleanName
      )
      if (!user) {
        sendJson(res, 404, { error: '입력하신 이름과 이메일이 일치하는 계정을 찾을 수 없습니다.' })
        return true
      }
      user.passwordHash = hashSecret(String(newPassword))
      // Invalidate existing sessions for security
      for (const [tok, sess] of Object.entries(db.sessions || {})) {
        if (sess?.userId === user.id) delete db.sessions[tok]
      }
      writeDb(db)
      sendJson(res, 200, { ok: true, mode: 'direct-reset', email: cleanEmail })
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
      const apiKey = resolveGeminiApiKey()
      if (!apiKey) {
        sendJson(res, 503, {
          needsApiKey: true,
          error:
            'Vercel 환경 변수(Production)에 GEMINI_API_KEY가 인식되지 않았습니다. Settings → Environment Variables에서 GEMINI_API_KEY(Production 체크)를 확인한 뒤 Redeploy 해주세요.',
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

    // Fast Lyrics-Only OCR from Sheet Music Image (for Lyrics Text & Auto PPT)
    if (req.method === 'POST' && parsed.pathname === '/api/extract-lyrics') {
      const apiKey = resolveGeminiApiKey()
      if (!apiKey) {
        sendJson(res, 503, {
          needsApiKey: true,
          error:
            '이미지 악보 자동 가사 추출에는 Vercel 환경 변수 GEMINI_API_KEY가 필요합니다. 아래 입력창에 가사를 직접 붙여넣어도 바로 텍스트/PPT를 만들 수 있습니다.',
        })
        return true
      }

      const body = await readJsonBody(req, 15 * 1024 * 1024)
      const imgPayload = await resolveImagePayloadForAi(body)
      if (!imgPayload) {
        sendJson(res, 400, { error: '가사를 추출할 악보 이미지를 불러오지 못했습니다.' })
        return true
      }

      const result = await extractLyricsWithGemini(apiKey, imgPayload, {
        titleHint: String(body.titleHint || '').trim(),
      })

      sendJson(res, 200, result)
      return true
    }

    // Auto-search public lyrics (LRCLIB -> lyrics.ovh fallback) before image OCR
    if ((req.method === 'POST' || req.method === 'GET') && parsed.pathname === '/api/find-lyrics') {
      let title = ''
      let artist = ''
      if (req.method === 'POST') {
        const body = await readJsonBody(req, 64 * 1024).catch(() => ({}))
        title = String(body.title || body.titleHint || '').trim()
        artist = String(body.artist || '').trim()
      } else {
        title = String(parsed.searchParams.get('title') || '').trim()
        artist = String(parsed.searchParams.get('artist') || '').trim()
      }

      if (!title) {
        sendJson(res, 400, { found: false, error: '검색할 곡 제목이 필요합니다.' })
        return true
      }

      const found = await autoSearchPublicLyrics(title, artist)
      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400')
      sendJson(res, 200, found)
      return true
    }

    // In-app YouTube Search Picker (no API key needed; parses ytInitialData)
    if (req.method === 'GET' && parsed.pathname === '/api/youtube-search') {
      const q = String(parsed.searchParams.get('q') || '').trim()
      if (!q) {
        sendJson(res, 400, { items: [], error: '검색어를 입력해 주세요.' })
        return true
      }
      const result = await searchYoutubeVideos(q, 12)
      res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=1800')
      sendJson(res, 200, result)
      return true
    }

    // Live Auto-Updating New Worship Songs Feed from Top Korean Worship Teams' Official YouTube RSS
    if (req.method === 'GET' && parsed.pathname === '/api/worship-updates') {
      const forceRefresh = parsed.searchParams.get('refresh') === '1'
      const teamFilter = String(parsed.searchParams.get('team') || '').trim()
      const payload = await fetchLiveWorshipUpdates({ forceRefresh, teamFilter })
      res.setHeader('Cache-Control', forceRefresh ? 'no-store' : 'public, s-maxage=900, stale-while-revalidate=3600')
      sendJson(res, 200, payload)
      return true
    }

    // Recommend worship conti or closing songs from Bible passage or sermon text
    if (req.method === 'POST' && parsed.pathname === '/api/sermon-recommend') {
      const body = await readJsonBody(req)
      const text = String(body?.text || '').trim().slice(0, 12000)
      const mode = body?.mode === 'closing' ? 'closing' : 'conti'
      const rawCount = Number(body?.count || 9)
      const count = [6, 9, 12].includes(rawCount) ? rawCount : 9
      if (text.length < 2) {
        sendJson(res, 400, { error: '성경구절, 본문 또는 설교 내용을 입력해 주세요.' })
        return true
      }
      const result = await recommendWorshipSongsFromText({ text, mode, count })
      sendJson(res, 200, result)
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
        if (/embedding|aqa|imagen|veo|tts|audio|robotics|computer-use|deep-research|nano|gemma|1\.0|1\.5/i.test(name)) {
          return false
        }
        return /flash|pro/i.test(name)
      })

    const scoreModel = (name) => {
      let score = 0
      const verMatch = name.match(/^gemini-(\d+(?:\.\d+)?)/)
      if (verMatch) score += parseFloat(verMatch[1]) * 100
      if (name.includes('flash') && !name.includes('flash-lite')) score += 55
      else if (name.includes('flash-lite')) score += 45
      else if (name.includes('pro')) score += 20
      if (name.endsWith('-latest')) score += 10
      if (/preview|exp/i.test(name)) score -= 8
      return score
    }

    candidates.sort((a, b) => scoreModel(b) - scoreModel(a))
    const top = candidates.slice(0, 3)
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

const CHORD_TOKEN_RE = /^[A-G][#b♯♭]?(?:maj|min|dim|aug|sus|add|m|M)?[0-9]*(?:[#b♯♭]?[0-9]+)*(?:\/[A-G][#b♯♭]?)?$/

function normalizeSectionLabel(raw) {
  const s = String(raw || '').trim()
  if (!s) return ''
  const lower = s.toLowerCase()
  if (/^(intro|전주)/.test(lower)) return 'Intro'
  if (/^(outro|후주|ending|엔딩)/.test(lower)) return 'Outro'
  if (/^(interlude|inter|간주)/.test(lower)) return 'Interlude'
  if (/^(pre[\s-]*chorus|pre|프리)/.test(lower)) return 'Pre-Chorus'
  if (/^(chorus|후렴|코러스|c\b)/.test(lower)) return 'Chorus'
  if (/^(bridge|브릿지|브리지|b\b)/.test(lower)) return 'Bridge'
  if (/^(tag|태그|반복)/.test(lower)) return 'Tag'
  const vMatch = s.match(/(?:verse|v|절)\s*([1-4])|([1-4])\s*절/i)
  if (vMatch) return `Verse ${vMatch[1] || vMatch[2]}`
  if (/^(verse|절|a\b)/i.test(lower)) return 'Verse'
  return s.slice(0, 18)
}

function sectionLabelToShortForm(label) {
  const s = String(label || '').trim()
  if (s === 'Verse 1') return 'V1'
  if (s === 'Verse 2') return 'V2'
  if (s === 'Verse 3') return 'V3'
  if (s === 'Verse 4') return 'V4'
  if (s === 'Verse') return 'V1'
  if (s === 'Pre-Chorus') return 'Pre'
  if (s === 'Chorus') return 'C'
  if (s === 'Bridge') return 'B'
  if (s === 'Interlude') return 'Inter'
  return s
}

export function extractJsonFromGeminiResponse(data) {
  const parts = Array.isArray(data?.candidates?.[0]?.content?.parts)
    ? data.candidates[0].content.parts
    : []
  // CRITICAL: Exclude thinking parts (thought: true) so stray braces in reasoning never break JSON.parse
  const answerText = parts
    .filter((p) => !p?.thought && typeof p?.text === 'string')
    .map((p) => p.text)
    .join('')
    .trim()

  if (!answerText) return null

  // 1. Direct parse
  try {
    return JSON.parse(answerText)
  } catch {
    // continue
  }

  // 2. Markdown code fence ```json ... ```
  const fenceMatch = answerText.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenceMatch) {
    try {
      return JSON.parse(fenceMatch[1].trim())
    } catch {
      // continue
    }
  }

  // 3. Outermost { ... } slice
  const jsonStart = answerText.indexOf('{')
  const jsonEnd = answerText.lastIndexOf('}')
  if (jsonStart >= 0 && jsonEnd > jsonStart) {
    try {
      return JSON.parse(answerText.slice(jsonStart, jsonEnd + 1))
    } catch {
      return null
    }
  }
  return null
}

function normalizeVectorSections(rawSections) {
  if (!Array.isArray(rawSections)) return []
  const sections = []
  for (let sIdx = 0; sIdx < rawSections.length && sections.length < 10; sIdx++) {
    const sec = rawSections[sIdx]
    const rawMeasures = Array.isArray(sec?.measures) ? sec.measures : []
    const measures = []
    for (let mIdx = 0; mIdx < rawMeasures.length && measures.length < 6; mIdx++) {
      const m = rawMeasures[mIdx]
      if (!m || typeof m !== 'object') continue
      const chord = String(m.chord || '')
        .trim()
        .replace(/♯/g, '#')
        .replace(/♭/g, 'b')
        .replace(/\s*->\s*/g, ' → ')
      const lyrics = String(m.lyrics || '').trim()
      const rawNotes = Array.isArray(m.notes) ? m.notes : []
      const notes = rawNotes
        .map((n) => Math.round(Number(n)))
        .filter((n) => Number.isFinite(n))
        .map((n) => Math.max(-2, Math.min(10, n)))
        .slice(0, 8)
      if (!chord && !lyrics && notes.length === 0) continue
      measures.push({
        chord,
        notes: notes.length > 0 ? notes : [2, 4, 5, 4],
        lyrics,
      })
    }
    if (measures.length === 0) continue
    const rawLabel = String(sec?.label || '').trim()
    const isCont = /\(cont\.?\)|계속|이어서/i.test(rawLabel)
    const baseLabel = normalizeSectionLabel(rawLabel.replace(/\(cont\.?\)|계속|이어서/gi, '').trim())
    const label = baseLabel ? (isCont ? `${baseLabel} (cont.)` : baseLabel) : `Section ${sections.length + 1}`
    sections.push({ label, measures })
  }
  return sections
}

function buildChordChartFromSections(sections) {
  if (!Array.isArray(sections) || sections.length === 0) return ''
  const lines = []
  let prevBase = ''
  for (const sec of sections) {
    const base = String(sec.label || '').replace(/\s*\(cont\.?\)$/i, '').trim()
    if (base && base !== prevBase) {
      if (lines.length > 0) lines.push('')
      lines.push(base)
      prevBase = base
    }
    const row = (sec.measures || [])
      .map((m) => {
        const c = m.chord ? `[${m.chord}]` : ''
        const l = m.lyrics || ''
        return `${c}${l}`.trim()
      })
      .filter(Boolean)
      .join('  ')
    if (row) lines.push(row)
  }
  return lines.join('\n').trim()
}

export function normalizeConvertedSheet(parsed, { titleHint = '', keyHint = '' } = {}) {
  const originalKey = normalizeMusicalKey(parsed?.originalKey, normalizeMusicalKey(keyHint, 'G'))
  const sections = normalizeVectorSections(parsed?.sections)

  const rawBoxes = Array.isArray(parsed?.chordBoxes) ? parsed.chordBoxes : []
  const chordBoxes = []
  for (let i = 0; i < rawBoxes.length && chordBoxes.length < 180; i++) {
    const item = rawBoxes[i]
    const chord = String(item?.chord || '')
      .trim()
      .replace(/♯/g, '#')
      .replace(/♭/g, 'b')
    const box = Array.isArray(item?.box_2d) ? item.box_2d : null
    if (!chord || !box || box.length !== 4) continue
    if (!CHORD_TOKEN_RE.test(chord)) continue

    let [ymin, xmin, ymax, xmax] = box.map((v) => Number(v))
    if ([ymin, xmin, ymax, xmax].some((v) => !Number.isFinite(v))) continue
    ymin = Math.max(0, Math.min(995, ymin))
    xmin = Math.max(0, Math.min(995, xmin))
    ymax = Math.max(ymin + 6, Math.min(1000, ymax))
    xmax = Math.max(xmin + 8, Math.min(1000, xmax))
    // Filter out implausibly giant boxes (e.g., whole-page mistakes)
    if (ymax - ymin > 140 || xmax - xmin > 260) continue

    chordBoxes.push({
      id: `cb-${i}-${Math.round(ymin)}-${Math.round(xmin)}`,
      chord,
      ymin: Math.round(ymin),
      xmin: Math.round(xmin),
      ymax: Math.round(ymax),
      xmax: Math.round(xmax),
    })
  }

  const rawMarkers = Array.isArray(parsed?.sectionMarkers) ? parsed.sectionMarkers : []
  const sectionMarkers = []
  for (let i = 0; i < rawMarkers.length && sectionMarkers.length < 16; i++) {
    const item = rawMarkers[i]
    const label = normalizeSectionLabel(item?.label || item?.section)
    if (!label) continue
    const b = Array.isArray(item?.box_2d) && item.box_2d.length === 4 ? item.box_2d : null
    const rawY = b ? Number(b[0]) : Number(item?.y ?? item?.ymin)
    const rawX = b ? Number(b[1]) : Number(item?.x ?? item?.xmin ?? 40)
    if (!Number.isFinite(rawY)) continue
    const y = Math.max(20, Math.min(960, Math.round(rawY)))
    const x = Math.max(10, Math.min(860, Math.round(Number.isFinite(rawX) ? rawX : 40)))
    // Deduplicate overlapping markers with same label
    if (sectionMarkers.some((m) => m.label === label && Math.abs(m.y - y) < 35)) continue
    sectionMarkers.push({
      id: `sec-${i}-${y}-${x}`,
      label,
      y,
      x,
    })
  }
  sectionMarkers.sort((a, b) => a.y - b.y || a.x - b.x)

  const rawChordChart = String(parsed?.chordChartText || '')
    .replace(/\r\n/g, '\n')
    .trim()
  const chordChartText = rawChordChart || buildChordChartFromSections(sections)

  if (sections.length === 0 && chordBoxes.length === 0 && sectionMarkers.length === 0 && !chordChartText) {
    return null
  }

  const parsedArrangement = String(parsed?.arrangement || '').trim()
  const derivedFromMarkers = sectionMarkers.map((m) => sectionLabelToShortForm(m.label)).join(' → ')
  const derivedFromSections = sections
    .map((s) => String(s.label || '').replace(/\s*\(cont\.?\)$/i, '').trim())
    .filter((label, idx, arr) => label && (idx === 0 || arr[idx - 1] !== label))
    .map((label) => sectionLabelToShortForm(label))
    .join(' → ')
  const derivedArrangement = parsedArrangement || derivedFromMarkers || derivedFromSections

  const sheetType = sections.length > 0 ? 'vector' : chordChartText ? 'chordchart' : 'smart-image'

  return {
    title: String(parsed?.title || titleHint || '디지털 변환 악보').trim(),
    subtitle: String(parsed?.subtitle || '').trim(),
    artist: String(parsed?.artist || '찬양팀 악보').trim(),
    originalKey,
    key: originalKey,
    bpm: Math.max(40, Math.min(200, Math.round(Number(parsed?.bpm) || 76))),
    timeSignature: String(parsed?.timeSignature || '4/4').trim(),
    arrangement: derivedArrangement,
    sheetType,
    sections,
    chordBoxes,
    sectionMarkers,
    chordChartText,
    remaster: { mode: 'clean', autoCrop: false, strength: 8 },
  }
}

async function convertSheetWithGemini(apiKey, { mimeType, base64 }, { titleHint = '', keyHint = '' } = {}) {
  const prompt = `당신은 한국 교회 찬양팀 디지털 오선 악보 정밀 전사(OCR) 및 송폼·코드 분석 전문가입니다.
첨부된 악보 이미지를 깨끗한 **5선 디지털 악보**로 변환합니다.
**절대 창작하거나 다른 찬양의 가사/코드로 바꾸지 말고**, 이미지에 실제로 인쇄된 단(시스템)·마디·코드·음표 높낮이·한국어 가사를 **있는 그대로 1:1 전사**하여 JSON으로 출력하세요.

엄격한 규칙:
1. 기본 정보: 이미지에 적힌 제목(title), 부제(subtitle), 아티스트(artist), 원곡 키(originalKey: C, Db, D, Eb, E, F, F#, G, Ab, A, Bb, B 중 하나 — 조표와 첫/끝 코드 기준), 템포(bpm 정수), 박자(timeSignature), 송폼(arrangement: 예 "Intro → V1 → Pre → C → B → Outro").
2. sections 배열 (가장 중요! 디지털 5선 악보 렌더링용):
   - 이미지의 오선지 각 줄(단, 시스템)을 위에서 아래로 순서대로 1개 객체씩 최대 10줄까지 전사하세요.
   - label: 해당 줄의 구간 이름 ("Intro", "Verse 1", "Verse 1 (cont.)", "Pre-Chorus", "Chorus", "Chorus (cont.)", "Bridge", "Tag", "Outro" 등). 악보에 글자가 없어도 가사/도돌이표/멜로디 고조를 보고 구간을 정확히 붙이세요.
   - measures: 그 줄에 실제로 인쇄된 마디들을 왼쪽에서 오른쪽으로 빠짐없이 배열로 작성하세요 (보통 줄당 3~5마디).
     - chord: 마디 위 실제 코드 (한 마디에 코드가 2개면 "G → D/F#" 형식, 코드 없으면 "").
     - notes: 그 마디 오선지에 인쇄된 실제 주선율 음표 높낮이 정수 배열 (1~6개, 높은음자리표 기준: C4=-2, D4=-1, E4(첫째줄)=0, F4(첫째칸)=1, G4(둘째줄)=2, A4(둘째칸)=3, B4(셋째줄)=4, C5(셋째칸)=5, D5(넷째줄)=6, E5(넷째칸)=7, F5(다섯째줄)=8, G5=9).
     - lyrics: 그 마디 아래에 실제로 인쇄된 한국어 가사를 **토씨 하나 바꾸지 말고 그대로** 적으세요 (전주/간주면 "").
3. sectionMarkers 배열 (원본 이미지 구간 배지용): Verse 1, Pre-Chorus, Chorus, Bridge, Intro, Outro 등 각 구간 시작 오선지의 왼쪽 위 위치 box_2d: [ymin, xmin, ymax, xmax] (0~1000 정수).
4. chordBoxes 배열 (원본 이미지 자동 이조용): 오선지 위 주요 코드 기호와 위치 box_2d: [ymin, xmin, ymax, xmax] (0~1000 정수).
5. chordChartText 문자열: 이미지에 실제로 적힌 코드와 한국어 가사를 [코드]가사 형식으로 전사.
6. 힌트 — 제목: "${titleHint || '없음'}", 키: "${keyHint || '없음'}". 반드시 이미지 내용이 최우선입니다.
7. 유효한 JSON 객체만 출력하세요.

출력 JSON 스키마:
{
  "title": "악보에 적힌 실제 제목",
  "subtitle": "",
  "artist": "",
  "originalKey": "G",
  "bpm": 76,
  "timeSignature": "4/4",
  "arrangement": "V1 → Pre → C → B",
  "sections": [
    {
      "label": "Verse 1",
      "measures": [
        { "chord": "G", "notes": [2, 2, 4, 5], "lyrics": "실제 첫 마디 가사" },
        { "chord": "D/F#", "notes": [4, 4, 2, 0], "lyrics": "실제 둘째 마디 가사" }
      ]
    },
    {
      "label": "Chorus",
      "measures": [
        { "chord": "C", "notes": [5, 7, 7, 6], "lyrics": "실제 후렴 가사" }
      ]
    }
  ],
  "sectionMarkers": [
    { "label": "Verse 1", "box_2d": [175, 42, 200, 120] },
    { "label": "Chorus", "box_2d": [465, 42, 490, 120] }
  ],
  "chordBoxes": [
    { "chord": "G", "box_2d": [182, 118, 205, 148] },
    { "chord": "D/F#", "box_2d": [182, 310, 205, 365] }
  ],
  "chordChartText": "Verse 1\\n[G]실제 첫 마디 가사 [D/F#]실제 둘째 마디 가사"
}`

  // Fast GA vision model first so Vercel stays well within timeout
  const primaryModels = ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-3.8-flash']
  let models = [...primaryModels]
  let discoveredTried = false
  let lastError = 'AI 악보 분석에 실패했습니다.'

  const callGeminiOnce = async (model, thinkingBudget) => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 28000)
    try {
      const generationConfig = {
        temperature: 0.05,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',
      }
      if (thinkingBudget !== null) {
        generationConfig.thinkingConfig = { thinkingBudget }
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
      // thinkingBudget: 0 keeps pure Vision OCR fast (2~5s) and avoids thinking-token timeouts
      let { res, data } = await callGeminiOnce(model, 0)
      if (!res.ok && res.status === 400 && /thinking/i.test(String(data?.error?.message || ''))) {
        ;({ res, data } = await callGeminiOnce(model, null))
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

      const parsed = extractJsonFromGeminiResponse(data)
      if (!parsed || typeof parsed !== 'object') {
        lastError = 'AI 응답에서 악보 데이터를 파싱하지 못했습니다.'
        continue
      }

      const normalized = normalizeConvertedSheet(parsed, { titleHint, keyHint })
      if (!normalized) {
        lastError = '악보 이미지에서 구간·코드·가사를 충분히 인식하지 못했습니다. 더 선명한 악보 이미지로 시도해 주세요.'
        continue
      }

      return normalized
    } catch (err) {
      lastError = err?.name === 'AbortError' ? '악보 분석 시간이 초과되었습니다. 다시 시도해 주세요.' : err.message || lastError
    }
  }

  throw new Error(lastError)
}

function resolveGeminiApiKey() {
  const envKeyMatch = Object.keys(process.env).find(
    (k) =>
      /^(?:vite_)?(?:gemini|google_generative_ai|google)(?:_api)?_key$/i.test(k.trim()) &&
      String(process.env[k] || '').trim()
  )
  const rawApiKey =
    process.env.GEMINI_API_KEY ||
    process.env.VITE_GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    process.env.GEMINI_KEY ||
    (envKeyMatch ? process.env[envKeyMatch] : '') ||
    ''
  return String(rawApiKey).trim().replace(/^["']|["']$/g, '')
}

function cleanExtractedLyricsText(rawText = '') {
  const cleaned = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/^```(?:json|text|markdown)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  if (!cleaned || /^NO_LYRICS$/i.test(cleaned)) return ''

  // If the model still replied with JSON despite plain-text request, unwrap it safely
  if (cleaned.startsWith('{') && cleaned.endsWith('}')) {
    try {
      const parsed = JSON.parse(cleaned)
      if (typeof parsed?.lyrics === 'string') {
        return parsed.lyrics.replace(/\r\n/g, '\n').trim()
      }
    } catch {
      // fall through as plain text
    }
  }

  return cleaned
    .split('\n')
    .map((line) => line.replace(/\s{2,}/g, ' ').trim())
    .filter((line) => {
      if (!line) return true
      // Strip pure chord-only rows that occasionally leak from lead sheets
      const tokens = line.split(/\s+/)
      if (tokens.length > 0 && tokens.every((t) => CHORD_TOKEN_RE.test(t) || t === '|' || t === '/')) {
        return false
      }
      return true
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function extractLyricsWithGemini(apiKey, { mimeType, base64 }, { titleHint = '' } = {}) {
  const prompt = `당신은 한국 교회 찬양 악보 OCR 전문가입니다. 첨부된 악보 이미지에서 인쇄된 노래 가사만 정확히 추출하세요.
규칙:
- 코드(G, D/F#, Em7, Csus4 등), 마디번호, 박자, 템포, 악기/연주 지시어(Intro, Fine, D.S. 등), 작곡가, 저작권 문구 제외. 오직 노래 가사만 출력.
- 절대 창작하지 말고 이미지에 적힌 한글/영문 가사 그대로 전사.
- 음표 아래 음절마다 떨어져 있는 한글 가사("나 같 은 죄 인 살 리 신")는 반드시 자연스러운 한국어 띄어쓰기("나 같은 죄인 살리신")로 합쳐서 출력.
- PPT 자막용으로 한 줄 12~22자 내외 자연스러운 호흡으로 줄바꿈, 절/후렴/브릿지 사이는 빈 줄 1줄.
- 1절·2절이 오선지 아래 두 줄로 나란히 있으면 1절을 끝까지 먼저 적고, 빈 줄 1줄 뒤 2절을 작성.
- 사진이 다소 흐리거나 기울어졌어도 보이는 가사는 최대한 정확히 판독.
- 가사가 전혀 안 보이면 정확히 NO_LYRICS 만 출력.
- 설명·코드블록 없이 가사 본문만 출력.${titleHint ? `\n- 곡명 참고: ${titleHint}` : ''}`

  // Strong Korean vision OCR model first, with fast & stable fallbacks if overloaded
  const models = [
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
    'gemini-2.0-flash-lite',
  ]
  let discoveredTried = false
  let lastError = '악보 이미지에서 가사를 추출하지 못했습니다.'
  let sawHighDemand = false
  const overallDeadline = Date.now() + 32000

  const callOnce = async (model, includeThinkingZero, timeoutMs) => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const generationConfig = {
        temperature: 0.05,
        maxOutputTokens: 1600,
        responseMimeType: 'text/plain',
      }
      if (includeThinkingZero && /^gemini-2\.5/i.test(model)) {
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

  for (let i = 0; i < models.length && i < 6; i++) {
    const remainingMs = overallDeadline - Date.now()
    if (remainingMs < 2500) break

    const model = models[i]
    const attemptTimeout = Math.min(10000, remainingMs)
    try {
      let { res, data } = await callOnce(model, true, attemptTimeout)
      if (!res.ok && res.status === 400 && /thinking/i.test(String(data?.error?.message || ''))) {
        const retryRemain = overallDeadline - Date.now()
        if (retryRemain >= 2500) {
          ;({ res, data } = await callOnce(model, false, Math.min(9500, retryRemain)))
        }
      }

      if (!res.ok) {
        const errMsg = String(data?.error?.message || `Gemini API 오류 (${res.status})`)
        lastError = errMsg

        // Fail fast on API key or quota errors instead of wasting retries
        if (res.status === 401 || res.status === 403) {
          throw new Error('Vercel에 등록된 GEMINI_API_KEY가 올바르지 않거나 권한이 없습니다. API 키를 확인해 주세요.')
        }
        if (res.status === 429 || /quota|rate limit|resource_exhausted/i.test(errMsg)) {
          throw new Error('무료 AI 호출 한도에 잠시 도달했습니다. 1분 뒤 다시 시도하거나 [가사 검색]으로 붙여넣어 주세요.')
        }

        const isOverloaded =
          res.status === 503 ||
          res.status === 500 ||
          /high demand|overloaded|unavailable|temporarily/i.test(errMsg)
        if (isOverloaded) sawHighDemand = true

        if (
          !discoveredTried &&
          (isOverloaded || res.status === 404 || /no longer available|not found/i.test(errMsg))
        ) {
          discoveredTried = true
          const live = await discoverGeminiVisionModels(apiKey)
          for (const m of live) {
            if (!models.includes(m)) models.push(m)
          }
        }
        continue
      }

      const rawText = (data?.candidates?.[0]?.content?.parts || [])
        .map((p) => (typeof p?.text === 'string' ? p.text : ''))
        .join('\n')
        .trim()

      if (/^NO_LYRICS$/i.test(rawText)) {
        throw new Error('악보 이미지에서 가사를 읽지 못했습니다. [가사 검색]으로 복사해 붙여넣거나 더 선명한 악보를 사용해 주세요.')
      }

      const lyrics = cleanExtractedLyricsText(rawText)
      if (!lyrics) {
        lastError = '악보 이미지에서 가사를 찾지 못했습니다. [가사 검색]을 이용하거나 더 선명한 악보로 시도해 주세요.'
        continue
      }

      return {
        title: String(titleHint || '').trim(),
        lyrics,
        modelUsed: model,
      }
    } catch (err) {
      if (err?.message && (err.message.includes('GEMINI_API_KEY') || err.message.includes('한도') || err.message.includes('읽지 못했습니다'))) {
        throw err
      }
      lastError =
        err?.name === 'AbortError'
          ? '응답이 지연되었습니다. 잠시 후 다시 누르거나 [가사 검색]으로 바로 붙여넣어 주세요.'
          : err.message || lastError
    }
  }

  if (sawHighDemand) {
    throw new Error('AI 가사 추출 서버가 일시적으로 혼잡합니다. 잠시 후 다시 시도하거나 [가사 검색]으로 바로 붙여넣어 주세요.')
  }
  throw new Error(lastError)
}

function cleanSongQueryForLyrics(rawTitle = '', rawArtist = '') {
  const title = String(rawTitle || '')
    .replace(/\([^)]*(?:샘플|악보|코드|key|키|ver|version|live|inst|mr|가사)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(?:[A-G][#b]?m?)\s*(?:키|key)\b/gi, ' ')
    .replace(/\.(?:png|jpe?g|webp|pdf)$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()

  const artist = String(rawArtist || '')
    .replace(/찬양팀 악보|웹 악보 이미지|팀 보관함 악보|내 보관함 악보|워십북 체험용 악보|직접 업로드 악보/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()

  return { title, artist }
}

function stripLrcTimestamps(raw = '') {
  return String(raw || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^\s*(?:\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]\s*)+/, '').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function normalizeMatchToken(s = '') {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]/g, '')
}

async function fetchJsonWithTimeout(url, timeoutMs = 4500) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Worship-Book/1.0 (https://worshipbook.app)',
        Accept: 'application/json',
      },
    })
    if (!res.ok) return null
    return await res.json().catch(() => null)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function autoSearchPublicLyrics(rawTitle = '', rawArtist = '') {
  const { title, artist } = cleanSongQueryForLyrics(rawTitle, rawArtist)
  if (!title) return { found: false, lyrics: '', source: 'none' }

  const normTargetTitle = normalizeMatchToken(title)
  const normTargetArtist = normalizeMatchToken(artist)

  // 1. LRCLIB search (fast, free, supports Korean & English worship songs)
  const queries = []
  if (artist) queries.push(`${title} ${artist}`)
  queries.push(title)

  let bestCandidate = null
  let bestScore = -1

  for (const q of queries) {
    const data = await fetchJsonWithTimeout(
      `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`,
      5000
    )
    if (!Array.isArray(data) || data.length === 0) continue

    for (const item of data) {
      if (!item || item.instrumental) continue
      const rawLyrics = item.plainLyrics || item.syncedLyrics || ''
      const cleanedLyrics = stripLrcTimestamps(rawLyrics)
      if (cleanedLyrics.length < 35) continue

      const candTitle = String(item.trackName || item.name || '')
      const candArtist = String(item.artistName || '')
      const normCandTitle = normalizeMatchToken(candTitle)
      const normCandArtist = normalizeMatchToken(candArtist)

      let score = 0
      if (normCandTitle === normTargetTitle) score += 100
      else if (normTargetTitle && normCandTitle.includes(normTargetTitle)) score += 62
      else if (normCandTitle && normTargetTitle.includes(normCandTitle) && normCandTitle.length >= 2) {
        score += 36
      } else {
        continue
      }

      // Strongly prefer single songs over multi-song medleys containing '/'
      if (candTitle.includes('/')) score -= 18
      // Prefer matches that also share artist name
      if (normTargetArtist && (normCandArtist.includes(normTargetArtist) || normTargetArtist.includes(normCandArtist))) {
        score += 24
      }
      // Prefer lyrics with reasonable song length
      const lineCount = cleanedLyrics.split('\n').filter(Boolean).length
      if (lineCount >= 6 && lineCount <= 120) score += 10

      if (score > bestScore) {
        bestScore = score
        bestCandidate = {
          found: true,
          title: candTitle,
          artist: candArtist,
          lyrics: cleanedLyrics,
          source: 'lrclib',
        }
      }
    }

    if (bestCandidate && bestScore >= 60) break
  }

  if (bestCandidate && bestScore >= 36) {
    return bestCandidate
  }

  // 2. Fallback for English worship songs via lyrics.ovh
  if (artist && /^[a-z0-9\s'&.,!?-]+$/i.test(title)) {
    const ovh = await fetchJsonWithTimeout(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`,
      4200
    )
    const cleaned = stripLrcTimestamps(ovh?.lyrics || '')
    if (cleaned.length >= 35) {
      return {
        found: true,
        title,
        artist,
        lyrics: cleaned,
        source: 'lyrics.ovh',
      }
    }
  }

  return { found: false, lyrics: '', source: 'none' }
}

async function searchYoutubeVideos(query, limit = 12) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 7500)
  try {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8',
      },
    })
    if (!res.ok) {
      return { items: [], error: `유튜브 검색 응답 오류 (${res.status})` }
    }
    const html = await res.text()
    const match =
      html.match(/var ytInitialData = (\{.+?\});<\/script>/s) ||
      html.match(/window\["ytInitialData"\] = (\{.+?\});<\/script>/s)
    if (!match) {
      return { items: [], error: '유튜브 검색 결과를 읽지 못했습니다.' }
    }
    const data = JSON.parse(match[1])
    const sections =
      data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
        ?.contents || []
    const items = []
    const seen = new Set()
    for (const sec of sections) {
      for (const entry of sec?.itemSectionRenderer?.contents || []) {
        const v = entry?.videoRenderer
        if (!v?.videoId || seen.has(v.videoId)) continue
        seen.add(v.videoId)
        const title = (v.title?.runs || []).map((r) => r.text).join('').trim()
        const channel = (v.ownerText?.runs || []).map((r) => r.text).join('').trim()
        const duration = String(v.lengthText?.simpleText || '').trim()
        const views = String(
          v.shortViewCountText?.simpleText || v.viewCountText?.simpleText || ''
        ).trim()
        const thumbs = v.thumbnail?.thumbnails || []
        const thumbnail =
          thumbs[thumbs.length - 1]?.url ||
          `https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg`
        items.push({
          videoId: v.videoId,
          title,
          channel,
          duration,
          views,
          thumbnail,
          url: `https://www.youtube.com/watch?v=${v.videoId}`,
        })
        if (items.length >= limit) break
      }
      if (items.length >= limit) break
    }
    return { items, query }
  } catch (err) {
    return {
      items: [],
      error:
        err?.name === 'AbortError'
          ? '유튜브 검색 응답이 지연되었습니다. 잠시 후 다시 시도해 주세요.'
          : err?.message || '유튜브 검색 중 오류가 발생했습니다.',
    }
  } finally {
    clearTimeout(timer)
  }
}

// ============================================================================
// Live Auto-Updating Worship Songs Feed (Official YouTube Channels Atom RSS)
// ============================================================================
const WORSHIP_TEAM_CHANNELS = [
  { id: 'markers', name: '마커스워십', handle: '@MarkersWorship', channelId: '' },
  { id: 'janchi', name: '잔치공동체', handle: '', channelId: 'UCJ1sMFCepGCLLFBbLvQHPyw' },
  { id: 'isaiah61', name: '아이자야61', handle: '@i6tyone', channelId: '' },
  { id: 'ywam', name: '예수전도단', handle: '@ywamworshipkorea', channelId: 'UCn5qdSP9lz6BIl4bPwM41qg' },
  { id: 'fia', name: '피아워십', handle: '@FIAWORSHIP', channelId: '' },
  { id: 'yeram', name: '예람워십', handle: '@yeramworship', channelId: '' },
  { id: 'anointing', name: '어노인팅', handle: '@anointingworship', channelId: '' },
  { id: 'welove', name: '위러브', handle: '@WELOVECREATIVETEAM', channelId: '' },
  { id: 'jus', name: '제이어스', handle: '@JUSministry', channelId: 'UCvD9bnpjlzv2gVA_cQ1ESNg' },
  { id: 'teamluke', name: '팀룩워십', handle: '@teamlukeworship', channelId: 'UCs8bogrlfyKhAOTywkR9o6w' },
]

const RESOLVED_YT_CHANNEL_IDS = new Map()
const WORSHIP_UPDATES_CACHE = { data: null, expiresAt: 0 }

function decodeXmlEntities(str = '') {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#x2F;/gi, '/')
    .trim()
}

function detectKeyFromVideoTitle(title = '') {
  const s = String(title || '')
  const m = s.match(/(?:^|[\s|([\-/])([A-G][#b♯♭]?)\s*(?:key|키)(?:$|[\s|)\]\-/])/i)
  if (m && m[1]) {
    return normalizeMusicalKey(m[1], '')
  }
  return ''
}

async function resolveChannelIdFromHandle(handle = '') {
  const cleanHandle = String(handle || '').trim()
  if (!cleanHandle) return ''
  if (RESOLVED_YT_CHANNEL_IDS.has(cleanHandle)) {
    return RESOLVED_YT_CHANNEL_IDS.get(cleanHandle)
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4500)
  try {
    const url = `https://www.youtube.com/${cleanHandle.startsWith('@') ? cleanHandle : `@${cleanHandle}`}`
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8',
      },
    })
    if (!res.ok) return ''
    const html = await res.text()
    const match =
      html.match(/feeds\/videos\.xml\?channel_id=(UC[a-zA-Z0-9_-]{22})/) ||
      html.match(/"externalId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"/) ||
      html.match(/"channelId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"/) ||
      html.match(/<meta\s+itemprop="identifier"\s+content="(UC[a-zA-Z0-9_-]{22})"/)
    const cid = match?.[1] || ''
    if (cid) {
      RESOLVED_YT_CHANNEL_IDS.set(cleanHandle, cid)
    }
    return cid
  } catch {
    return ''
  } finally {
    clearTimeout(timeout)
  }
}

function parseYoutubeAtomFeed(xml = '', team) {
  const entries = []
  const entryRe = /<entry>([\s\S]*?)<\/entry>/g
  let m
  while ((m = entryRe.exec(xml)) !== null) {
    const block = m[1]
    const videoId = (block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1]?.trim()
    const rawTitle = (block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || ''
    const published = (block.match(/<published>([^<]+)<\/published>/) || [])[1]?.trim() || ''
    const linkHref =
      (block.match(/<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["']/i) ||
        block.match(/<link[^>]+href=["']([^"']+)["']/i) ||
        [])[1]?.trim() || ''
    const rawDesc = (block.match(/<media:description>([\s\S]*?)<\/media:description>/) || [])[1] || ''
    const rawViews = (block.match(/<media:statistics[^>]+views=["'](\d+)["']/i) || [])[1] || '0'
    const viewCount = Number.parseInt(rawViews, 10) || 0
    if (!videoId || !rawTitle) continue

    const title = decodeXmlEntities(rawTitle)
    const description = decodeXmlEntities(rawDesc)
    if (!isValidLiveWorshipSong({ title, linkHref, description })) {
      continue
    }

    const detectedKey = detectKeyFromVideoTitle(title)
    entries.push({
      id: `yt-${team.id}-${videoId}`,
      teamId: team.id,
      teamName: team.name,
      videoId,
      title,
      key: detectedKey || '',
      viewCount,
      publishedAt: published,
      publishedDate: published ? published.slice(0, 10) : '',
      youtubeUrl: `https://youtu.be/${videoId}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
      isLiveUpdate: true,
    })
    if (entries.length >= 15) break
  }
  return entries
}

async function fetchYoutubeFeedXml(feedUrl) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4500)
  try {
    const res = await fetch(feedUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; WorshipBookBot/1.0)',
      },
    })
    if (!res.ok) return ''
    return await res.text()
  } catch {
    return ''
  } finally {
    clearTimeout(timeout)
  }
}

async function fetchSingleTeamFeed(team) {
  const cid = team.channelId || (await resolveChannelIdFromHandle(team.handle))
  if (!cid) return { teamId: team.id, teamName: team.name, channelId: '', items: [] }

  // Prefer YouTube's official long-form-only playlist (UULF = regular videos only, excludes Shorts & raw livestreams)
  let items = []
  if (cid.startsWith('UC') && cid.length > 2) {
    const longFormPlaylistId = `UULF${cid.slice(2)}`
    const uulfXml = await fetchYoutubeFeedXml(
      `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(longFormPlaylistId)}`
    )
    if (uulfXml) {
      items = parseYoutubeAtomFeed(uulfXml, team)
    }
  }

  // Fallback to standard channel feed (still strictly filtered against Shorts & non-song titles)
  if (items.length === 0) {
    const channelXml = await fetchYoutubeFeedXml(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(cid)}`
    )
    if (channelXml) {
      items = parseYoutubeAtomFeed(channelXml, team)
    }
  }

  return {
    teamId: team.id,
    teamName: team.name,
    channelId: cid,
    items,
  }
}

async function fetchLiveWorshipUpdates({ forceRefresh = false, teamFilter = '' } = {}) {
  const now = Date.now()
  if (!forceRefresh && !teamFilter && WORSHIP_UPDATES_CACHE.data && WORSHIP_UPDATES_CACHE.expiresAt > now) {
    return WORSHIP_UPDATES_CACHE.data
  }

  const targetChannels = teamFilter
    ? WORSHIP_TEAM_CHANNELS.filter((t) => t.id === teamFilter)
    : WORSHIP_TEAM_CHANNELS

  const settled = await Promise.allSettled(targetChannels.map((t) => fetchSingleTeamFeed(t)))
  const teams = []
  const allItems = []

  for (const r of settled) {
    if (r.status === 'fulfilled' && r.value) {
      teams.push(r.value)
      allItems.push(...r.value.items)
    }
  }

  allItems.sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')))

  const dayMs = 24 * 60 * 60 * 1000
  const byViewsDesc = (a, b) =>
    (Number(b.viewCount) || 0) - (Number(a.viewCount) || 0) ||
    String(b.publishedAt || '').localeCompare(String(a.publishedAt || ''))

  const withinDays = (days) =>
    allItems.filter((item) => {
      const ts = Date.parse(item.publishedAt || '')
      return Number.isFinite(ts) && now - ts >= -dayMs && now - ts <= days * dayMs
    })

  const weeklyPool = withinDays(7)
  const monthlyPool = withinDays(30)
  const weeklyBest = (weeklyPool.length >= 3 ? weeklyPool : withinDays(14).length >= 3 ? withinDays(14) : allItems)
    .slice()
    .sort(byViewsDesc)
    .slice(0, 30)
  const monthlyBest = (monthlyPool.length >= 3 ? monthlyPool : allItems)
    .slice()
    .sort(byViewsDesc)
    .slice(0, 30)

  const payload = {
    updatedAt: new Date().toISOString(),
    teamCount: teams.filter((t) => t.items.length > 0).length,
    totalCount: allItems.length,
    byTeam: Object.fromEntries(teams.map((t) => [t.teamId, t.items])),
    latestSongs: allItems.slice(0, 60),
    weeklyBest,
    monthlyBest,
  }

  if (!teamFilter && allItems.length > 0) {
    WORSHIP_UPDATES_CACHE.data = payload
    WORSHIP_UPDATES_CACHE.expiresAt = now + 15 * 60 * 1000
  }

  return payload
}

// ============================================================================
// Sermon / Bible Passage -> Balanced Worship Song Recommender (찬송가 · CCM · 복음성가)
// ============================================================================

const SERMON_FALLBACK_LIBRARY = [
  // 찬송가 (Hymns)
  {
    title: '나 같은 죄인 살리신',
    category: '찬송가',
    source: '새찬송가 305장',
    key: 'G',
    tempo: '느림',
    fitRole: '고백/결단',
    themes: ['은혜', '구원', '죄', '십자가', '용서', '감사', '사랑', '자비', '믿음', '요한', '에베소', '로마서'],
    lyricMatch: '놀라운 은혜로 생명과 빛을 얻었다는 고백',
    reason: '조건 없는 하나님의 은혜와 구원의 감격을 가장 깊이 있게 노래하는 대표 찬송가입니다.',
  },
  {
    title: '주 하나님 지으신 모든 세계',
    category: '찬송가',
    source: '새찬송가 79장',
    key: 'Bb',
    tempo: '보통',
    fitRole: '경배/열기',
    themes: ['창조', '찬양', '영광', '경배', '하나님', '능력', '시편', '하늘', '기쁨', '감사', '위대'],
    lyricMatch: '만물을 지으신 주님의 크심을 높이며 찬양하는 내용',
    reason: '하나님의 창조 능력과 위대하심을 웅장하게 선포하며 예배를 여는 찬송가입니다.',
  },
  {
    title: '내 평생에 가는 길',
    category: '찬송가',
    source: '새찬송가 413장',
    key: 'C',
    tempo: '느림',
    fitRole: '응답/마무리',
    themes: ['평안', '고난', '위로', '믿음', '소망', '길', '동행', '풍랑', '인도', '시편', '23', '영혼', '안식'],
    lyricMatch: '어떤 형편과 풍랑 속에서도 내 영혼은 평안하다는 신앙 고백',
    reason: '어려운 현실 속에서도 주님께 맡기는 평안과 믿음의 결단에 잘 어울립니다.',
  },
  {
    title: '예수를 나의 구주 삼고',
    category: '찬송가',
    source: '새찬송가 288장',
    key: 'D',
    tempo: '보통',
    fitRole: '경배/열기',
    themes: ['구주', '성령', '찬송', '구원', '기쁨', '확신', '은혜', '피', '간증', '거듭남'],
    lyricMatch: '성령과 피로 거듭난 기쁨으로 주님을 평생 찬송하겠다는 고백',
    reason: '구원의 확신과 성령 충만한 기쁨을 밝게 함께 고백하기 좋습니다.',
  },
  {
    title: '아 하나님의 은혜로',
    category: '찬송가',
    source: '새찬송가 310장',
    key: 'Eb',
    tempo: '보통',
    fitRole: '응답/마무리',
    themes: ['은혜', '믿음', '신뢰', '성령', '확신', '맡김', '구원', '미래', '인도', '염려', '디모데'],
    lyricMatch: '다 알 수 없어도 주님이 끝까지 지키신다는 확신의 찬송',
    reason: '앞날의 불확실함을 내려놓고 신실하신 주님을 의지하게 돕는 곡입니다.',
  },
  {
    title: '주님의 뜻을 이루소서',
    category: '찬송가',
    source: '새찬송가 425장',
    key: 'Eb',
    tempo: '느림',
    fitRole: '고백/결단',
    themes: ['순종', '결단', '헌신', '기도', '뜻', '변화', '겸손', '토기장이', '성령', '사명'],
    lyricMatch: '주님의 손에 나를 맡겨 뜻대로 빚어달라는 겸손한 기도',
    reason: '말씀을 들은 뒤 순종과 변화의 결단으로 응답하는 시간에 알맞습니다.',
  },
  {
    title: '내 주를 가까이 하게 함은',
    category: '찬송가',
    source: '새찬송가 338장',
    key: 'G',
    tempo: '느림',
    fitRole: '말씀 전',
    themes: ['십자가', '고난', '동행', '친밀', '기도', '위로', '야곱', '돌베개', '새벽', '간구'],
    lyricMatch: '십자가와 고난의 자리에서도 주님께 더 가까이 나아가겠다는 고백',
    reason: '고난 중에도 주님과의 친밀한 동행을 구하는 설교 본문과 잘 맞습니다.',
  },
  {
    title: '부름 받아 나선 이 몸',
    category: '찬송가',
    source: '새찬송가 323장',
    key: 'F',
    tempo: '보통',
    fitRole: '응답/마무리',
    themes: ['사명', '부르심', '선교', '헌신', '섬김', '전도', '복음', '순종', '세상', '마태', '사도행전'],
    lyricMatch: '어디든지 부르시는 곳으로 기꺼이 나아가겠다는 헌신의 찬송',
    reason: '세상 속 파송과 제자도·사명을 강조하는 설교 마무리 곡으로 적합합니다.',
  },
  {
    title: '내 영혼이 은총 입어',
    category: '찬송가',
    source: '새찬송가 438장',
    key: 'G',
    tempo: '빠름',
    fitRole: '경배/열기',
    themes: ['은혜', '은총', '기쁨', '자유', '천국', '동행', '죄', '구원', '감사', '평안', '할렐루야'],
    lyricMatch: '주님이 계신 곳 어디나 하늘나라가 된다는 기쁨의 찬송',
    reason: '죄의 짐을 벗고 얻은 기쁨과 감사를 밝게 나누는 찬송가입니다.',
  },
  {
    title: '달고 오묘한 그 말씀',
    category: '찬송가',
    source: '새찬송가 200장',
    key: 'G',
    tempo: '보통',
    fitRole: '말씀 전',
    themes: ['말씀', '성경', '진리', '생명', '빛', '등불', '시편', '119', '지혜', '교훈', '은혜'],
    lyricMatch: '생명의 말씀이 우리 길의 빛이 되고 영혼을 새롭게 한다는 고백',
    reason: '하나님의 말씀 자체의 능력과 달콤함을 묵상하는 본문에 가장 잘 맞습니다.',
  },
  {
    title: '성령이여 강림하사',
    category: '찬송가',
    source: '새찬송가 190장',
    key: 'F',
    tempo: '느림',
    fitRole: '고백/결단',
    themes: ['성령', '임재', '바람', '불', '기도', '은혜', '충만', '사도행전', '오순절', '회복', '변화'],
    lyricMatch: '성령께서 임하셔서 메마른 심령을 새롭게 채워주시길 구하는 기도',
    reason: '성령의 역사와 내적 변화를 다루는 설교에 깊이를 더해 주는 찬송가입니다.',
  },
  {
    title: '내 기도하는 그 시간',
    category: '찬송가',
    source: '새찬송가 364장',
    key: 'D',
    tempo: '느림',
    fitRole: '고백/결단',
    themes: ['기도', '간구', '위로', '시험', '염려', '아픔', '하나님', '동행', '빌립보서', '응답'],
    lyricMatch: '세상 근심을 내려놓고 주님 앞에 무릎 꿇는 기도의 시간',
    reason: '기도와 간구, 주님과의 교제를 강조하는 말씀 뒤에 부르기 좋습니다.',
  },
  {
    title: '선한 목자 되신 우리 주',
    category: '찬송가',
    source: '새찬송가 569장',
    key: 'D',
    tempo: '보통',
    fitRole: '고백/결단',
    themes: ['목자', '양', '시편', '23', '요한', '10', '인도', '돌봄', '보호', '어린양', '사랑'],
    lyricMatch: '선한 목자이신 주님이 양 떼를 푸른 초장으로 인도하신다는 고백',
    reason: '목자와 양의 비유, 주님의 세심한 인도하심을 다룬 본문과 직접 연결됩니다.',
  },
  {
    title: '주와 같이 길 가는 것',
    category: '찬송가',
    source: '새찬송가 430장',
    key: 'Eb',
    tempo: '보통',
    fitRole: '응답/마무리',
    themes: ['동행', '발걸음', '순종', '길', '에녹', '제자', '일상', '평안', '기쁨', '믿음'],
    lyricMatch: '주님과 한 걸음씩 발맞추어 매일의 길을 걸어가겠다는 소박한 결단',
    reason: '일상 속 하나님과의 동행과 제자의 삶을 강조하는 설교에 어울립니다.',
  },
  {
    title: '내 주는 강한 성이요',
    category: '찬송가',
    source: '새찬송가 585장',
    key: 'C',
    tempo: '보통',
    fitRole: '경배/열기',
    themes: ['믿음', '반석', '승리', '보호', '전쟁', '영적', '에베소', '시편', '46', '피난처', '용기'],
    lyricMatch: '어둠과 환난 속에서도 흔들리지 않는 요새 되신 하나님을 선포',
    reason: '두려움을 이기는 믿음과 하나님의 보호하심을 힘차게 선포하는 곡입니다.',
  },
  {
    title: '갈보리 산 위에',
    category: '찬송가',
    source: '새찬송가 150장',
    key: 'Bb',
    tempo: '느림',
    fitRole: '고백/결단',
    themes: ['십자가', '고난', '보혈', '대속', '사랑', '예수', '죽음', '희생', '사순절', '고린도'],
    lyricMatch: '거친 십자가를 사랑하고 끝까지 붙들겠다는 경건한 결단',
    reason: '십자가의 고난과 대속의 사랑을 깊이 묵상하는 본문에 가장 어울립니다.',
  },
  {
    title: '나의 죄를 씻기는',
    category: '찬송가',
    source: '새찬송가 252장',
    key: 'G',
    tempo: '보통',
    fitRole: '고백/결단',
    themes: ['회개', '용서', '죄', '보혈', '정결', '피', '구원', '요한일서', '시편', '51', '거듭남'],
    lyricMatch: '오직 예수의 보혈만이 우리의 죄를 씻고 정결하게 한다는 고백',
    reason: '회개와 죄 사함, 정결한 마음을 구하는 말씀에 직관적으로 맞닿아 있습니다.',
  },
  {
    title: '무덤에 머물러',
    category: '찬송가',
    source: '새찬송가 160장',
    key: 'C',
    tempo: '빠름',
    fitRole: '경배/열기',
    themes: ['부활', '승리', '생명', '죽음', '소망', '영생', '고린도전서', '15', '기쁨', '찬양'],
    lyricMatch: '죽음의 권세를 깨뜨리고 부활하신 예수 그리스도의 승리를 선포',
    reason: '부활과 새 생명, 사망을 이긴 승리의 복음을 전할 때 힘 있게 부르기 좋습니다.',
  },
  {
    title: '주 예수보다 더 귀한 것은 없네',
    category: '찬송가',
    source: '새찬송가 94장',
    key: 'C',
    tempo: '느림',
    fitRole: '응답/마무리',
    themes: ['가치', '예수', '우선순위', '헌신', '세상', '명예', '재물', '빌립보서', '3장', '결단'],
    lyricMatch: '세상 부귀와 명예보다 예수 한 분만을 가장 귀히 여기겠다는 고백',
    reason: '삶의 우선순위와 세상의 유혹을 내려놓는 결단을 다루는 설교에 딱 맞습니다.',
  },
  {
    title: '저 높은 곳을 향하여',
    category: '찬송가',
    source: '새찬송가 491장',
    key: 'Ab',
    tempo: '보통',
    fitRole: '응답/마무리',
    themes: ['소망', '천국', '푯대', '믿음', '전진', '성장', '비전', '빌립보서', '인내', '하늘'],
    lyricMatch: '어제의 자리에 머물지 않고 하늘의 푯대를 향해 날마다 올라가겠다는 다짐',
    reason: '영적 성장과 푯대를 향한 믿음의 전진을 선포하는 본문에 어울립니다.',
  },
  {
    title: '감사하는 성도여',
    category: '찬송가',
    source: '새찬송가 589장',
    key: 'G',
    tempo: '빠름',
    fitRole: '경배/열기',
    themes: ['감사', '열매', '추수', '축복', '기쁨', '하나님', '은혜', '일용할', '찬양'],
    lyricMatch: '모든 좋은 것을 베푸시고 열매 맺게 하신 하나님께 감사드리는 찬송',
    reason: '감사와 하나님의 공급하심, 삶의 열매를 나누는 예배에 잘 맞습니다.',
  },
  {
    title: '나의 갈 길 다 가도록',
    category: '찬송가',
    source: '새찬송가 384장',
    key: 'Ab',
    tempo: '느림',
    fitRole: '응답/마무리',
    themes: ['인도', '길', '신뢰', '염려', '미래', '광야', '생수', '반석', '동행', '평안'],
    lyricMatch: '광야 같은 인생길에서도 주님이 선한 길로 인도하심을 신뢰하는 고백',
    reason: '앞길을 알 수 없어 불안할 때 하나님의 선하신 인도를 믿게 합니다.',
  },
  {
    title: '하나님의 진리 등대',
    category: '찬송가',
    source: '새찬송가 510장',
    key: 'Bb',
    tempo: '보통',
    fitRole: '응답/마무리',
    themes: ['빛', '어둠', '이웃', '사랑', '선교', '증인', '소금', '세상', '마태', '5장', '섬김'],
    lyricMatch: '어두운 세상 속에서 주님의 작은 등불이 되어 빛을 비추겠다는 결단',
    reason: '세상의 빛과 소금, 이웃 사랑과 증인의 삶을 다루는 말씀에 적합합니다.',
  },
  {
    title: '구주 예수 의지함이',
    category: '찬송가',
    source: '새찬송가 542장',
    key: 'Ab',
    tempo: '보통',
    fitRole: '고백/결단',
    themes: ['의지', '신뢰', '믿음', '약속', '말씀', '순종', '기쁨', '확신', '평안'],
    lyricMatch: '주의 약속을 믿고 의지할 때 얻는 참된 기쁨과 확신을 노래',
    reason: '하나님의 약속을 단순하고 온전히 신뢰하도록 이끄는 설교에 잘 맞습니다.',
  },
  {
    title: '내 주 하나님 넓고 큰 은혜는',
    category: '찬송가',
    source: '새찬송가 302장',
    key: 'D',
    tempo: '보통',
    fitRole: '경배/열기',
    themes: ['은혜', '바다', '넓음', '사랑', '자비', '구원', '하나님', '용납', '포용'],
    lyricMatch: '저 큰 바다보다 넓고 깊은 하나님의 은혜와 사랑을 노래',
    reason: '모든 이를 품으시는 하나님의 크고 넓은 사랑을 전할 때 어울립니다.',
  },
  // CCM
  {
    title: '주 은혜임을',
    category: 'CCM',
    source: '마커스워십',
    key: 'G',
    tempo: '느림',
    fitRole: '응답/마무리',
    themes: ['은혜', '고난', '동행', '겸손', '감사', '길', '믿음', '인도', '연약', '광야'],
    lyricMatch: '지나온 모든 순간과 연약함까지도 주님의 은혜였다는 고백',
    reason: '삶의 모든 발걸음을 은혜로 해석하게 하는 설교와 깊은 울림을 줍니다.',
  },
  {
    title: '선하신 목자',
    category: 'CCM',
    source: '어노인팅',
    key: 'G',
    tempo: '느림',
    fitRole: '고백/결단',
    themes: ['목자', '시편', '23', '인도', '평안', '쉼', '안식', '위로', '보호', '동행', '두려움'],
    lyricMatch: '부족함 없는 선하신 목자가 푸른 초장으로 인도하신다는 고백',
    reason: '하나님의 세밀한 돌보심과 평안을 묵상할 때 가장 사랑받는 CCM입니다.',
  },
  {
    title: '시선',
    category: 'CCM',
    source: '예수전도단',
    key: 'A',
    tempo: '느림',
    fitRole: '고백/결단',
    themes: ['믿음', '시선', '십자가', '고난', '결단', '사랑', '순종', '예수', '인내', '회복'],
    lyricMatch: '상황이 아닌 주님과 십자가에 시선을 고정하겠다는 고백',
    reason: '염려와 흔들림 속에서 주님만 바라보자는 설교 메시지와 정확히 맞닿아 있습니다.',
  },
  {
    title: '그가 오신 이유',
    category: 'CCM',
    source: '마커스워십',
    key: 'F',
    tempo: '느림',
    fitRole: '고백/결단',
    themes: ['사랑', '십자가', '구원', '은혜', '복음', '예수', '생명', '용서', '요한', '3:16'],
    lyricMatch: '죄인을 사랑하셔서 독생자 예수께서 이 땅에 오신 이유를 고백',
    reason: '하나님의 사랑과 십자가 복음의 본질을 따뜻하고 진실하게 전합니다.',
  },
  {
    title: '주의 음성을 내가 들으니',
    category: 'CCM',
    source: '아이자야씩스티원',
    key: 'G',
    tempo: '보통',
    fitRole: '말씀 전',
    themes: ['말씀', '음성', '부르심', '순종', '헌신', '기도', '십자가', '인도', '동행'],
    lyricMatch: '주님의 음성 듣고 기꺼이 따르며 주님 앞에 나아가는 고백',
    reason: '말씀에 반응하며 순종으로 나아가는 예배 흐름에 자연스럽게 연결됩니다.',
  },
  {
    title: '하늘 위에 주님밖에',
    category: 'CCM',
    source: '어노인팅',
    key: 'G',
    tempo: '보통',
    fitRole: '경배/열기',
    themes: ['소망', '시편', '위로', '믿음', '영원', '하나님', '사랑', '평안', '신뢰', '기쁨'],
    lyricMatch: '하늘과 땅에 주님 외에 사모할 이 없다는 전적 신뢰의 고백',
    reason: '오직 하나님께만 소망을 두자는 메시지와 가사가 잘 어우러집니다.',
  },
  {
    title: '오직 예수뿐이네',
    category: 'CCM',
    source: '마커스워십',
    key: 'G',
    tempo: '느림',
    fitRole: '응답/마무리',
    themes: ['예수', '은혜', '십자가', '복음', '구원', '고백', '오직', '믿음', '사랑', '용서'],
    lyricMatch: '세상 무엇도 대신할 수 없는 오직 예수 그리스도의 은혜를 고백',
    reason: '설교의 결론을 예수 그리스도 중심으로 집중시켜 주는 대표 CCM입니다.',
  },
  {
    title: '꽃들도',
    category: 'CCM',
    source: '마커스워십 / 제이워십',
    key: 'A',
    tempo: '보통',
    fitRole: '응답/마무리',
    themes: ['기쁨', '감사', '소망', '부흥', '찬양', '회복', '봄', '생명', '창조', '기도', '사명'],
    lyricMatch: '메마른 땅에도 생명의 꽃이 피듯 주님의 나라가 임한다는 소망',
    reason: '회복과 새 소망을 선포하는 말씀 뒤에 힘차게 부르기 좋습니다.',
  },
  {
    title: '야곱의 축복',
    category: 'CCM',
    source: '소리엘',
    key: 'G',
    tempo: '느림',
    fitRole: '응답/마무리',
    themes: ['축복', '사랑', '약속', '동행', '가족', '공동체', '교회', '은혜', '평안', '인도'],
    lyricMatch: '어디에 있든지 하나님이 함께하시고 축복하신다는 위로와 선포',
    reason: '공동체를 향한 사랑과 축복, 하나님의 신실하신 약속을 나누기에 좋습니다.',
  },
  // 복음성가 (Gospel Songs)
  {
    title: '나 무엇과도 주님을',
    category: '복음성가',
    source: '복음성가',
    key: 'G',
    tempo: '느림',
    fitRole: '고백/결단',
    themes: ['사랑', '결단', '헌신', '예수', '가치', '순종', '마음', '기쁨', '천국', '믿음'],
    lyricMatch: '세상 무엇과도 주님을 바꾸지 않겠다는 진심 어린 사랑의 고백',
    reason: '주님 한 분만으로 충분하다는 고백과 헌신의 말씀에 잘 어울립니다.',
  },
  {
    title: '사명',
    category: '복음성가',
    source: '동방현주 / 복음성가',
    key: 'D',
    tempo: '느림',
    fitRole: '응답/마무리',
    themes: ['사명', '헌신', '부르심', '고난', '십자가', '선교', '전도', '눈물', '순종', '생명'],
    lyricMatch: '주님이 맡기신 사명을 끝까지 감당하겠다는 눈물의 결단',
    reason: '부르심과 헌신, 제자의 길을 다루는 설교에 큰 감동을 더합니다.',
  },
  {
    title: '당신은 사랑받기 위해 태어난 사람',
    category: '복음성가',
    source: '복음성가',
    key: 'G',
    tempo: '보통',
    fitRole: '응답/마무리',
    themes: ['사랑', '축복', '위로', '은혜', '자존감', '공동체', '교회', '형제', '기쁨', '요한'],
    lyricMatch: '하나님의 크신 사랑 안에 지음 받았다는 따뜻한 축복의 노래',
    reason: '하나님의 무조건적인 사랑과 서로를 품는 공동체를 전할 때 딱 맞습니다.',
  },
  {
    title: '주님 다시 오실 때까지',
    category: '복음성가',
    source: '복음성가',
    key: 'G',
    tempo: '보통',
    fitRole: '고백/결단',
    themes: ['재림', '소망', '믿음', '인내', '십자가', '복음', '사명', '충성', '길', '결단'],
    lyricMatch: '주님 오실 그날까지 흔들림 없이 믿음의 길을 걷겠다는 다짐',
    reason: '인내와 종말론적 소망, 끝까지 지키는 믿음을 강조하는 본문에 어울립니다.',
  },
  {
    title: '주만 바라볼찌라',
    category: '복음성가',
    source: '복음성가',
    key: 'D',
    tempo: '느림',
    fitRole: '말씀 전',
    themes: ['시선', '신뢰', '기도', '소망', '고난', '하나님', '위로', '인도', '이사야', '40'],
    lyricMatch: '연약하고 지친 순간에도 오직 주님만 바라보자는 고백',
    reason: '힘이 빠진 성도들에게 새 힘을 주시는 하나님을 묵상하게 합니다.',
  },
  {
    title: '누군가 널 위하여',
    category: '복음성가',
    source: '복음성가',
    key: 'G',
    tempo: '느림',
    fitRole: '응답/마무리',
    themes: ['기도', '위로', '중보', '고난', '지침', '외로움', '사랑', '안식', '쉼', '마태', '11:28'],
    lyricMatch: '힘들고 지친 이에게 누군가 기도하고 있다는 위로의 메시지',
    reason: '수고하고 무거운 짐 진 이들을 위로하시는 주님의 마음을 잘 전합니다.',
  },
  {
    title: '내가 매일 기쁘게',
    category: '복음성가',
    source: '복음성가 / 새찬송가 191장',
    key: 'Eb',
    tempo: '빠름',
    fitRole: '경배/열기',
    themes: ['기쁨', '성령', '동행', '감사', '평안', '찬양', '빛', '구원', '은혜'],
    lyricMatch: '성령과 함께 걸으며 매일 기쁨과 평안을 누린다는 찬양',
    reason: '예배의 분위기를 밝고 힘 있게 열어 주며 성령님의 동행을 노래합니다.',
  },
  {
    title: '실로암',
    category: '복음성가',
    source: '복음성가',
    key: 'G',
    tempo: '보통',
    fitRole: '응답/마무리',
    themes: ['빛', '어둠', '희망', '치유', '회복', '구원', '위로', '밤', '믿음', '기적'],
    lyricMatch: '어두운 밤이 지나고 주님의 빛과 소망을 만난다는 고백',
    reason: '절망 속에서 소망과 치유를 주시는 말씀과 깊이 연결됩니다.',
  },
  {
    title: '은혜 아니면',
    category: '복음성가',
    source: '복음성가 / 조성은',
    key: 'G',
    tempo: '느림',
    fitRole: '응답/마무리',
    themes: ['은혜', '겸손', '십자가', '감사', '구원', '기도', '삶', '연약', '믿음'],
    lyricMatch: '오직 하나님의 은혜가 아니면 살아갈 수 없다는 진솔한 고백',
    reason: '인간의 공로가 아닌 전적인 은혜를 강조하는 본문과 잘 어울립니다.',
  },
  // Fast / Upbeat Openers for Worship Conti Flow
  {
    title: '호산나 (Hosanna)',
    category: 'CCM',
    source: 'Hillsong / 한국어 찬양',
    key: 'G',
    tempo: '빠름',
    fitRole: '경배/열기',
    themes: ['찬양', '왕', '영광', '구원', '회복', '부흥', '기쁨', '은혜', '십자가', '예수', '소망'],
    lyricMatch: '높은 곳에서 구원의 왕 주님을 맞이하며 외치는 경배',
    reason: '집회와 주일예배의 문을 활기차게 열며 주님의 임재를 선포하는 빠른 곡입니다.',
  },
  {
    title: '주가 일하시네',
    category: 'CCM',
    source: '김브라이언 / 위러브',
    key: 'G',
    tempo: '빠름',
    fitRole: '경배/열기',
    themes: ['신뢰', '약속', '믿음', '기쁨', '소망', '일하심', '인도', '로마서', '합력', '승리'],
    lyricMatch: '날이 저물어 갈 때도 멈추지 않고 일하시는 하나님을 신뢰하는 찬양',
    reason: '리드미컬하고 밝은 에너지로 하나님의 신실하심을 함께 선포하기 좋습니다.',
  },
  {
    title: '전능하신 나의 주 하나님은',
    category: 'CCM',
    source: '어노인팅 / 예수전도단',
    key: 'A',
    tempo: '빠름',
    fitRole: '경배/열기',
    themes: ['능력', '창조', '믿음', '기적', '이사야', '힘', '승리', '하나님', '찬양', '영광'],
    lyricMatch: '능치 못하심이 없는 전능하신 하나님을 힘차게 찬양하는 고백',
    reason: '전능하신 하나님의 능력을 신뢰하며 밝고 힘 있게 예배를 시작하기에 알맞습니다.',
  },
  {
    title: '예수 열방의 소망',
    category: 'CCM',
    source: '예수전도단',
    key: 'G',
    tempo: '빠름',
    fitRole: '경배/열기',
    themes: ['소망', '복음', '선교', '빛', '사랑', '구원', '예수', '기쁨', '열방', '사명'],
    lyricMatch: '온 세상과 열방의 참된 소망이 되신 예수님을 선포하는 찬양',
    reason: '경쾌한 템포로 복음의 소망과 기쁨을 선포하는 오프닝 곡으로 좋습니다.',
  },
  {
    title: '내 마음 다해',
    category: 'CCM',
    source: '어노인팅',
    key: 'D',
    tempo: '빠름',
    fitRole: '경배/열기',
    themes: ['사랑', '기쁨', '찬양', '헌신', '예배', '마음', '영광', '감사'],
    lyricMatch: '온 마음과 정성을 다해 주님을 사랑하고 찬양하겠다는 고백',
    reason: '회중이 하나 되어 기쁨으로 예배를 여는 빠른 템포의 찬양입니다.',
  },
  {
    title: '기뻐하며 왕께 노래부리',
    category: '복음성가',
    source: '복음성가 / 경배와찬양',
    key: 'G',
    tempo: '빠름',
    fitRole: '경배/열기',
    themes: ['기쁨', '찬양', '왕', '감사', '승리', '할렐루야', '시편', '영광'],
    lyricMatch: '기쁨으로 왕 되신 하나님께 소리 높여 찬양하는 내용',
    reason: '밝고 경쾌한 리듬으로 세대가 함께 기쁨으로 예배를 시작할 수 있습니다.',
  },
  // Recent / Modern Worship Songs (최신곡 · 최근 집회 애창곡)
  {
    title: '은혜',
    category: 'CCM',
    source: '손경민 / 최신 찬양',
    key: 'G',
    tempo: '느림',
    isRecent: true,
    fitRole: '응답/마무리',
    themes: ['은혜', '당연한', '감사', '삶', '숨', '구원', '사랑', '고난', '고백', '부모', '인도'],
    lyricMatch: '내가 누려왔던 모든 것이 당연한 것이 아니라 주님의 은혜였음을 고백',
    reason: '일상의 모든 호흡과 걸음이 하나님의 은혜임을 깊이 되새기게 하는 대표 최신곡입니다.',
  },
  {
    title: '광야를 지나며',
    category: 'CCM',
    source: '히즈윌(HisWill) / 최신 찬양',
    key: 'Eb',
    tempo: '느림',
    isRecent: true,
    fitRole: '고백/결단',
    themes: ['광야', '고난', '인내', '하나님', '동행', '시험', '연단', '소망', '위로', '믿음', '시편'],
    lyricMatch: '아무것도 보이지 않는 광야 한복판에서도 주님이 나를 빚고 계신다는 고백',
    reason: '고난과 기다림의 시간을 해석해 주는 말씀에 깊은 위로를 더하는 최신 애창곡입니다.',
  },
  {
    title: '시간을 뚫고',
    category: 'CCM',
    source: '위러브(WELOVE) / 최신 찬양',
    key: 'G',
    tempo: '빠름',
    isRecent: true,
    fitRole: '경배/열기',
    themes: ['사랑', '십자가', '예수', '부활', '영원', '구원', '복음', '기쁨', '승리', '은혜'],
    lyricMatch: '시간을 뚫고 우리에게 찾아오신 하나님의 변함없는 사랑을 경쾌하게 선포',
    reason: '젊고 생동감 있는 사운드로 복음의 감격을 함께 외치기 좋은 최신 집회 곡입니다.',
  },
  {
    title: '공감하시네',
    category: 'CCM',
    source: '위러브(WELOVE) / 최신 찬양',
    key: 'C',
    tempo: '보통',
    isRecent: true,
    fitRole: '고백/결단',
    themes: ['위로', '아픔', '눈물', '공감', '사랑', '마태', '쉼', '치유', '회복', '동행', '약함'],
    lyricMatch: '우리의 아픔과 눈물을 외면하지 않고 함께 아파하며 안아주시는 주님을 노래',
    reason: '상처와 연약함을 품으시는 주님의 마음을 전하는 설교와 깊이 어우러집니다.',
  },
  {
    title: '여호와께 돌아가자 (Love Never Fails)',
    category: 'CCM',
    source: '제이어스(J-US) / 최신 찬양',
    key: 'A',
    tempo: '보통',
    isRecent: true,
    fitRole: '고백/결단',
    themes: ['회개', '회복', '사랑', '호세아', '돌아감', '용서', '은혜', '언약', '결단'],
    lyricMatch: '우리를 향한 하나님의 사랑은 결코 실패하지 않으니 주께 돌아가자는 고백',
    reason: '회개와 회복, 하나님의 변함없는 언약적 사랑을 선포하는 최신 대표 찬양입니다.',
  },
  {
    title: '원하고 바라고 기도합니다',
    category: 'CCM',
    source: '찬미워십 / 최신 찬양',
    key: 'G',
    tempo: '느림',
    isRecent: true,
    fitRole: '응답/마무리',
    themes: ['기도', '소망', '사명', '순종', '꿈', '믿음', '결단', '헌신', '미래', '인도'],
    lyricMatch: '세상의 길이 아니라 하나님의 꿈과 뜻을 따라 살아가겠다는 진실한 기도',
    reason: '설교 후 삶의 방향을 주님께 다시 맞추는 결단의 시간에 많이 불리는 최신곡입니다.',
  },
  {
    title: '감사함으로',
    category: 'CCM',
    source: '팀룩워십 / 최신 찬양',
    key: 'G',
    tempo: '빠름',
    isRecent: true,
    fitRole: '경배/열기',
    themes: ['감사', '찬양', '기쁨', '승리', '은혜', '시편', '영광', '예배'],
    lyricMatch: '어떤 상황에도 감사함으로 주의 문에 들어가 찬양하겠다는 힘찬 선포',
    reason: '밝고 경쾌한 리듬으로 회중과 함께 감사의 고백을 올리기 좋은 최신 워십곡입니다.',
  },
  {
    title: '주의 손에 나의 손을 포개고',
    category: '복음성가',
    source: '유은성 / 최신 복음성가',
    key: 'G',
    tempo: '느림',
    isRecent: true,
    fitRole: '응답/마무리',
    themes: ['동행', '손', '순종', '믿음', '위로', '인도', '결단', '평안', '목자', '시편'],
    lyricMatch: '주의 손에 내 손을 포개어 주님 가시는 길 끝까지 함께 걷겠다는 고백',
    reason: '주님과 발맞추어 동행하겠다는 따뜻한 결단을 담기 좋은 최신 복음성가입니다.',
  },
  {
    title: '행복',
    category: '복음성가',
    source: '하니(최인혁 작사) / 최신 복음성가',
    key: 'D',
    tempo: '보통',
    isRecent: true,
    fitRole: '응답/마무리',
    themes: ['기쁨', '행복', '은혜', '구원', '감사', '예수', '자녀', '평안', '복음'],
    lyricMatch: '예수님과 함께 동행하는 삶 자체가 가장 큰 행복임을 고백하는 찬양',
    reason: '세대 구분 없이 누구나 쉽게 따라 부르며 복음의 기쁨을 누릴 수 있습니다.',
  },
]

function buildMeditationText(text, matchedThemes, mode) {
  const snippet = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 70)
  const themeText = matchedThemes.length > 0 ? matchedThemes.slice(0, 3).join('·') : '은혜·신뢰·동행'
  if (mode === 'closing') {
    return `본문(${snippet}${text.length > 70 ? '…' : ''})은 우리가 스스로의 힘이 아닌 하나님의 ${themeText}을 붙들고 삶으로 응답하도록 부르고 있습니다. 설교 직후 회중이 말씀을 마음 깊이 새기고, 고백과 결단의 노래로 주님 앞에 나아가도록 이끄는 흐름이 좋습니다.`
  }
  return `본문(${snippet}${text.length > 70 ? '…' : ''})이 전하는 핵심은 ${themeText} 가운데 일하시는 하나님의 신실하심입니다. 예배 초반에는 감격과 기쁨으로 마음을 열고, 중·후반으로 갈수록 말씀의 진리에 깊이 젖어 드는 찬양 순서로 구성했습니다.`
}

const THEME_SYNONYMS = {
  은혜: ['은총', '선물', '자비', '긍휼', '값없이', '에베소', '로마서'],
  목자: ['양', '푸른', '초장', '물가', '시편 23', '요한 10', '인도', '돌봄'],
  십자가: ['보혈', '피', '대속', '갈보리', '죽음', '고난', '희생', '사순절'],
  성령: ['임재', '기름', '바람', '불', '보혜사', '오순절', '사도행전', '충만'],
  기도: ['간구', '부르짖', '무릎', '응답', '중보', '새벽', '간절'],
  말씀: ['성경', '진리', '율법', '등불', '빛', '교훈', '지혜', '시편 119'],
  부활: ['생명', '승리', '무덤', '영생', '고린도전서 15', '소망'],
  회개: ['용서', '죄', '정결', '회복', '돌이킴', '돌아감', '시편 51'],
  사명: ['부르심', '선교', '전도', '증인', '제자', '파송', '섬김', '추수'],
  평안: ['위로', '안식', '쉼', '두려움', '염려', '풍랑', '광야', '마태 11'],
  믿음: ['신뢰', '의지', '확신', '반석', '요새', '피난처', '약속'],
  감사: ['열매', '기쁨', '찬양', '찬송', '할렐루야', '축복'],
}

function hashTextSeed(text) {
  let h = 2166136261
  const s = String(text || '')
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

function buildFallbackSermonRecommendations(text, count, mode = 'conti') {
  const lower = String(text || '').toLowerCase()
  const seed = hashTextSeed(lower)
  const perCat = Math.max(1, Math.round(count / 3))
  const categories = ['찬송가', 'CCM', '복음성가']
  const picked = []

  // Expand detected synonyms from input text
  const expandedLowerTokens = new Set()
  for (const [root, syns] of Object.entries(THEME_SYNONYMS)) {
    if (lower.includes(root) || syns.some((syn) => lower.includes(syn.toLowerCase()))) {
      expandedLowerTokens.add(root)
      syns.forEach((syn) => expandedLowerTokens.add(syn.toLowerCase()))
    }
  }

  const scoreSong = (song, idx) => {
    const directHits = song.themes.filter((t) => lower.includes(t.toLowerCase())).length
    const synHits = song.themes.filter((t) => expandedLowerTokens.has(t.toLowerCase())).length
    const modeBoost =
      mode === 'closing'
        ? song.fitRole === '응답/마무리' || song.fitRole === '고백/결단'
          ? 4
          : 0
        : song.tempo === '빠름'
          ? 2
          : 0
    // Mild deterministic rotation among equally-scored songs based on text hash
    const tieJitter = ((seed + idx * 17) % 13) * 0.05
    return directHits * 14 + synHits * 5 + modeBoost + tieJitter
  }

  for (const cat of categories) {
    const pool = SERMON_FALLBACK_LIBRARY.filter((s) => s.category === cat)
      .map((song, idx) => ({ song, score: scoreSong(song, idx) }))
      .sort((a, b) => b.score - a.score)

    const chosen = []
    const recentFirst = pool.find((p) => p.song.isRecent)
    if (recentFirst && cat !== '찬송가') {
      chosen.push(recentFirst.song)
    }
    for (const item of pool) {
      if (chosen.length >= perCat) break
      if (!chosen.some((c) => c.title === item.song.title)) {
        chosen.push(item.song)
      }
    }
    picked.push(...chosen)
  }

  const matchedThemes = Array.from(
    new Set(
      picked
        .flatMap((s) => s.themes)
        .filter((t) => t.length >= 2 && !/^\d+$/.test(t) && (lower.includes(t.toLowerCase()) || expandedLowerTokens.has(t.toLowerCase())))
    )
  ).slice(0, 5)

  let contiPlan = null
  if (mode === 'conti') {
    const ranked = SERMON_FALLBACK_LIBRARY.map((song, idx) => ({
      song,
      score: scoreSong(song, idx),
    })).sort((a, b) => b.score - a.score)

    const usedTitles = new Set()
    const pickOne = (pred) => {
      const found = ranked.find(({ song }) => !usedTitles.has(song.title) && pred(song))
      if (found) {
        usedTitles.add(found.song.title)
        return found.song
      }
      return null
    }

    const s1 =
      pickOne((s) => s.tempo === '빠름' && s.isRecent && s.key === 'G') ||
      pickOne((s) => s.tempo === '빠름' && s.key === 'G') ||
      pickOne((s) => s.tempo === '빠름')
    const targetKey = s1?.key || 'G'
    const s2 =
      pickOne((s) => s.tempo === '빠름' && s.key === targetKey) ||
      pickOne((s) => s.tempo !== '느림' && s.key === targetKey) ||
      pickOne((s) => s.tempo !== '느림')
    const s3 =
      pickOne((s) => s.tempo === '보통' && (s.key === targetKey || s.key === 'D' || s.key === 'A')) ||
      pickOne((s) => s.fitRole === '고백/결단')
    const s4 =
      pickOne((s) => s.tempo === '느림' && s.isRecent && (s.key === targetKey || s.key === 'D' || s.key === 'G')) ||
      pickOne((s) => s.tempo === '느림' && (s.key === targetKey || s.key === 'D' || s.key === 'G')) ||
      pickOne((s) => s.tempo === '느림')

    const contiSongs = [s1, s2, s3, s4].filter(Boolean).map((s, idx) => {
      const roles = ['1. 오프닝 · 빠른 경배', '2. 찬양 · 선포', '3. 고백 · 나아감', '4. 말씀 전 · 깊은 기도']
      return {
        ...s,
        order: idx + 1,
        fitRole: roles[idx] || s.fitRole,
        bpm: s.tempo === '빠름' ? 126 : s.tempo === '보통' ? 84 : 68,
        transitionTip:
          idx === 0
            ? '밝고 힘 있는 템포로 회중의 마음을 엽니다.'
            : `${s.key}키로 자연스럽게 연결하며 템포/호흡을 이어갑니다.`,
      }
    })

    contiPlan = {
      title:
        matchedThemes.length > 0
          ? `${matchedThemes.slice(0, 2).join(' · ')} 주제 맞춤 예배 콘티`
          : '주제·분위기·키 맞춤 예배 콘티',
      flowNote: '빠른 경배(최신곡 포함) → 중간 템포 고백 → 말씀 전 깊은 묵상 순으로 이어지는 예배 흐름입니다.',
      keyFlow: contiSongs.map((s) => s.key).join(' → '),
      songs: contiSongs,
    }
  }

  const pickedHymns = picked.filter((s) => s.category === '찬송가').map((s) => `${s.title}(${s.source})`)

  return {
    mode,
    meditation: buildMeditationText(text, matchedThemes, mode),
    comparisonNote:
      pickedHymns.length > 0
        ? `본문의 핵심 어휘(${matchedThemes.slice(0, 3).join(', ') || '은혜·신뢰'})와 가사 주제를 대조해 ${pickedHymns.join(', ')} 등을 선별했습니다.`
        : '',
    summary:
      matchedThemes.length > 0
        ? `입력하신 내용의 핵심 키워드(${matchedThemes.join(', ')})와 가사가 맞닿는 찬송가·CCM(최신곡 포함)·복음성가를 균형 있게 골랐습니다.`
        : mode === 'closing'
          ? '설교 후 결단과 응답의 시간에 부르기 좋은 찬송가·CCM(최신곡 포함)·복음성가를 균형 있게 추천했습니다.'
          : '입력하신 말씀과 설교 흐름에 맞춰 빠른 찬양과 최신곡, 깊은 고백이 연결되는 콘티와 추천 곡을 구성했습니다.',
    keywords: matchedThemes.length > 0 ? matchedThemes : ['은혜', '믿음', '동행', '감사'],
    contiPlan,
    songs: picked.slice(0, count),
    source: 'fallback',
    notice: 'AI API 연결 전(또는 일시 혼잡)으로 확장된 주제별 묵상·비교 추천(최신곡 포함)을 표시했습니다.',
  }
}

async function recommendWorshipSongsFromText({ text, mode = 'conti', count = 9 }) {
  const apiKey = resolveGeminiApiKey()
  if (!apiKey) {
    return buildFallbackSermonRecommendations(text, count, mode)
  }

  // Pull cached live recent worship titles if available so Gemini knows current Korean worship releases
  const cachedLiveTitles = (WORSHIP_UPDATES_CACHE?.data?.latestSongs || [])
    .slice(0, 14)
    .map((item) => item?.title)
    .filter(Boolean)
  const liveHint =
    cachedLiveTitles.length > 0
      ? `\n[참고용 최근 한국 예배팀 발표곡 예시]\n- ${cachedLiveTitles.join('\n- ')}\n`
      : ''

  const perCat = Math.round(count / 3)
  const minRecentCount = Math.max(3, Math.round(count * 0.35))
  const prompt =
    mode === 'closing'
      ? `당신은 한국 교회에서 20년 이상 사역한 깊은 영성과 신학적 통찰을 지닌 찬양인도자이자 예배 디렉터입니다.
아래 [성경구절 / 설교 본문 / 설교문]을 **단순 키워드 매칭이 아닌 깊은 성경적·신학적 묵상**으로 분석하세요.

[분석 및 비교 사고 절차 — 반드시 내부적으로 수행]
1) 본문의 핵심 신학 주제, 구체적 성경 이미지(예: 목자/양, 등불/말씀, 바람/성령, 광야/반석, 보혈/십자가, 부활/열매, 푯대/전진 등), 성도의 회개·결단 포인트를 짚어냅니다.
2) **찬송가 비교 선별 (매우 중요)**: 새찬송가 1~645장 전체에서 최소 6~8곡의 후보를 떠올린 뒤, 가사 1~4절이 본문의 메시지와 얼마나 구체적으로 맞닿는지 서로 비교하세요.
   - ⚠️ "나 같은 죄인 살리신(305장)", "내 평생에 가는 길(413장)", "아 하나님의 은혜로(310장)" 같은 너무 흔한 기본 곡으로 관성적 추천을 피하고, 본문 고유의 말씀·이미지에 가장 적확한 찬송가(예: 94장, 150장, 160장, 190장, 200장, 252장, 302장, 323장, 338장, 364장, 384장, 425장, 430장, 491장, 510장, 542장, 569장, 585장, 589장 등)를 비교해 고르세요!
3) 그 묵상과 비교를 바탕으로 **설교 마지막 결단·응답·헌신·파송 시간**에 부르기 가장 좋은 찬양을 총 ${count}곡 추천하세요.

[필수 구성 및 최신곡 비율]
- 찬송가 ${perCat}곡 (반드시 실제 새찬송가 장수를 source에 표기, 예: "새찬송가 200장")
- CCM ${perCat}곡 (마커스워십, 위러브 WELOVE, 제이어스, 어노인팅, 아이자야씩스티원, 팀룩워십, 히즈윌, 피아워십 등)
- 복음성가 ${perCat}곡 (세대가 함께 부를 수 있는 친숙한 한국 복음성가 및 최신 복음성가)
- **최신곡 비율**: 전체 ${count}곡 중 최소 **${minRecentCount}곡 이상**은 최근 몇 년간 한국 교회에서 사랑받는 최신 찬양(예: 은혜, 광야를 지나며, 공감하시네, 여호와께 돌아가자, 시간을 뚫고, 원하고 바라고 기도합니다, 감사함으로, 주의 손에 나의 손을 포개고, 행복 등)으로 포함하고 "isRecent": true 로 표시하세요.
${liveHint}
[규칙]
- 반드시 실존하고 한국 교회에서 실제로 불리는 곡만 추천하고, 가상의 곡명이나 틀린 장수는 절대 만들지 마세요.
- comparisonNote에는 어떤 후보 곡/찬송가들을 비교한 끝에 왜 이 찬송가와 곡들이 본문의 이미지·가사와 가장 깊이 맞닿았는지 1~2문장으로 설명하세요.
- 출력은 설명이나 마크다운 코드블록 없이 아래 JSON 스키마만 반환하세요:
{
  "meditation": "본문을 깊이 묵상한 신학적·영적 통찰 및 예배 적용(2~3문장)",
  "comparisonNote": "후보 찬송가·찬양들의 가사를 본문과 비교 분석한 선곡 이유(1~2문장)",
  "summary": "본문/설교의 핵심 결단 메시지 요약(1문장)",
  "keywords": ["핵심키워드1", "핵심키워드2", "핵심키워드3", "핵심키워드4"],
  "songs": [
    {
      "title": "곡 제목",
      "category": "찬송가 | CCM | 복음성가",
      "source": "새찬송가 000장 또는 찬양팀/사역자명",
      "key": "G",
      "tempo": "느림 | 보통 | 빠름",
      "isRecent": true,
      "fitRole": "고백/결단 | 응답/마무리 | 파송/헌신",
      "lyricMatch": "가사 내용과 본문 메시지의 구체적 연결 포인트(1문장)",
      "reason": "비교 분석 결과 이 곡을 추천하는 구체적 이유(1문장)"
    }
  ]
}

[성경구절 / 설교 본문 / 설교문]
${text}`
      : `당신은 한국 교회에서 20년 이상 사역한 깊은 영성과 신학적 통찰을 지닌 찬양인도자이자 예배 디렉터입니다.
아래 [성경구절 / 설교 본문 / 설교문]을 **단순 키워드 매칭이 아닌 깊은 성경적·신학적 묵상**으로 분석하세요.

[분석 및 비교 사고 절차 — 반드시 내부적으로 수행]
1) 본문의 핵심 신학 주제, 구체적 성경 이미지(예: 목자/양, 등불/말씀, 바람/성령, 광야/반석, 보혈/십자가, 부활/열매, 푯대/전진 등), 회중이 겪는 감정의 흐름을 깊이 묵상합니다.
2) **찬송가 비교 선별 (매우 중요)**: 새찬송가 1~645장 전체에서 최소 6~8곡의 후보를 비교한 뒤, 가사 1~4절이 본문의 메시지와 가장 구체적으로 맞닿는 곡을 고르세요.
   - ⚠️ "나 같은 죄인 살리신(305장)", "내 평생에 가는 길(413장)", "아 하나님의 은혜로(310장)" 같은 뻔한 기본 곡으로 관성적 추천을 피하고, 본문 고유의 말씀·이미지에 가장 적확한 찬송가를 선별하세요!
3) 그 묵상과 비교를 바탕으로:
   - 실제 예배에서 바로 쓸 수 있는 **4곡짜리 흐름 있는 예배 콘티(contiPlan)**를 구성하고 (앞 1~2곡은 반드시 **빠른 템포("빠름")**로 시작해 보통 → 느림으로 이어지며, 최신곡 1~2곡 포함, 매끄러운 Key 진행),
   - 그 콘티와 본문에 함께 어울리는 **추가 추천 곡 목록(songs) ${count}곡**을 찬송가 ${perCat}곡 · CCM ${perCat}곡 · 복음성가 ${perCat}곡 비율로 추천하되, 전체 중 최소 **${minRecentCount}곡 이상은 최신 찬양("isRecent": true)**으로 포함하세요.
${liveHint}
[규칙]
- 반드시 실존하고 한국 교회에서 널리 불리는 곡만 추천하고, 가상의 곡명이나 틀린 장수는 절대 만들지 마세요.
- comparisonNote에는 어떤 후보 찬송가/찬양들을 비교한 끝에 왜 이 조합이 본문의 메시지와 가장 깊이 맞닿았는지 1~2문장으로 설명하세요.
- 출력은 설명이나 마크다운 코드블록 없이 아래 JSON 스키마만 반환하세요:
{
  "meditation": "본문을 깊이 묵상한 신학적·영적 통찰 및 예배 적용(2~3문장)",
  "comparisonNote": "후보 찬송가·찬양들의 가사를 본문과 비교 분석한 선곡 이유(1~2문장)",
  "summary": "본문/설교의 핵심 주제와 예배 분위기 요약(1문장)",
  "keywords": ["핵심키워드1", "핵심키워드2", "핵심키워드3", "핵심키워드4"],
  "contiPlan": {
    "title": "추천 콘티 제목",
    "flowNote": "빠른 찬양에서 깊은 고백으로 이어지는 전체 흐름 설명(1문장)",
    "keyFlow": "G → G → D → G",
    "songs": [
      {
        "order": 1,
        "title": "곡 제목",
        "category": "찬송가 | CCM | 복음성가",
        "source": "찬양팀명 또는 새찬송가 000장",
        "key": "G",
        "tempo": "빠름 | 보통 | 느림",
        "bpm": 126,
        "isRecent": true,
        "fitRole": "1. 오프닝 · 빠른 경배",
        "transitionTip": "다음 곡과의 키/분위기 연결 팁",
        "lyricMatch": "가사 내용과 본문의 구체적 연결 포인트",
        "reason": "이 순서에 배치한 구체적 이유"
      }
    ]
  },
  "songs": [
    {
      "title": "곡 제목",
      "category": "찬송가 | CCM | 복음성가",
      "source": "새찬송가 000장 또는 찬양팀/사역자명",
      "key": "G",
      "tempo": "빠름 | 보통 | 느림",
      "isRecent": false,
      "fitRole": "경배/열기 | 찬양/선포 | 고백/결단 | 응답/마무리",
      "lyricMatch": "가사 내용과 본문의 구체적 연결 포인트(1문장)",
      "reason": "비교 분석 결과 본문에 어울리는 구체적 이유(1문장)"
    }
  ]
}

[성경구절 / 설교 본문 / 설교문]
${text}`

  const models = [
    'gemini-2.5-pro',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
  ]

  const validCats = new Set(['찬송가', 'CCM', '복음성가'])
  const normalizeSong = (s) => ({
    title: String(s?.title || '').trim(),
    category: validCats.has(String(s?.category || '').trim()) ? String(s.category).trim() : 'CCM',
    source: String(s?.source || '').trim() || '찬양곡',
    key: normalizeKeyName(s?.key || 'G') || 'G',
    tempo: String(s?.tempo || '보통').trim(),
    bpm: Number(s?.bpm) || (s?.tempo === '빠름' ? 126 : s?.tempo === '느림' ? 68 : 84),
    isRecent: Boolean(s?.isRecent),
    fitRole: String(s?.fitRole || '고백/결단').trim(),
    transitionTip: String(s?.transitionTip || '').trim(),
    lyricMatch: String(s?.lyricMatch || '').trim(),
    reason: String(s?.reason || '').trim(),
  })

  const callModel = async (model, withThinking) => {
    const isPro = /pro/i.test(model)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), isPro ? 28000 : 18000)
    try {
      const generationConfig = {
        temperature: 0.55,
        maxOutputTokens: isPro ? 4096 : 3600,
        responseMimeType: 'application/json',
      }
      if (withThinking && /^gemini-2\.5/i.test(model)) {
        generationConfig.thinkingConfig = {
          thinkingBudget: isPro ? 4096 : model === 'gemini-2.5-flash' ? 1536 : 0,
        }
      }
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`
      const response = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig,
        }),
      })
      const data = await response.json().catch(() => ({}))
      return { response, data }
    } finally {
      clearTimeout(timer)
    }
  }

  for (const model of models) {
    try {
      let { response, data } = await callModel(model, true)
      if (!response.ok && response.status === 400 && /thinking/i.test(String(data?.error?.message || ''))) {
        ;({ response, data } = await callModel(model, false))
      }
      if (!response.ok) continue

      const parts = data?.candidates?.[0]?.content?.parts || []
      // Exclude internal thought parts so JSON.parse only sees the final structured JSON
      const answerParts = parts.filter((p) => !p?.thought && typeof p?.text === 'string')
      const rawText = (answerParts.length > 0 ? answerParts : parts)
        .map((p) => p?.text || '')
        .join('')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim()
      if (!rawText) continue

      const jsonMatch = rawText.startsWith('{') ? rawText : rawText.match(/\{[\s\S]*\}/)?.[0] || ''
      if (!jsonMatch) continue
      const parsed = JSON.parse(jsonMatch)

      const songs = Array.isArray(parsed?.songs)
        ? parsed.songs.map(normalizeSong).filter((s) => s.title).slice(0, count)
        : []

      let contiPlan = null
      if (mode === 'conti' && Array.isArray(parsed?.contiPlan?.songs) && parsed.contiPlan.songs.length > 0) {
        const cSongs = parsed.contiPlan.songs
          .map((s, idx) => ({ ...normalizeSong(s), order: Number(s?.order) || idx + 1 }))
          .filter((s) => s.title)
        if (cSongs.length > 0) {
          contiPlan = {
            title: String(parsed.contiPlan.title || '말씀 맞춤 예배 콘티').trim(),
            flowNote: String(parsed.contiPlan.flowNote || '').trim(),
            keyFlow: String(parsed.contiPlan.keyFlow || cSongs.map((s) => s.key).join(' → ')).trim(),
            songs: cSongs,
          }
        }
      }

      if (songs.length >= 3 || contiPlan) {
        return {
          mode,
          meditation: String(parsed?.meditation || '').trim(),
          comparisonNote: String(parsed?.comparisonNote || '').trim(),
          summary: String(parsed?.summary || '').trim() || '본문과 설교 흐름에 맞춘 추천 찬양 목록입니다.',
          keywords: Array.isArray(parsed?.keywords)
            ? parsed.keywords.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 6)
            : [],
          contiPlan,
          songs,
          source: 'gemini',
          model,
        }
      }
    } catch {
      // try next model
    }
  }

  return buildFallbackSermonRecommendations(text, count, mode)
}



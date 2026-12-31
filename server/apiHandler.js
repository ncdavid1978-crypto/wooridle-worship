import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import { isValidLiveWorshipSong } from '../src/utils/worshipVideoFilter.js'
import {
  attachJosa,
  buildDeepFallbackMeditation,
  buildFallbackSongLinkAndTip,
  getCatalogSearchIndex,
  searchCatalogCandidates,
} from './sermonCatalogSearch.js'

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
        if (/embedding|aqa|imagen|image|veo|tts|audio|robotics|computer-use|deep-research|nano|gemma|omni|transcribe|1\.0|1\.5/i.test(name)) {
          return false
        }
        return /flash|pro/i.test(name)
      })

    // 응답이 빠르고 안정적인 경량 모델 우선: flash-lite > flash > pro, 같은 계열은 최신 안정 버전 우선
    const modelRank = (name) => {
      const tier = name.includes('flash-lite') ? 0 : name.includes('flash') ? 1 : 2
      const verMatch = name.match(/^gemini-(\d+(?:\.\d+)?)/)
      const version = verMatch ? parseFloat(verMatch[1]) : 0
      const previewPenalty = /preview|exp/i.test(name) ? 1 : 0
      const latestAlias = name.endsWith('-latest') ? 1 : 0
      return [tier, previewPenalty, latestAlias, -version]
    }

    candidates.sort((a, b) => {
      const ra = modelRank(a)
      const rb = modelRank(b)
      for (let i = 0; i < ra.length; i += 1) {
        if (ra[i] !== rb[i]) return ra[i] - rb[i]
      }
      return a.localeCompare(b)
    })
    const top = candidates.slice(0, 6)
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
// Sermon / Bible Passage -> 2-Stage Catalog Search -> Worship Song Recommender
// ============================================================================

function toParagraphArray(val) {
  if (Array.isArray(val)) {
    return val.map((item) => String(item || '').trim()).filter(Boolean)
  }
  const s = String(val || '').trim()
  if (!s) return []
  return s
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
}

function normalizeStructuredMeditation(raw, fallbackMeditation) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const core = toParagraphArray(raw.core)
    const application = toParagraphArray(raw.application)
    const worshipBridge = toParagraphArray(raw.worshipBridge)
    const keyVerses = Array.isArray(raw.keyVerses)
      ? raw.keyVerses.map((v) => String(v || '').trim()).filter(Boolean).slice(0, 4)
      : []
    const title = String(raw.title || '').trim() || fallbackMeditation.title
    const summary = String(raw.summary || '').trim() || fallbackMeditation.summary
    if (core.length > 0 || application.length > 0 || worshipBridge.length > 0) {
      return {
        title,
        core: core.length > 0 ? core : fallbackMeditation.core,
        application: application.length > 0 ? application : fallbackMeditation.application,
        worshipBridge: worshipBridge.length > 0 ? worshipBridge : fallbackMeditation.worshipBridge,
        keyVerses: keyVerses.length > 0 ? keyVerses : fallbackMeditation.keyVerses,
        summary,
      }
    }
  }
  const legacyText = typeof raw === 'string' ? raw.trim() : ''
  if (legacyText) {
    return {
      title: fallbackMeditation.title,
      core: [legacyText],
      application: fallbackMeditation.application,
      worshipBridge: fallbackMeditation.worshipBridge,
      keyVerses: fallbackMeditation.keyVerses,
      summary: fallbackMeditation.summary,
    }
  }
  return fallbackMeditation
}

function buildFallbackSermonRecommendations(text, count, mode = 'conti', diagnostics = {}) {
  const liveSongs = WORSHIP_UPDATES_CACHE?.data?.latestSongs || []
  const { profile, candidates, rankedAll } = searchCatalogCandidates(text, mode, {
    liveSongs,
    limit: 60,
  })
  const meditation = buildDeepFallbackMeditation(text, profile, mode)

  const pool = candidates.length >= count ? candidates : rankedAll
  const perCat = Math.max(1, Math.round(count / 3))
  const minRecentCount = Math.max(2, Math.ceil(count * 0.35))
  const categories = ['찬송가', 'CCM', '복음성가']
  const picked = []
  const usedTitles = new Set()

  // 1) Guarantee at least 1~2 recent songs per CCM / 복음성가 bucket first
  for (const cat of categories) {
    const catPool = pool.filter((s) => s.category === cat)
    const chosen = []
    if (cat !== '찬송가') {
      for (const s of catPool) {
        if (chosen.length >= Math.min(2, perCat)) break
        if (s.isRecent && !usedTitles.has(s.title)) {
          chosen.push(s)
          usedTitles.add(s.title)
        }
      }
    }
    for (const s of catPool) {
      if (chosen.length >= perCat) break
      if (!usedTitles.has(s.title)) {
        chosen.push(s)
        usedTitles.add(s.title)
      }
    }
    picked.push(...chosen)
  }

  // 2) Ensure overall recent ratio >= 35% (e.g., 6->3, 9->4, 12->5)
  let currentRecentCount = picked.filter((s) => s.isRecent).length
  if (currentRecentCount < minRecentCount) {
    const extraRecents = rankedAll.filter((s) => s.isRecent && !usedTitles.has(s.title))
    for (const recentSong of extraRecents) {
      if (currentRecentCount >= minRecentCount) break
      // Swap out a non-recent non-hymn item from the tail to preserve count & hymns
      const swapIdx = picked.findLastIndex((s) => !s.isRecent && s.category !== '찬송가')
      if (swapIdx >= 0) {
        usedTitles.delete(picked[swapIdx].title)
        picked[swapIdx] = recentSong
        usedTitles.add(recentSong.title)
        currentRecentCount += 1
      }
    }
  }

  const finalSongs = picked.slice(0, count).map((s) => {
    const { meditationLink, leadingTip } = buildFallbackSongLinkAndTip(s, meditation, profile, mode)
    return {
      title: s.title,
      category: s.category,
      source: s.source,
      key: s.key || 'G',
      tempo: s.tempo || '보통',
      bpm: s.bpm || 84,
      isRecent: Boolean(s.isRecent),
      inCatalog: true,
      fitRole: s.fitRole || (mode === 'closing' ? '고백/결단' : '경배/찬양'),
      lyricMatch:
        s.lyricHook ||
        `${profile.displayKeywords.slice(0, 2).join('·')} 주제와 가사 고백이 자연스럽게 연결되는 곡`,
      reason:
        s.reason ||
        `보유 악보 카탈로그(${s.source})에서 본문의 핵심 주제(${profile.displayKeywords.slice(0, 2).join('·')})와 맞닿는 곡으로 선별했습니다.`,
      meditationLink,
      leadingTip,
    }
  })

  let contiPlan = null
  if (mode === 'conti') {
    const contiUsed = new Set()
    const topPool = candidates.length >= 12 ? candidates : rankedAll
    const pickContiSong = (pred, fallbackList = topPool) => {
      const hit = fallbackList.find((s) => !contiUsed.has(s.title) && pred(s))
      if (hit) {
        contiUsed.add(hit.title)
        return hit
      }
      return null
    }

    // Pick fast opener(s) from TOP theme-matched candidates first!
    const s1 =
      pickContiSong((s) => s.tempo === '빠름' && s.isRecent && s.key === 'G') ||
      pickContiSong((s) => s.tempo === '빠름' && s.key === 'G') ||
      pickContiSong((s) => s.tempo === '빠름') ||
      pickContiSong((s) => s.tempo === '보통') ||
      pickContiSong(() => true)

    const targetKey = s1?.key || 'G'
    const s2 =
      pickContiSong((s) => s.tempo === '빠름' && s.key === targetKey) ||
      pickContiSong((s) => s.tempo !== '느림' && s.key === targetKey) ||
      pickContiSong((s) => s.tempo === '빠름') ||
      pickContiSong((s) => s.tempo !== '느림')

    const s3 =
      pickContiSong((s) => s.tempo === '보통' && (s.key === targetKey || s.key === 'D' || s.key === 'A')) ||
      pickContiSong((s) => s.category === '찬송가' && s.tempo !== '빠름') ||
      pickContiSong((s) => s.tempo !== '빠름')

    const s4 =
      pickContiSong((s) => s.tempo === '느림' && s.isRecent && (s.key === targetKey || s.key === 'D' || s.key === 'G')) ||
      pickContiSong((s) => s.tempo === '느림' && (s.key === targetKey || s.key === 'D' || s.key === 'G')) ||
      pickContiSong((s) => s.tempo === '느림') ||
      pickContiSong(() => true)

    const roles = ['1. 오프닝 · 빠른 경배', '2. 찬양 · 선포', '3. 고백 · 나아감', '4. 말씀 전 · 깊은 기도']
    const contiSongs = [s1, s2, s3, s4].filter(Boolean).map((s, idx) => {
      const { meditationLink, leadingTip } = buildFallbackSongLinkAndTip(s, meditation, profile, mode)
      return {
        title: s.title,
        category: s.category,
        source: s.source,
        key: s.key || 'G',
        tempo: s.tempo || '보통',
        bpm: s.bpm || (s.tempo === '빠름' ? 124 : s.tempo === '느림' ? 70 : 84),
        isRecent: Boolean(s.isRecent),
        inCatalog: true,
        order: idx + 1,
        fitRole: roles[idx] || s.fitRole || '고백/결단',
        transitionTip:
          idx === 0
            ? '본문 주제에 어울리는 힘 있는 템포로 회중의 마음을 엽니다.'
            : `${s.key || 'G'}키로 자연스럽게 연결하며 템포/호흡을 이어갑니다.`,
        lyricMatch:
          s.lyricHook || `${profile.displayKeywords.slice(0, 2).join('·')} 주제와 이어지는 가사 고백`,
        reason:
          s.reason ||
          `본문 주제(${profile.displayKeywords.slice(0, 2).join('·')})에 맞춰 카탈로그 검색 상위에서 배치한 곡입니다.`,
        meditationLink,
        leadingTip,
      }
    })

    contiPlan = {
      title:
        profile.passageRefs.length > 0
          ? `${profile.passageRefs[0]} · ${profile.displayKeywords.slice(0, 2).join('·')} 맞춤 예배 콘티`
          : `${profile.displayKeywords.slice(0, 2).join(' · ')} 주제 맞춤 예배 콘티`,
      flowNote:
        meditation.worshipBridge?.[0] ||
        '테마 검색 상위 곡 중 빠른 경배(최신곡 포함) → 중간 템포 고백 → 말씀 전 깊은 묵상 순으로 구성했습니다.',
      keyFlow: contiSongs.map((s) => s.key).join(' → '),
      songs: contiSongs,
    }
  }

  const pickedHymns = finalSongs.filter((s) => s.category === '찬송가').map((s) => `${s.title}(${s.source})`)

  return {
    mode,
    meditation,
    comparisonNote:
      pickedHymns.length > 0
        ? `워십북 보유 곡 DB 검색 결과(후보 ${candidates.length}곡) 중 본문 주제(${profile.displayKeywords.slice(0, 3).join(', ')})와 가사가 가장 잘 맞는 ${pickedHymns.join(', ')} 등을 선별했습니다.`
        : '',
    summary: meditation.summary,
    keywords: profile.displayKeywords,
    contiPlan,
    songs: finalSongs,
    source: 'fallback',
    fallbackReason: diagnostics.fallbackReason || 'no_gemini_response',
    attempts: Array.isArray(diagnostics.attempts) ? diagnostics.attempts : [],
    searchedCandidateCount: candidates.length,
    notice: diagnostics.fallbackReason === 'missing_api_key'
      ? 'GEMINI_API_KEY가 아직 설정되지 않아 워십북 보유 곡 검색 기반으로 추천했습니다.'
      : 'AI 응답 지연/혼잡으로 워십북 보유 곡 검색 랭킹 기반 추천을 표시했습니다.',
  }
}

async function recommendWorshipSongsFromText({ text, mode = 'conti', count = 9 }) {
  const liveSongs = WORSHIP_UPDATES_CACHE?.data?.latestSongs || []
  const { profile, candidates } = searchCatalogCandidates(text, mode, {
    liveSongs,
    limit: 48,
  })
  const fallbackMeditation = buildDeepFallbackMeditation(text, profile, mode)
  const catalogIndex = getCatalogSearchIndex()
  const catalogTitleMap = new Map(
    catalogIndex.map((item) => [
      item.title.toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9가-힣]/g, ''),
      item,
    ])
  )

  const apiKey = resolveGeminiApiKey()
  if (!apiKey) {
    return buildFallbackSermonRecommendations(text, count, mode, {
      fallbackReason: 'missing_api_key',
      attempts: [{ model: 'none', status: 0, message: 'GEMINI_API_KEY not found in env' }],
    })
  }

  const candidateLines = candidates
    .map(
      (c, i) =>
        `${i + 1}. ${c.title} | ${c.category} | ${c.source} | Key:${c.key} | ${c.tempo}(${c.bpm}) | ${
          c.isRecent ? '최신곡' : '기본'
        }${c.tags.length ? ` | 태그:${c.tags.slice(0, 4).join(',')}` : ''}${
          c.lyricHook ? ` | 가사:${c.lyricHook.slice(0, 60)}` : ''
        }`
    )
    .join('\n')

  const perCat = Math.round(count / 3)
  const minRecentCount = Math.max(3, Math.ceil(count * 0.35))
  const meditationGuide = `[깊은 말씀 묵상 & 묵상→선곡 직접 연결 규칙 (필수)]
- 단순 단어 나열 금지. 본문의 구절·역사적/문맥적 배경·신학적(복음적) 의미를 3~4문장으로 깊이 풀어낼 것. 'OO·OO 가운데 일하시는' 식의 기계적 템플릿 절대 금지.
- 삶의 적용과 회개·결단 포인트를 오늘 성도들의 현실과 연결해 2~3문장으로 구체적으로 작성할 것.
- 찬양 흐름 다리(예배 설계)를 1~2문장으로 작성할 것(어떤 감정·신앙 고백에서 시작해 어떻게 이어지는지, 예: 고백→은혜→결단→파송).
- keyVerses에는 본문에서 확인 가능한 핵심 성경 구절만 넣고, 확인되지 않으면 빈 배열([])로 둘 것.
- 각 추천 곡마다 반드시 아래 3가지를 모두 작성할 것:
  1) reason: 이 곡을 선별한 이유(1문장)
  2) meditationLink: 위 묵상(core/application/keyVerses)의 어느 문장·주제·구절과 맞닿는지 구체적으로 인용·연결(1~2문장)
  3) leadingTip: 해당 곡 가사의 핵심 고백과 예배 시 실제 인도 포인트(템포·빌드업·반복 구간·인트로/후렴·악기 다이내믹 등 1~2문장)
- 모든 곡은 먼저 검색된 보유곡 후보 목록에서 선별하고, inCatalog 규칙(보유곡 우선 "inCatalog": true, 후보 밖 곡 최대 2곡 이내 "inCatalog": false)을 유지할 것. 설교 본문/주제와 무관한 곡을 끼워 넣지 말 것.`

  const prompt =
    mode === 'closing'
      ? `당신은 한국 교회에서 20년 이상 사역한 깊은 영성과 신학적 통찰을 지닌 찬양인도자이자 예배 디렉터입니다.
아래 [성경구절 / 설교 본문 / 설교문]을 깊이 묵상한 뒤, **[워십북 보유 곡 검색 후보 목록]**에서 검색·비교해 설교 마지막 결단·응답·헌신·파송 시간에 부를 찬양을 총 ${count}곡 선별하세요.

${meditationGuide}

[2단계 검색→추천 구성 규칙]
1) 찬송가 ${perCat}곡 · CCM ${perCat}곡 · 복음성가 ${perCat}곡 균형을 맞추고, 전체 중 최소 ${minRecentCount}곡 이상은 최신곡("isRecent": true)을 포함하세요.
2) 찬송가 장수는 후보의 출처를 따르거나 실존 새찬송가 장수만 표기하세요(틀린 장수 절대 금지).
3) 성경 책 이름(예: 에베소, 로마서 등)을 본문과 무관한 키워드로 넣지 말고, 한국어 조사(을/를, 은/는)를 정확히 맞추세요.

[워십북 보유 곡 검색 후보 목록 (${candidates.length}곡)]
${candidateLines}

[성경구절 / 설교 본문 / 설교문]
${text}

설명 없이 아래 JSON만 반환하세요:
{
  "meditation": {
    "title": "묵상 제목",
    "core": ["본문 구절·배경·신학적(복음적) 의미를 3~4문장으로 깊이 풀어쓴 단락"],
    "application": ["오늘 성도들의 현실과 연결한 삶의 적용·회개·결단 포인트 2~3문장"],
    "worshipBridge": ["이 묵상이 어떤 감정·신앙 고백 흐름으로 결단 찬양에 이어지는지 1~2문장"],
    "keyVerses": ["확인 가능한 본문 핵심 구절"],
    "summary": "묵상 한 줄 요약"
  },
  "comparisonNote": "후보 목록 중 어떤 찬송가·찬양들을 비교한 끝에 선별했는지 설명(1~2문장)",
  "summary": "본문/설교의 핵심 결단 메시지 요약(1문장)",
  "keywords": ["키워드1", "키워드2", "키워드3", "키워드4"],
  "songs": [
    {
      "title": "곡 제목",
      "category": "찬송가 | CCM | 복음성가",
      "source": "새찬송가 000장 또는 찬양팀/사역자명",
      "key": "G",
      "tempo": "느림 | 보통 | 빠름",
      "isRecent": true,
      "inCatalog": true,
      "fitRole": "고백/결단 | 응답/마무리 | 파송/헌신",
      "lyricMatch": "가사 핵심 고백 한 줄",
      "meditationLink": "위 묵상의 어느 문장·주제·구절과 맞닿는지 구체적 연결(1~2문장)",
      "leadingTip": "가사 핵심 고백과 예배 인도 포인트(템포·빌드업·반복 구간·인트로/후렴 등)",
      "reason": "비교 분석 결과 추천 이유(1문장)"
    }
  ]
}`
      : `당신은 한국 교회에서 20년 이상 사역한 깊은 영성과 신학적 통찰을 지닌 찬양인도자이자 예배 디렉터입니다.
아래 [성경구절 / 설교 본문 / 설교문]을 깊이 묵상한 뒤, **[워십북 보유 곡 검색 후보 목록]**에서 검색·비교해 예배 콘티와 추천 곡을 구성하세요.

${meditationGuide}

[2단계 검색→추천 구성 규칙]
1) **예배 콘티(contiPlan)** 4곡 구성:
   - 앞 1~2곡은 본문 테마와 어울리는 **빠른 템포("빠름")** 찬양으로 시작해 보통 → 느림으로 자연스럽게 이어지고 Key 진행도 매끄럽게 연결하세요.
   - 4곡 중 최소 1~2곡은 최신곡("isRecent": true)을 포함하세요.
2) **추가 추천 곡 목록(songs)** ${count}곡: 찬송가 ${perCat}곡 · CCM ${perCat}곡 · 복음성가 ${perCat}곡 비율, 전체 중 최소 ${minRecentCount}곡 이상 최신곡("isRecent": true).
3) 찬송가 장수는 후보 출처를 따르거나 실존 새찬송가 장수만 표기하고, 한국어 조사(을/를, 은/는)를 정확히 맞추세요.

[워십북 보유 곡 검색 후보 목록 (${candidates.length}곡)]
${candidateLines}

[성경구절 / 설교 본문 / 설교문]
${text}

설명 없이 아래 JSON만 반환하세요:
{
  "meditation": {
    "title": "묵상 제목",
    "core": ["본문 구절·배경·신학적(복음적) 의미를 3~4문장으로 깊이 풀어쓴 단락"],
    "application": ["오늘 성도들의 현실과 연결한 삶의 적용·회개·결단 포인트 2~3문장"],
    "worshipBridge": ["이 묵상이 어떤 감정·신앙 고백 흐름(예: 선포→고백→은혜→결단)으로 찬양 콘티에 이어지는지 1~2문장"],
    "keyVerses": ["확인 가능한 본문 핵심 구절"],
    "summary": "묵상 한 줄 요약"
  },
  "comparisonNote": "후보 목록 중 어떤 찬송가·찬양들을 비교한 끝에 선별했는지 설명(1~2문장)",
  "summary": "본문/설교의 핵심 주제와 예배 분위기 요약(1문장)",
  "keywords": ["키워드1", "키워드2", "키워드3", "키워드4"],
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
        "inCatalog": true,
        "fitRole": "1. 오프닝 · 빠른 경배",
        "transitionTip": "다음 곡과의 키/분위기 연결 팁",
        "lyricMatch": "가사 핵심 고백 한 줄",
        "meditationLink": "위 묵상의 어느 문장·주제·구절과 맞닿는지 구체적 연결(1~2문장)",
        "leadingTip": "가사 핵심 고백과 예배 인도 포인트(템포·빌드업·반복 구간·인트로/후렴 등)",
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
      "inCatalog": true,
      "fitRole": "경배/열기 | 찬양/선포 | 고백/결단 | 응답/마무리",
      "lyricMatch": "가사 핵심 고백 한 줄",
      "meditationLink": "위 묵상의 어느 문장·주제·구절과 맞닿는지 구체적 연결(1~2문장)",
      "leadingTip": "가사 핵심 고백과 예배 인도 포인트(템포·빌드업·반복 구간·인트로/후렴 등)",
      "reason": "비교 분석 결과 추천 이유(1문장)"
    }
  ]
}`

  // 2026-12 기준 gemini-2.5-*·2.0-flash는 신규 사용자에게 404(no longer available to new users).
  // models.list 자동 탐색이 실패했을 때만 쓰는 정적 폴백 목록(경량 flash-lite 우선).
  const presetModels = [
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-flash-lite-latest',
    'gemini-3.5-flash',
  ]

  const validCats = new Set(['찬송가', 'CCM', '복음성가'])
  const normalizeSong = (s, resolvedMeditation) => {
    const title = String(s?.title || '').trim()
    const matchKey = title.toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9가-힣]/g, '')
    const catalogMatch = catalogTitleMap.get(matchKey)
    const normalized = {
      title,
      category: validCats.has(String(s?.category || '').trim())
        ? String(s.category).trim()
        : catalogMatch?.category || 'CCM',
      source: String(s?.source || '').trim() || catalogMatch?.source || '찬양곡',
      key: normalizeMusicalKey(s?.key || catalogMatch?.key || 'G', catalogMatch?.key || 'G'),
      tempo: String(s?.tempo || catalogMatch?.tempo || '보통').trim(),
      bpm: Number(s?.bpm) || catalogMatch?.bpm || (s?.tempo === '빠름' ? 126 : s?.tempo === '느림' ? 68 : 84),
      isRecent: Boolean(s?.isRecent ?? catalogMatch?.isRecent),
      inCatalog: Boolean(catalogMatch) || s?.inCatalog === true,
      fitRole: String(s?.fitRole || '고백/결단').trim(),
      transitionTip: String(s?.transitionTip || '').trim(),
      lyricMatch: String(s?.lyricMatch || catalogMatch?.lyricHook || '').trim(),
      reason: String(s?.reason || '').trim(),
      meditationLink: String(s?.meditationLink || '').trim(),
      leadingTip: String(s?.leadingTip || '').trim(),
    }
    if (!normalized.meditationLink || !normalized.leadingTip) {
      const generated = buildFallbackSongLinkAndTip(
        { ...normalized, lyricHook: normalized.lyricMatch || catalogMatch?.lyricHook || '' },
        resolvedMeditation || fallbackMeditation,
        profile,
        mode
      )
      if (!normalized.meditationLink) normalized.meditationLink = generated.meditationLink
      if (!normalized.leadingTip) normalized.leadingTip = generated.leadingTip
    }
    return normalized
  }

  const overallDeadline = Date.now() + 55000
  const attempts = []

  const callModel = async (model, withThinking, timeoutMs) => {
    const isPro = /pro/i.test(model)
    const isGemini3 = /^gemini-3/i.test(model)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const generationConfig = {
        temperature: 0.5,
        maxOutputTokens: isPro ? 6000 : 5000,
        responseMimeType: 'application/json',
      }
      if (withThinking && isGemini3) {
        generationConfig.thinkingConfig = { thinkingLevel: /flash-lite/.test(model) ? 'minimal' : 'low' }
      } else if (withThinking && /^gemini-2\.5/i.test(model)) {
        generationConfig.thinkingConfig = {
          thinkingBudget: isPro ? 2048 : model === 'gemini-2.5-flash' ? 1024 : 0,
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

  const tryModelsList = async (modelsList) => {
    for (const model of modelsList) {
      const remaining = overallDeadline - Date.now()
      if (remaining < 2500) break
      const isPro = /pro/i.test(model)
      const timeoutMs = Math.min(isPro ? 25000 : 22000, remaining - 500)
      try {
        const withThinking = true
        let { response, data } = await callModel(model, withThinking, timeoutMs)
        if (!response.ok && response.status === 400 && withThinking === true) {
          const retryRemain = overallDeadline - Date.now()
          if (retryRemain >= 2500) {
            ;({ response, data } = await callModel(model, false, Math.min(timeoutMs, retryRemain - 500)))
          }
        }
        if (!response.ok) {
          const errMsg = String(data?.error?.message || `HTTP ${response.status}`).slice(0, 200)
          const attempt = { model, status: response.status, message: errMsg }
          attempts.push(attempt)
          console.error('[sermon-recommend] model failed:', attempt)
          continue
        }

        const parts = data?.candidates?.[0]?.content?.parts || []
        const answerParts = parts.filter((p) => !p?.thought && typeof p?.text === 'string')
        const rawText = (answerParts.length > 0 ? answerParts : parts)
          .map((p) => p?.text || '')
          .join('')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim()
        if (!rawText) {
          const attempt = { model, status: 200, message: 'Empty response text' }
          attempts.push(attempt)
          console.error('[sermon-recommend] empty text:', attempt)
          continue
        }

        const jsonMatch = rawText.startsWith('{') ? rawText : rawText.match(/\{[\s\S]*\}/)?.[0] || ''
        if (!jsonMatch) {
          const attempt = { model, status: 200, message: 'Non-JSON response' }
          attempts.push(attempt)
          console.error('[sermon-recommend] non-json:', attempt)
          continue
        }
        const parsed = JSON.parse(jsonMatch)
        const resolvedMeditation = normalizeStructuredMeditation(parsed?.meditation, fallbackMeditation)

        const songs = Array.isArray(parsed?.songs)
          ? parsed.songs.map((s) => normalizeSong(s, resolvedMeditation)).filter((s) => s.title).slice(0, count)
          : []

        let contiPlan = null
        if (mode === 'conti' && Array.isArray(parsed?.contiPlan?.songs) && parsed.contiPlan.songs.length > 0) {
          const cSongs = parsed.contiPlan.songs
            .map((s, idx) => ({ ...normalizeSong(s, resolvedMeditation), order: Number(s?.order) || idx + 1 }))
            .filter((s) => s.title)
          if (cSongs.length > 0) {
            contiPlan = {
              title: String(parsed.contiPlan.title || '말씀 맞춤 예배 콘티').trim(),
              flowNote: String(parsed.contiPlan.flowNote || resolvedMeditation.worshipBridge?.[0] || '').trim(),
              keyFlow: String(parsed.contiPlan.keyFlow || cSongs.map((s) => s.key).join(' → ')).trim(),
              songs: cSongs,
            }
          }
        }

        if (songs.length >= 3 || contiPlan) {
          return {
            mode,
            meditation: resolvedMeditation,
            comparisonNote: String(parsed?.comparisonNote || '').trim(),
            summary:
              String(parsed?.summary || '').trim() ||
              resolvedMeditation.summary ||
              '본문과 설교 흐름에 맞춘 추천 찬양 목록입니다.',
            keywords: Array.isArray(parsed?.keywords)
              ? parsed.keywords.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 6)
              : profile.displayKeywords,
            contiPlan,
            songs,
            source: 'gemini',
            model,
            searchedCandidateCount: candidates.length,
            attempts,
          }
        }

        attempts.push({ model, status: 200, message: 'Parsed JSON had insufficient songs' })
      } catch (err) {
        const attempt = {
          model,
          status: err?.name === 'AbortError' ? 408 : 500,
          message: String(err?.message || 'Request failed').slice(0, 200),
        }
        attempts.push(attempt)
        console.error('[sermon-recommend] exception:', attempt)
      }
    }
    return null
  }

  // 1) models.list 자동 탐색으로 지금 이 API 키에서 실제 사용 가능한 경량 모델을 먼저 확보(30분 캐시)
  let discoveredModels = []
  try {
    discoveredModels = (await discoverGeminiVisionModels(apiKey)) || []
  } catch {
    discoveredModels = []
  }
  // 2) 탐색 결과 우선 + 정적 프리셋 보충(중복 제거)
  const attemptModels = [...discoveredModels]
  for (const m of presetModels) {
    if (!attemptModels.includes(m)) attemptModels.push(m)
  }
  const modelResult = await tryModelsList(attemptModels)
  if (modelResult) return modelResult

  const lastAttempt = attempts[attempts.length - 1]
  return buildFallbackSermonRecommendations(text, count, mode, {
    fallbackReason: lastAttempt ? `${lastAttempt.model}:${lastAttempt.status}:${lastAttempt.message}` : 'all_models_failed',
    attempts,
  })
}




import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { handleApiRequest } from './server/apiHandler.js'

const PORT = Number(process.env.PORT || 3000)
const DIST_DIR = path.resolve(process.cwd(), 'dist')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
}

const server = http.createServer(async (req, res) => {
  if (req.url?.startsWith('/api/')) {
    const handled = await handleApiRequest(req, res)
    if (handled) return
  }

  const parsed = new URL(req.url || '/', 'http://localhost')
  let relPath = decodeURIComponent(parsed.pathname).replace(/^\/+/, '')
  if (!relPath) relPath = 'index.html'

  let filePath = path.join(DIST_DIR, relPath)
  if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html')
  }

  const ext = path.extname(filePath).toLowerCase()
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream')
  if (ext !== '.html') {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  }
  fs.createReadStream(filePath).pipe(res)
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Wooridle Worship production server running on http://0.0.0.0:${PORT}`)
})

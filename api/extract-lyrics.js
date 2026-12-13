import { handleApiRequest } from '../server/apiHandler.js'

export default async function handler(req, res) {
  if (!req.url?.startsWith('/api/extract-lyrics')) {
    const qs = req.url?.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''
    req.url = `/api/extract-lyrics${qs}`
  }
  const handled = await handleApiRequest(req, res)
  if (!handled) {
    res.statusCode = 404
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'Not Found' }))
  }
}
